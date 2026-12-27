/**
 * Deterministic 1-click Audit Auto-Fix generators & Offline Rule-Based Design Advisor.
 * Pure TypeScript — zero cloud, zero dependencies beyond existing engine helpers.
 */

import { contrastRatio, parseCssColor, relativeLuminance } from './craft-auditor.js';
import {
  applyRanges,
  makePatchResult,
  patchHtmlClasses,
  scanHtmlOpenTags,
} from './html-patcher.js';
import {
  parseSourceId,
  type AuditFinding,
  type AuditReport,
  type PatchResult,
  type SelectedNodeInfo,
} from './types.js';

export const AUTO_FIXABLE_RULES = new Set([
  'TOUCH',
  'THAI',
  'WCAG',
  'ALT',
  'MD306',
  'OVERFLOW',
  'MD002',
]);

export const REDUCED_MOTION_RULE_CSS =
  '@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }';

const TEXT_COLOR_REMOVE_RE =
  /^text-(?!(?:xs|sm|base|lg|[2-9]?xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$)/;

const DARK_BOOST_CANDIDATES: ReadonlyArray<{ cls: string; hex: string }> = [
  { cls: 'text-zinc-100', hex: '#f4f4f5' },
  { cls: 'text-white', hex: '#ffffff' },
];

const LIGHT_BOOST_CANDIDATES: ReadonlyArray<{ cls: string; hex: string }> = [
  { cls: 'text-zinc-900', hex: '#18181b' },
  { cls: 'text-zinc-950', hex: '#09090b' },
];

export interface AutoFixOptions {
  backgroundColor?: string;
  surfaceIsLight?: boolean;
}

export interface DesignSuggestion {
  id: string;
  rule: string;
  label: string;
  reason: string;
  severity: 'info' | 'warn';
  classesToAdd?: string[];
  classesToRemove?: (string | RegExp)[];
  patchFinding?: AuditFinding;
}

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;
const INTERACTIVE_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea']);
const NON_ZERO_TRACKING_RE = /\btracking-(tighter|tight|wide|wider|widest|\[[^\]]+\])\b/;
const GRID_FIXED_COLS_RE = /\bgrid-cols-([2-9]|1[0-2])\b/;

export function canAutoFix(finding: AuditFinding): boolean {
  return AUTO_FIXABLE_RULES.has(finding.rule);
}

/**
 * Picks a contrast-boosted text utility verified >= 4.5:1 via `contrastRatio()`.
 */
export function pickWcagBoostClass(opts?: AutoFixOptions): { cls: string; ratio: number } {
  const isLight = opts?.surfaceIsLight ?? false;
  const bg = opts?.backgroundColor ?? (isLight ? '#ffffff' : '#18181b');
  const candidates = isLight ? LIGHT_BOOST_CANDIDATES : DARK_BOOST_CANDIDATES;

  let best = { cls: candidates[0].cls, ratio: contrastRatio(candidates[0].hex, bg) };
  for (const cand of candidates) {
    const ratio = contrastRatio(cand.hex, bg);
    if (ratio >= 4.5) return { cls: cand.cls, ratio };
    if (ratio > best.ratio) best = { cls: cand.cls, ratio };
  }
  return best;
}

function resolveTargetLoc(finding: AuditFinding): { line: number; col: number } | null {
  if (!finding.targetId) return null;
  const parsed = parseSourceId(finding.targetId);
  return parsed ? { line: parsed.line, col: parsed.col } : null;
}

