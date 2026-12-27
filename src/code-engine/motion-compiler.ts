/**
 * Compositor-First Motion, Spring Physics (`linear()`), Scroll-Driven & Surface Effects Compiler.
 * Pure TypeScript, zero dependencies, guarantees `0 kB` runtime JS attached to exported HTML.
 */

import { applyRanges, makePatchResult, scanHtmlOpenTags } from './html-patcher.js';
import type { MotionSpec, PatchResult, SpringConfig, SurfaceEffectKind } from './types.js';

export type { MotionSpec, SpringConfig, SurfaceEffectKind } from './types.js';

export const DEFAULT_SPRING_CONFIG: SpringConfig = {
  stiffness: 260,
  damping: 26,
  mass: 1,
};

export const SPRING_PRESETS: ReadonlyArray<{ id: string; label: string; config: SpringConfig }> = [
  { id: 'snappy', label: 'Snappy', config: { stiffness: 380, damping: 32, mass: 1 } },
  { id: 'smooth', label: 'Smooth', config: { stiffness: 220, damping: 28, mass: 1 } },
  { id: 'gentle', label: 'Gentle', config: { stiffness: 150, damping: 24, mass: 1 } },
];

export const SCROLL_RANGE_PRESETS: readonly string[] = [
  'entry 0% cover 40%',
  'entry 0% entry 100%',
  'contain 0% contain 100%',
];

export const DEFAULT_MOTION_SPEC: MotionSpec = {
  key: 'fx-node',
  effect: 'slide-up',
  easingMode: 'ease-out',
  spring: { ...DEFAULT_SPRING_CONFIG },
  durationMs: 280,
  delayMs: 0,
  scrollTimeline: 'none',
  scrollRange: 'entry 0% cover 40%',
  viewTransitionName: '',
  mpaViewTransition: false,
  surface: [],
};

export const EASE_OUT_BEZIER = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const EXIT_FAST_BEZIER = 'cubic-bezier(0.4, 0, 1, 1)';

const GRAIN_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.03'/%3E%3C/svg%3E\")";

export interface CompiledSpring {
  easing: string;
  samples: number[];
  durationMs: number;
}

export interface CompiledMotion {
  key: string;
  css: string;
  easing: string;
  durationMs: number;
  reducedMotionCss: string;
  jsBytes: 0;
  springSamples: number[];
}

export interface MotionViolation {
  rule: 'MD306' | 'MD002' | 'COMP';
  message: string;
}

const ALLOWED_RANGE_RE = /^(entry|exit|cover|contain|entry-crossing|exit-crossing|\d+(\.\d+)?%|\s)+$/i;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function sanitizeCssIdent(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48);
  if (!cleaned) return '';
  return /^[0-9]/.test(cleaned) ? `vt-${cleaned}` : cleaned;
}

/**
 * Integrates a damped harmonic oscillator (m*x'' + c*x' + k*(x - 1) = 0) with RK4
 * and emits a deterministic CSS `linear(...)` easing string.
 */
export function compileSpringLinear(input: SpringConfig, sampleCount = 16): CompiledSpring {
  const stiffness = clamp(Number.isFinite(input.stiffness) ? input.stiffness : 260, 40, 900);
  const damping = clamp(Number.isFinite(input.damping) ? input.damping : 26, 4, 120);
  const mass = clamp(Number.isFinite(input.mass) ? input.mass : 1, 0.2, 5);
  const count = clamp(Math.round(sampleCount), 6, 40);

  const dt = 0.002;
  const maxSeconds = 1.4;
  const positions: number[] = [0];
  let x = 0;
  let v = 0;
  let t = 0;
  let settledAt = maxSeconds;

  const accel = (pos: number, vel: number) => (-stiffness * (pos - 1) - damping * vel) / mass;

  while (t < maxSeconds) {
    // Classic RK4 step for numerical stability across stiff springs
    const k1x = v;
    const k1v = accel(x, v);
    const k2x = v + 0.5 * dt * k1v;
    const k2v = accel(x + 0.5 * dt * k1x, k2x);
    const k3x = v + 0.5 * dt * k2v;
    const k3v = accel(x + 0.5 * dt * k2x, k3x);
    const k4x = v + dt * k3v;
    const k4v = accel(x + dt * k3x, k4x);
    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    t += dt;
    positions.push(x);
    if (t > 0.16 && Math.abs(x - 1) < 0.0015 && Math.abs(v) < 0.01) {
      settledAt = t;
      break;
    }
  }

  const samples: number[] = [];
  const lastIdx = positions.length - 1;
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      samples.push(0);
    } else if (i === count - 1) {
      samples.push(1);
    } else {
      const f = (i / (count - 1)) * lastIdx;
      const lo = Math.floor(f);
      const hi = Math.min(lastIdx, lo + 1);
      const frac = f - lo;
      const val = positions[lo] + (positions[hi] - positions[lo]) * frac;
      samples.push(Math.round(val * 1000) / 1000);
    }
  }

  const easing = `linear(${samples.join(', ')})`;
  const durationMs = clamp(Math.round(settledAt * 1000), 180, 1400);
  return { easing, samples, durationMs };
}

