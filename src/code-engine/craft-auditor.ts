/**
 * Live WCAG 2.1 Contrast Engine & Anti-Slop Craft Auditor.
 * Pure TypeScript — zero dependencies; runs identically in Browser and Vitest/Node.
 */

import type { AuditFinding, AuditReport, AuditSnapshot, ContrastLevel } from './types.js';

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function parseCssColor(raw: string | undefined | null): RgbaColor | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a: clamp01(a) };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a: clamp01(a) };
    }
    return null;
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(s);
  if (rgbMatch) {
    const parts = rgbMatch[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const vals = parts.slice(0, 3).map((p) =>
      p.endsWith('%') ? (Number.parseFloat(p) / 100) * 255 : Number.parseFloat(p),
    );
    const alphaRaw = parts[3];
    const a = alphaRaw === undefined
      ? 1
      : alphaRaw.endsWith('%')
        ? Number.parseFloat(alphaRaw) / 100
        : Number.parseFloat(alphaRaw);
    if (vals.some(Number.isNaN) || Number.isNaN(a)) return null;
    return { r: clamp255(vals[0]), g: clamp255(vals[1]), b: clamp255(vals[2]), a: clamp01(a) };
  }

  const oklchMatch = /^oklch\(([^)]+)\)$/.exec(s);
  if (oklchMatch) {
    const parts = oklchMatch[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const rawL = parts[0].endsWith('%') ? Number.parseFloat(parts[0]) / 100 : Number.parseFloat(parts[0]);
    const C = Number.parseFloat(parts[1]);
    const hTok = parts[2];
    const hDeg = hTok.endsWith('rad')
      ? (Number.parseFloat(hTok) * 180) / Math.PI
      : hTok.endsWith('turn')
        ? Number.parseFloat(hTok) * 360
        : hTok.endsWith('grad')
          ? Number.parseFloat(hTok) * 0.9
          : Number.parseFloat(hTok);
    const alphaRaw = parts[3];
    const a = alphaRaw === undefined
      ? 1
      : alphaRaw.endsWith('%')
        ? Number.parseFloat(alphaRaw) / 100
        : Number.parseFloat(alphaRaw);
    if ([rawL, C, hDeg, a].some(Number.isNaN)) return null;
    // OKLCH -> OKLab -> Linear sRGB -> sRGB (CSS Color 4 / Ottosson matrices)
    const hRad = (hDeg * Math.PI) / 180;
    const aLab = C * Math.cos(hRad);
    const bLab = C * Math.sin(hRad);
    const l_ = rawL + 0.3963377774 * aLab + 0.2158037573 * bLab;
    const m_ = rawL - 0.1055613458 * aLab - 0.0638541728 * bLab;
    const s_ = rawL - 0.0894841775 * aLab - 1.2914855480 * bLab;
    const l3 = l_ * l_ * l_;
    const m3 = m_ * m_ * m_;
    const s3 = s_ * s_ * s_;
    const linToSrgb = (v: number) => {
      const clamped = Math.max(0, Math.min(1, v));
      return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    };
    const r = linToSrgb(+4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3);
    const g = linToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3);
    const b = linToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3);
    return { r: clamp255(r * 255), g: clamp255(g * 255), b: clamp255(b * 255), a: clamp01(a) };
  }

  return null;
}

/**
 * Alpha-composites foreground RGBA over an opaque background RGBA.
 */