function upsertReducedMotionInHtml(source: string, file: string): PatchResult {
  if (/prefers-reduced-motion/i.test(source)) {
    return makePatchResult(file, source, source, 'no-op');
  }
  const styleRe = /<style\s+data-meinter-motion(?:\s[^>]*)?>([\s\S]*?)<\/style>/i;
  const match = styleRe.exec(source);
  if (match && match.index !== undefined) {
    const updated = `${match[1].trimEnd()}\n${REDUCED_MOTION_RULE_CSS}\n`;
    const replacement = `<style data-meinter-motion>\n${updated}</style>`;
    return makePatchResult(
      file,
      source,
      applyRanges(source, [{ start: match.index, end: match.index + match[0].length, text: replacement }]),
    );
  }
  const block = `<style data-meinter-motion>\n${REDUCED_MOTION_RULE_CSS}\n</style>`;
  if (/<\/head>/i.test(source)) {
    return makePatchResult(file, source, source.replace(/<\/head>/i, () => `  ${block}\n</head>`));
  }
  return makePatchResult(file, source, `${block}\n${source}`);
}

function fixMissingAltInHtml(source: string, file: string, finding: AuditFinding): PatchResult {
  const tags = scanHtmlOpenTags(source).filter((t) => t.tag === 'img');
  const loc = resolveTargetLoc(finding);
  const targets = loc ? tags.filter((t) => t.line === loc.line && t.col === loc.col) : tags;
  if (targets.length === 0) return makePatchResult(file, source, source, 'not-found');

  const edits = [];
  for (const tag of targets) {
    const text = source.slice(tag.openStart, tag.openEnd);
    if (/\balt\s*=/i.test(text)) continue;
    const insertAt = tag.openEnd - (text.endsWith('/>') ? 2 : 1);
    edits.push({ start: insertAt, end: insertAt, text: ' alt=""' });
  }
  if (edits.length === 0) return makePatchResult(file, source, source, 'no-op');
  return makePatchResult(file, source, applyRanges(source, edits));
}

/**
 * Generates a deterministic, surgical HTML patch for a supported `AuditFinding`.
 */
export function autoFixHtmlFinding(
  source: string,
  file: string,
  finding: AuditFinding,
  opts?: AutoFixOptions,
): PatchResult {
  const loc = resolveTargetLoc(finding);

  switch (finding.rule) {
    case 'TOUCH': {
      const target = loc ?? (() => {
        const hit = scanHtmlOpenTags(source).find((t) => INTERACTIVE_TAGS.has(t.tag));
        return hit ? { line: hit.line, col: hit.col } : null;
      })();
      if (!target) return makePatchResult(file, source, source, 'not-found');
      return patchHtmlClasses(
        source,
        file,
        target.line,
        target.col,
        ['min-h-11', 'min-w-11'],
        [/^h-([0-9]|10)$/],
      );
    }

    case 'THAI': {
      const target = loc ?? (() => {
        const hit = scanHtmlOpenTags(source).find((t) => {
          const val = t.classAttr?.value ?? '';
          return NON_ZERO_TRACKING_RE.test(val);
        });
        return hit ? { line: hit.line, col: hit.col } : null;
      })();
      if (!target) return makePatchResult(file, source, source, 'not-found');
      return patchHtmlClasses(source, file, target.line, target.col, ['tracking-normal'], [/^tracking-/]);
    }

    case 'WCAG': {
      if (!loc) return makePatchResult(file, source, source, 'not-found');
      const { cls } = pickWcagBoostClass(opts);
      return patchHtmlClasses(
        source,
        file,
        loc.line,
        loc.col,
        [cls],
        [TEXT_COLOR_REMOVE_RE],
      );
    }

    case 'ALT':
      return fixMissingAltInHtml(source, file, finding);

    case 'MD306': {
      const tags = scanHtmlOpenTags(source);
      const targets = loc
        ? tags.filter((t) => t.line === loc.line && t.col === loc.col)
        : tags.filter((t) => /\btransition-all\b/.test(t.classAttr?.value ?? ''));
      if (targets.length === 0) return makePatchResult(file, source, source, 'not-found');

      let current = source;
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        const res = patchHtmlClasses(
          current,
          file,
          t.line,
          t.col,
          ['transition-transform', 'duration-200'],
          ['transition-all'],
        );
        if (res.changed) current = res.after;
      }
      return makePatchResult(file, source, current);
    }

    case 'OVERFLOW': {
      const tags = scanHtmlOpenTags(source);
      const target = loc
        ? tags.find((t) => t.line === loc.line && t.col === loc.col)
        : tags.find((t) => /\b(flex|grid)\b/.test(t.classAttr?.value ?? ''));
      if (!target) return makePatchResult(file, source, source, 'not-found');
      return patchHtmlClasses(source, file, target.line, target.col, ['min-w-0']);
    }

    case 'MD002':
      return upsertReducedMotionInHtml(source, file);

    default:
      return makePatchResult(file, source, source, 'unsupported-file');
  }
}