function buildKeyframes(key: string, effect: MotionSpec['effect']): string {
  switch (effect) {
    case 'fade-in':
      return `@keyframes mi-fx-${key} { from { opacity: 0; } to { opacity: 1; } }`;
    case 'slide-up':
      return `@keyframes mi-fx-${key} { from { opacity: 0; transform: translate3d(0, 16px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }`;
    case 'slide-down':
      return `@keyframes mi-fx-${key} { from { opacity: 0; transform: translate3d(0, -16px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }`;
    case 'scale-in':
      return `@keyframes mi-fx-${key} { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }`;
    case 'clip-wipe':
      return `@keyframes mi-fx-${key} { from { opacity: 0.4; clip-path: inset(0 100% 0 0); } to { opacity: 1; clip-path: inset(0 0 0 0); } }`;
    case 'none':
    default:
      return '';
  }
}

function sanitizeScrollRange(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || !ALLOWED_RANGE_RE.test(trimmed)) return 'entry 0% cover 40%';
  return trimmed.replace(/\s+/g, ' ');
}

function buildSurfaceCss(selector: string, effects: readonly SurfaceEffectKind[]): string[] {
  const lines: string[] = [];
  if (effects.includes('hairline')) {
    lines.push(`${selector} { border: 1px solid rgba(228, 228, 231, 0.14); }`);
  }
  if (effects.includes('grain')) {
    lines.push(
      `${selector} { position: relative; }`,
      `${selector}::before { content: ""; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; background-image: ${GRAIN_SVG_DATA_URI}; }`,
    );
  }
  if (effects.includes('spotlight')) {
    lines.push(
      `${selector} { background-image: radial-gradient(280px circle at var(--mi-mx, 50%) var(--mi-my, 20%), rgba(163, 230, 53, 0.08), transparent 70%); }`,
      `${selector}:hover { background-image: radial-gradient(320px circle at var(--mi-mx, 50%) var(--mi-my, 20%), rgba(163, 230, 53, 0.14), transparent 72%); }`,
    );
  }
  return lines;
}

/**
 * Compiles a MotionSpec into compositor-only CSS (`transform`, `opacity`, `clip-path`, `filter`)
 * with zero runtime JavaScript and mandatory `prefers-reduced-motion: reduce` protection.
 */
