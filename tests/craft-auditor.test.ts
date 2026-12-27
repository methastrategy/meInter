import { describe, expect, it } from 'vitest';
import {
  auditSnapshot,
  classifyContrast,
  compositeColors,
  contrastRatio,
  parseCssColor,
} from '../src/code-engine/craft-auditor.js';
import type { AuditSnapshot } from '../src/code-engine/types.js';

describe('craft-auditor (WCAG contrast & anti-slop live audit)', () => {
  it('parses hex, rgb, rgba, oklch, and transparent colors accurately', () => {
    expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor('#09090b')).toEqual({ r: 9, g: 9, b: 11, a: 1 });
    expect(parseCssColor('rgb(163, 230, 53)')).toEqual({ r: 163, g: 230, b: 53, a: 1 });
    expect(parseCssColor('rgba(255, 255, 255, 0.5)')).toEqual({ r: 255, g: 255, b: 255, a: 0.5 });
    expect(parseCssColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor('not-a-color')).toBeNull();
    // Tailwind v4 bg-lime-400 / text-zinc-950 OKLCH tokens
    const zinc950 = parseCssColor('oklch(0.141 0.005 285.823)');
    expect(zinc950).not.toBeNull();
    expect(contrastRatio('oklch(0.141 0.005 285.823)', 'oklch(0.841 0.238 128.85)')).toBeGreaterThan(10);
  });

  it('computes exact WCAG 2.1 contrast ratios and composites translucent foregrounds', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 2);
    expect(contrastRatio('#09090b', '#09090b')).toBeCloseTo(1, 2);
    const limeOnDark = contrastRatio('#a3e635', '#09090b');
    expect(limeOnDark).toBeGreaterThan(12);
    expect(classifyContrast(limeOnDark, 14, 400)).toBe('AAA');
    expect(classifyContrast(4.6, 14, 400)).toBe('AA');
    expect(classifyContrast(3.2, 24, 400)).toBe('AA-large');
    expect(classifyContrast(3.2, 14, 400)).toBe('FAIL');

    const blended = compositeColors({ r: 255, g: 255, b: 255, a: 0.5 }, { r: 0, g: 0, b: 0, a: 1 });
    expect(blended).toEqual({ r: 128, g: 128, b: 128, a: 1 });
  });

  it('flags WCAG failures, small mobile touch targets, transition:all, Thai tracking, slop gradients, and scroll-reveal spam', () => {
    const snapshot: AuditSnapshot = {
      viewportWidth: 390,
      scrollWidth: 425,
      domNodes: 42,
      imageCount: 1,
      missingAltCount: 1,
      hasReducedMotionRule: false,
      transitionAllCount: 1,
      overshootCount: 1,
      scrollRevealCount: 4,
      maxNestedCardDepth: 3,
      maxNestedBlurDepth: 2,
      slopGradientCount: 1,
      neonHaloCount: 1,
      nonCompositedAnimCount: 1,
      thaiTrackingIssues: [
        { id: 'index.html:12:3', tag: 'h2', letterSpacing: '2px' },
      ],
      smallTouchTargets: [
        { id: 'index.html:15:3', tag: 'button', width: 28, height: 28 },
      ],
      contrastIssues: [
        {
          id: 'index.html:18:3',
          tag: 'p',
          color: 'rgb(82, 82, 91)',
          backgroundColor: 'rgb(24, 24, 27)',
          fontSize: 13,
          fontWeight: 400,
          ratio: 2.31,
          level: 'FAIL',
        },
      ],
    };

    const report = auditSnapshot(snapshot);
    const rules = new Set(report.findings.map((f) => f.rule));
    expect(rules.has('OVERFLOW')).toBe(true);
    expect(rules.has('WCAG')).toBe(true);
    expect(rules.has('TOUCH')).toBe(true);
    expect(rules.has('THAI')).toBe(true);
    expect(rules.has('MD301')).toBe(true);
    expect(rules.has('MD302')).toBe(true);
    expect(rules.has('MD304')).toBe(true);
    expect(rules.has('MD306')).toBe(true);
    expect(rules.has('MD309')).toBe(true);
    expect(rules.has('MD313')).toBe(true);
    expect(rules.has('MD002')).toBe(true);
    expect(rules.has('ALT')).toBe(true);
    expect(rules.has('COMP')).toBe(true);
    expect(report.score).toBeLessThan(60);
    expect(report.errorCount).toBeGreaterThanOrEqual(3);
  });

  it('scores a clean accessible darkroom page at 100 with zero errors or warnings', () => {
    const clean: AuditSnapshot = {
      viewportWidth: 390,
      scrollWidth: 390,
      domNodes: 18,
      imageCount: 1,
      missingAltCount: 0,
      hasReducedMotionRule: true,
      transitionAllCount: 0,
      overshootCount: 0,
      scrollRevealCount: 1,
      maxNestedCardDepth: 1,
      maxNestedBlurDepth: 0,
      slopGradientCount: 0,
      neonHaloCount: 0,
      nonCompositedAnimCount: 0,
      thaiTrackingIssues: [],
      smallTouchTargets: [],
      contrastIssues: [],
    };
    const report = auditSnapshot(clean);
    expect(report.score).toBe(100);
    expect(report.errorCount).toBe(0);
    expect(report.warnCount).toBe(0);
  });
});