/**
 * Generates a deterministic CSS patch for `MD306` (`transition: all`) or `MD002` (reduced motion).
 */
export function autoFixCssFinding(
  source: string,
  file: string,
  finding: AuditFinding,
): PatchResult {
  if (finding.rule === 'MD306') {
    if (!/transition\s*:\s*all\b/i.test(source)) {
      return makePatchResult(file, source, source, 'no-op');
    }
    const after = source.replace(
      /transition\s*:\s*all([^;{}]*)/gi,
      (_m, rest: string) =>
        `transition: transform${rest.trim() ? ` ${rest.trim()}` : ' 200ms cubic-bezier(0.22, 1, 0.36, 1)'}, opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)`,
    );
    return makePatchResult(file, source, after);
  }
  if (finding.rule === 'MD002') {
    if (/prefers-reduced-motion/i.test(source)) {
      return makePatchResult(file, source, source, 'no-op');
    }
    const sep = source.length === 0 ? '' : source.endsWith('\n\n') ? '' : source.endsWith('\n') ? '\n' : '\n\n';
    return makePatchResult(file, source, `${source}${sep}${REDUCED_MOTION_RULE_CSS}\n`);
  }
  return makePatchResult(file, source, source, 'unsupported-file');
}

/**
 * Offline rule-based Design Advisor returning at most 3 crisp, actionable chips
 * for the currently selected node and active AuditReport.
 */