export function compileMotion(spec: MotionSpec, opts: { selector?: string } = {}): CompiledMotion {
  const key = sanitizeCssIdent(spec.key) || 'fx-node';
  const selector = opts.selector ?? `[data-mi-fx="${key}"]`;
  const springOut = compileSpringLinear(spec.spring, 16);
  const easing =
    spec.easingMode === 'spring'
      ? springOut.easing
      : spec.easingMode === 'exit-fast'
        ? EXIT_FAST_BEZIER
        : EASE_OUT_BEZIER;
  const durationMs =
    spec.easingMode === 'spring'
      ? springOut.durationMs
      : clamp(Math.round(Number.isFinite(spec.durationMs) ? spec.durationMs : 280), 80, 2000);
  const delayMs = clamp(Math.round(Number.isFinite(spec.delayMs) ? spec.delayMs : 0), 0, 1500);
  const vtName = sanitizeCssIdent(spec.viewTransitionName);

  const lines: string[] = [];
  if (spec.mpaViewTransition) {
    lines.push('@view-transition { navigation: auto; }');
  }

  const keyframes = buildKeyframes(key, spec.effect);
  if (keyframes) lines.push(keyframes);

  const props: string[] = [`transition: transform ${durationMs}ms ${easing}, opacity ${durationMs}ms ${easing};`];
  if (keyframes) {
    if (spec.scrollTimeline === 'scroll' || spec.scrollTimeline === 'view') {
      const range = sanitizeScrollRange(spec.scrollRange);
      props.push(
        `animation: mi-fx-${key} linear both;`,
        `animation-timeline: ${spec.scrollTimeline}();`,
        `animation-range: ${range};`,
      );
    } else {
      props.push(
        `animation: mi-fx-${key} ${durationMs}ms ${easing} ${delayMs}ms both;`,
      );
    }
  }
  if (vtName) props.push(`view-transition-name: ${vtName};`);

  lines.push(`${selector} { ${props.join(' ')} }`);
  lines.push(...buildSurfaceCss(selector, spec.surface));

  const reducedMotionCss = `@media (prefers-reduced-motion: reduce) { ${selector} { animation: none; transition: none; opacity: 1; transform: none; clip-path: none; } }`;
  lines.push(reducedMotionCss);

  return {
    key,
    css: lines.join('\n'),
    easing,
    durationMs,
    reducedMotionCss,
    jsBytes: 0,
    springSamples: springOut.samples,
  };
}

/**
 * Checks a raw CSS string for Anti-Slop motion violations (`MD306`, `MD002`, non-composited props).
 */
export function detectMotionViolations(input: { css: string }): MotionViolation[] {
  const out: MotionViolation[] = [];
  const css = input.css;

  if (/transition\s*:\s*all\b/i.test(css)) {
    out.push({ rule: 'MD306', message: 'Avoid `transition: all`; animate `transform` and `opacity` explicitly.' });
  }
  const bezierRe = /cubic-bezier\(\s*[^,]+,\s*([-\d.]+)\s*,\s*[^,]+,\s*([-\d.]+)\s*\)/gi;
  let bm: RegExpExecArray | null;
  while ((bm = bezierRe.exec(css))) {
    const y1 = Number.parseFloat(bm[1]);
    const y2 = Number.parseFloat(bm[2]);
    if (y1 < 0 || y2 > 1.05) {
      out.push({ rule: 'MD306', message: 'Overshoot bounce curve detected on UI motion.' });
      break;
    }
  }

  const keyframeRe = /@keyframes\s+[^{]+\{([\s\S]*?)\}\s*\}/gi;
  let km: RegExpExecArray | null;
  while ((km = keyframeRe.exec(css))) {
    if (/\b(width|height|top|left|right|bottom|margin|padding)\s*:/i.test(km[1])) {
      out.push({ rule: 'COMP', message: 'Keyframe animates layout properties instead of compositor-only transform/opacity.' });
      break;
    }
  }

  if (/@keyframes\b|animation\s*:/i.test(css) && !/prefers-reduced-motion/i.test(css)) {
    out.push({ rule: 'MD002', message: 'Animations present without `@media (prefers-reduced-motion: reduce)` guard.' });
  }
  return out;
}