export function compositeColors(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const outA = fg.a + bg.a * (1 - fg.a);
  if (outA <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: clamp255((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / outA),
    g: clamp255((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / outA),
    b: clamp255((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / outA),
    a: clamp01(outA),
  };
}

function channelToLinear(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: RgbaColor): number {
  return (
    0.2126 * channelToLinear(color.r) +
    0.7152 * channelToLinear(color.g) +
    0.0722 * channelToLinear(color.b)
  );
}

export function contrastRatio(fgRaw: string, bgRaw: string): number {
  const baseBg = parseCssColor(bgRaw) ?? { r: 9, g: 9, b: 11, a: 1 };
  const opaqueBg = baseBg.a < 1 ? compositeColors(baseBg, { r: 9, g: 9, b: 11, a: 1 }) : baseBg;
  const fgParsed = parseCssColor(fgRaw);
  if (!fgParsed) return 0;
  const fg = fgParsed.a < 1 ? compositeColors(fgParsed, opaqueBg) : fgParsed;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(opaqueBg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

export function classifyContrast(ratio: number, fontSizePx: number, fontWeight: number): ContrastLevel {
  const isLarge = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
  if (isLarge) {
    if (ratio >= 4.5) return 'AAA';
    if (ratio >= 3) return 'AA-large';
    return 'FAIL';
  }
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'FAIL';
}

export function auditSnapshot(snapshot: AuditSnapshot): AuditReport {
  const findings: AuditFinding[] = [];
  const overflowPx = Math.max(0, Math.round(snapshot.scrollWidth - snapshot.viewportWidth));

  if (overflowPx > 1) {
    findings.push({
      rule: 'OVERFLOW',
      severity: 'error',
      message: 'Horizontal page overflow detected',
      metric: `+${overflowPx}px`,
      fixHint: 'Check wide children, add `min-w-0` on flex/grid containers or `overflow-x-auto` on tables.',
    });
  }

  for (const c of snapshot.contrastIssues) {
    findings.push({
      rule: 'WCAG',
      severity: c.level === 'FAIL' ? 'error' : 'warn',
      message: `Low text contrast on <${c.tag}>`,
      metric: `${c.ratio.toFixed(2)}:1 (${c.level})`,
      fixHint: 'Raise ink luminance or darken surface so normal text hits >= 4.5:1.',
      targetId: c.id,
      tag: c.tag,
    });
  }

  for (const t of snapshot.smallTouchTargets) {
    findings.push({
      rule: 'TOUCH',
      severity: snapshot.viewportWidth <= 768 ? 'error' : 'warn',
      message: `Small touch target on <${t.tag}>`,
      metric: `${Math.round(t.width)}×${Math.round(t.height)}px`,
      fixHint: 'Increase hit area to at least 44×44px (e.g. `min-h-11 px-4`).',
      targetId: t.id,
      tag: t.tag,
    });
  }

  for (const th of snapshot.thaiTrackingIssues) {
    findings.push({
      rule: 'THAI',
      severity: 'warn',
      message: `Thai text with non-zero tracking on <${th.tag}>`,
      metric: `letter-spacing: ${th.letterSpacing}`,
      fixHint: 'Lock Thai copy to `letter-spacing: 0` (`tracking-normal`) to keep tone marks aligned.',
      targetId: th.id,
      tag: th.tag,
    });
  }

  if (snapshot.missingAltCount > 0) {
    findings.push({
      rule: 'ALT',
      severity: 'warn',
      message: 'Images missing alt attribute',
      metric: `${snapshot.missingAltCount}/${snapshot.imageCount}`,
      fixHint: 'Add descriptive `alt="..."` (or `alt=""` for decorative images).',
    });
  }

  if (snapshot.transitionAllCount > 0) {
    findings.push({
      rule: 'MD306',
      severity: 'warn',
      message: '`transition: all` detected',
      metric: `${snapshot.transitionAllCount} element(s)`,
      fixHint: 'Replace with explicit `transition-transform` / `transition-opacity`.',
    });
  }

  if (snapshot.overshootCount > 0) {
    findings.push({
      rule: 'MD306',
      severity: 'warn',
      message: 'Overshoot bounce curve detected',
      metric: `${snapshot.overshootCount} rule(s)`,
      fixHint: 'Use crisp ease-out `cubic-bezier(0.22, 1, 0.36, 1)` or critically damped spring.',
    });
  }

  if (snapshot.nonCompositedAnimCount > 0) {
    findings.push({
      rule: 'COMP',
      severity: 'warn',
      message: 'Non-composited animation property detected',
      metric: `${snapshot.nonCompositedAnimCount} rule(s)`,
      fixHint: 'Animate only `transform`, `opacity`, `clip-path`, or `filter`.',
    });
  }

  if (!snapshot.hasReducedMotionRule) {
    findings.push({
      rule: 'MD002',
      severity: 'warn',
      message: 'Missing `@media (prefers-reduced-motion: reduce)` rule',
      metric: 'absent',
      fixHint: 'Apply Motion Studio CSS or add a reduced-motion media query.',
    });
  }

  if (snapshot.scrollRevealCount >= 4) {
    findings.push({
      rule: 'MD313',
      severity: 'warn',
      message: 'Scroll-driven animation overuse',
      metric: `${snapshot.scrollRevealCount} elements`,
      fixHint: 'Reserve `scroll()`/`view()` reveals for hero or showcase moments, not every card.',
    });
  }

  if (snapshot.slopGradientCount > 0) {
    findings.push({
      rule: 'MD301',
      severity: 'warn',
      message: 'Generic purple/indigo cliché gradient',
      metric: `${snapshot.slopGradientCount} element(s)`,
      fixHint: 'Swap for neutral darkroom surfaces with one intentional accent color.',
    });
  }

  if (snapshot.neonHaloCount > 0) {
    findings.push({
      rule: 'MD302',
      severity: 'warn',
      message: 'Heavy neon glow box-shadow',
      metric: `${snapshot.neonHaloCount} element(s)`,
      fixHint: 'Replace glowing shadows with crisp `1px` hairline borders.',
    });
  }

  if (snapshot.maxNestedBlurDepth >= 2) {
    findings.push({
      rule: 'MD304',
      severity: 'warn',
      message: 'Stacked backdrop-blur glassmorphism',
      metric: `depth ${snapshot.maxNestedBlurDepth}`,
      fixHint: 'Keep blur to one top layer (`depth <= 1`) for GPU performance and clarity.',
    });
  }

  if (snapshot.maxNestedCardDepth >= 3) {
    findings.push({
      rule: 'MD309',
      severity: 'warn',
      message: 'Deeply nested card containers',
      metric: `depth ${snapshot.maxNestedCardDepth}`,
      fixHint: 'Flatten boxes using spacing and hairline dividers instead of card-in-card nesting.',
    });
  }

  if (snapshot.domNodes > 1200) {
    findings.push({
      rule: 'PERF',
      severity: 'warn',
      message: 'High DOM node count',
      metric: `${snapshot.domNodes} nodes`,
      fixHint: 'Trim redundant wrapper elements or paginate long sections.',
    });
  }

  const errorCount = findings.filter((f) => f.severity === 'error').length;
  const warnCount = findings.filter((f) => f.severity === 'warn').length;
  const score = Math.max(0, 100 - errorCount * 12 - warnCount * 5);

  return {
    score,
    errorCount,
    warnCount,
    domNodes: snapshot.domNodes,
    overflowPx,
    findings,
  };
}