export function adviseSelectedNode(
  node: SelectedNodeInfo | null,
  report: AuditReport | null,
): DesignSuggestion[] {
  if (!node) return [];
  const chips: DesignSuggestion[] = [];
  const tag = node.tag.toLowerCase();
  const cls = node.className ?? '';

  // 1. Touch target < 44px on interactive controls
  if (
    INTERACTIVE_TAGS.has(tag)
    && ((node.rect.height > 0 && node.rect.height < 44) || (node.rect.width > 0 && node.rect.width < 44))
  ) {
    chips.push({
      id: 'touch-44',
      rule: 'TOUCH',
      label: 'Bump target to >= 44px',
      reason: `Control is ${Math.round(node.rect.width)}×${Math.round(node.rect.height)}px; raise hit area to 44×44px.`,
      severity: 'warn',
      classesToAdd: ['min-h-11', 'min-w-11'],
      classesToRemove: [/^h-([0-9]|10)$/],
      patchFinding: {
        rule: 'TOUCH',
        severity: 'warn',
        message: `Small touch target on <${tag}>`,
        metric: `${Math.round(node.rect.width)}×${Math.round(node.rect.height)}px`,
        fixHint: 'Add min-h-11 min-w-11.',
        targetId: node.id,
        tag,
      },
    });
  }

  // 2. Thai text with non-zero tracking
  if (THAI_CHAR_RE.test(node.text ?? '') && NON_ZERO_TRACKING_RE.test(cls)) {
    chips.push({
      id: 'thai-tracking',
      rule: 'THAI',
      label: 'Lock Thai tracking-normal',
      reason: 'Non-zero letter-spacing misaligns Thai vowels and tone marks.',
      severity: 'warn',
      classesToAdd: ['tracking-normal'],
      classesToRemove: [/^tracking-/],
      patchFinding: {
        rule: 'THAI',
        severity: 'warn',
        message: `Thai text tracking on <${tag}>`,
        metric: 'non-zero',
        fixHint: 'Lock to tracking-normal.',
        targetId: node.id,
        tag,
      },
    });
  }

  // 3. Matching WCAG contrast finding for this node
  const wcagFinding = report?.findings.find((f) => f.rule === 'WCAG' && f.targetId === node.id);
  if (wcagFinding) {
    const parsedBg = parseCssColor(node.effectiveBg);
    const surfaceIsLight = parsedBg ? relativeLuminance(parsedBg) > 0.4 : false;
    const boost = pickWcagBoostClass({ backgroundColor: node.effectiveBg, surfaceIsLight });
    chips.push({
      id: 'wcag-boost',
      rule: 'WCAG',
      label: 'Boost contrast >= 4.5:1',
      reason: `Current contrast is ${wcagFinding.metric}. Raise ink luminance for WCAG AA.`,
      severity: 'warn',
      classesToAdd: [boost.cls],
      classesToRemove: [TEXT_COLOR_REMOVE_RE],
      patchFinding: wcagFinding,
    });
  } else if (node.computedStyles?.color && node.effectiveBg) {
    const ratio = contrastRatio(node.computedStyles.color, node.effectiveBg);
    if (ratio >= 4.5 && ratio < 7) {
      const parsedBg = parseCssColor(node.effectiveBg);
      const surfaceIsLight = parsedBg ? relativeLuminance(parsedBg) > 0.4 : false;
      const aaaCls = surfaceIsLight ? 'text-zinc-950' : 'text-white';
      chips.push({
        id: 'wcag-aaa',
        rule: 'WCAG',
        label: 'Raise contrast to AAA',
        reason: `Contrast is ${ratio.toFixed(2)}:1 (AA). Bump to >= 7.0:1 for AAA readability.`,
        severity: 'info',
        classesToAdd: [aaaCls],
        classesToRemove: [TEXT_COLOR_REMOVE_RE],
      });
    }
  }

  // 4. Fixed multi-column grid without responsive breakpoints
  const gridMatch = GRID_FIXED_COLS_RE.exec(cls);
  if (gridMatch && !/\b(sm|md|lg|xl):grid-cols-/.test(cls)) {
    const cols = gridMatch[1];
    chips.push({
      id: 'responsive-grid',
      rule: 'OVERFLOW',
      label: `Make grid responsive (1 → ${cols} cols)`,
      reason: `Fixed grid-cols-${cols} can cramp mobile 390px viewports.`,
      severity: 'info',
      classesToAdd: ['grid-cols-1', `md:grid-cols-${cols}`],
      classesToRemove: [`grid-cols-${cols}`],
    });
  }

  // 5. transition-all -> compositor-only
  if (/\btransition-all\b/.test(cls)) {
    chips.push({
      id: 'compositor-transition',
      rule: 'MD306',
      label: 'Use compositor transition',
      reason: '`transition-all` can trigger layout thrashing. Swap to `transition-transform`.',
      severity: 'warn',
      classesToAdd: ['transition-transform', 'duration-200'],
      classesToRemove: ['transition-all'],
      patchFinding: {
        rule: 'MD306',
        severity: 'warn',
        message: 'transition-all detected',
        metric: '1 element',
        fixHint: 'Use transition-transform duration-200.',
        targetId: node.id,
        tag,
      },
    });
  }

  // 6. Flex/grid container overflow guard
  if (report && report.overflowPx > 1 && /\b(flex|grid)\b/.test(cls) && !/\bmin-w-0\b/.test(cls)) {
    chips.push({
      id: 'overflow-min-w-0',
      rule: 'OVERFLOW',
      label: 'Prevent overflow (min-w-0)',
      reason: `Page overflows by +${report.overflowPx}px. Add min-w-0 so children can shrink.`,
      severity: 'warn',
      classesToAdd: ['min-w-0'],
      patchFinding: {
        rule: 'OVERFLOW',
        severity: 'error',
        message: 'Horizontal overflow',
        metric: `+${report.overflowPx}px`,
        fixHint: 'Add min-w-0.',
        targetId: node.id,
        tag,
      },
    });
  }

  return chips.slice(0, 3);
}