const MOTION_STYLE_RE = /<style\s+data-meinter-motion(?:\s[^>]*)?>([\s\S]*?)<\/style>/i;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getAttrValue(tagText: string, attrName: string): string | null {
  const re = new RegExp(`\\b${escapeRegExp(attrName)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = re.exec(tagText);
  return m ? (m[1] ?? m[2] ?? '') : null;
}

function replaceOrInsertAttr(
  source: string,
  openStart: number,
  openEnd: number,
  selfClosing: boolean,
  attrName: string,
  attrValue: string | null,
): { start: number; end: number; text: string } {
  const tagText = source.slice(openStart, openEnd);
  const re = new RegExp(`\\s+${escapeRegExp(attrName)}\\s*=\\s*(?:"[^"]*"|'[^']*')`, 'i');
  const existing = re.exec(tagText);
  if (attrValue === null) {
    if (!existing || existing.index === undefined) return { start: openStart, end: openStart, text: '' };
    return {
      start: openStart + existing.index,
      end: openStart + existing.index + existing[0].length,
      text: '',
    };
  }
  if (existing && existing.index !== undefined) {
    return {
      start: openStart + existing.index,
      end: openStart + existing.index + existing[0].length,
      text: ` ${attrName}="${attrValue}"`,
    };
  }
  const insertAt = selfClosing && source.slice(openEnd - 2, openEnd) === '/>' ? openEnd - 2 : openEnd - 1;
  return { start: insertAt, end: insertAt, text: ` ${attrName}="${attrValue}"` };
}

function upsertStyleBlock(html: string, key: string, cssBody: string | null): string {
  const blockRe = new RegExp(`\\n?\\/\\* mi-fx:${escapeRegExp(key)}:start \\*\\/[\\s\\S]*?\\/\\* mi-fx:${escapeRegExp(key)}:end \\*\\/\\n?`, 'g');
  const wrapped = cssBody
    ? `/* mi-fx:${key}:start */\n${cssBody}\n/* mi-fx:${key}:end */`
    : '';
  const match = MOTION_STYLE_RE.exec(html);

  if (!match || match.index === undefined) {
    if (!wrapped) return html;
    const styleTag = `<style data-meinter-motion>\n${wrapped}\n</style>`;
    if (/<\/head>/i.test(html)) {
      return html.replace(/<\/head>/i, () => `  ${styleTag}\n</head>`);
    }
    return `${styleTag}\n${html}`;
  }

  const prevInner = match[1];
  const stripped = prevInner.replace(blockRe, '').trim();
  const nextInner = [stripped, wrapped].filter(Boolean).join('\n');
  const fullStart = match.index;
  const fullEnd = match.index + match[0].length;

  if (!nextInner) {
    // Strip the surrounding line cleanly when removing the last motion rule
    const lineStart = html.lastIndexOf('\n', fullStart - 1) + 1;
    const before = html.slice(lineStart, fullStart);
    const afterNl = html.indexOf('\n', fullEnd);
    const after = html.slice(fullEnd, afterNl === -1 ? html.length : afterNl);
    if (/^[ \t]*$/.test(before) && /^[ \t]*$/.test(after)) {
      return applyRanges(html, [{ start: lineStart, end: afterNl === -1 ? html.length : afterNl + 1, text: '' }]);
    }
    return applyRanges(html, [{ start: fullStart, end: fullEnd, text: '' }]);
  }

  return applyRanges(html, [
    { start: fullStart, end: fullEnd, text: `<style data-meinter-motion>\n${nextInner}\n</style>` },
  ]);
}

/**
 * Applies pure-CSS motion atomically to an HTML node via `data-mi-fx` + managed `<style data-meinter-motion>`.
 * Zero runtime JS is added to the document.
 */
export function applyMotionToHtml(
  source: string,
  file: string,
  line: number,
  col: number,
  spec: MotionSpec,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match) return makePatchResult(file, source, source, 'not-found');
  if (match.tag === 'html' || match.tag === 'head') {
    return makePatchResult(file, source, source, 'root-element');
  }

  const compiled = compileMotion(spec);
  const attrEdit = replaceOrInsertAttr(
    source,
    match.openStart,
    match.openEnd,
    match.selfClosing,
    'data-mi-fx',
    compiled.key,
  );
  let after = applyRanges(source, [attrEdit]);
  after = upsertStyleBlock(after, compiled.key, compiled.css);
  return makePatchResult(file, source, after);
}

/**
 * Removes `data-mi-fx` and its matching CSS block from `<style data-meinter-motion>`.
 */
export function removeMotionFromHtml(
  source: string,
  file: string,
  line: number,
  col: number,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match) return makePatchResult(file, source, source, 'not-found');
  const tagText = source.slice(match.openStart, match.openEnd);
  const existingKey = getAttrValue(tagText, 'data-mi-fx');
  if (!existingKey) return makePatchResult(file, source, source, 'no-op');

  const attrEdit = replaceOrInsertAttr(source, match.openStart, match.openEnd, match.selfClosing, 'data-mi-fx', null);
  let after = applyRanges(source, [attrEdit]);
  after = upsertStyleBlock(after, existingKey, null);
  return makePatchResult(file, source, after);
}
