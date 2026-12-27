import { describe, expect, it } from 'vitest';
import {
  applyMotionToHtml,
  compileMotion,
  compileSpringLinear,
  DEFAULT_MOTION_SPEC,
  detectMotionViolations,
  removeMotionFromHtml,
  sanitizeCssIdent,
  type MotionSpec,
} from '../src/code-engine/motion-compiler.js';

describe('motion-compiler (compositor-first, 0 kB JS)', () => {
  it('solves spring physics into a deterministic CSS linear() easing curve', () => {
    const a = compileSpringLinear({ stiffness: 260, damping: 24, mass: 1 }, 12);
    const b = compileSpringLinear({ stiffness: 260, damping: 24, mass: 1 }, 12);
    expect(a).toEqual(b);
    expect(a.easing.startsWith('linear(')).toBe(true);
    expect(a.easing.endsWith(')')).toBe(true);
    // Boundary invariants: starts at 0, settles at 1
    expect(a.samples[0]).toBe(0);
    expect(a.samples[a.samples.length - 1]).toBe(1);
    expect(a.durationMs).toBeGreaterThanOrEqual(180);
    expect(a.durationMs).toBeLessThanOrEqual(1400);
    // Underdamped spring slightly overshoots or critically damped stays monotonic near 1
    const critically = compileSpringLinear({ stiffness: 200, damping: 28.2843, mass: 1 }, 16);
    expect(Math.max(...critically.samples)).toBeLessThanOrEqual(1.01);
  });

  it('sanitizes CSS view-transition identifiers strictly', () => {
    expect(sanitizeCssIdent('Hero Card! 01')).toBe('hero-card-01');
    expect(sanitizeCssIdent('123abc')).toBe('vt-123abc');
    expect(sanitizeCssIdent('___')).toBe('');
    expect(sanitizeCssIdent('a;background:url(x)')).toBe('a-background-url-x');
  });

  it('compiles compositor-only entrance keyframes and reduced-motion guard with zero JS', () => {
    const spec: MotionSpec = {
      ...DEFAULT_MOTION_SPEC,
      key: 'hero-lead',
      effect: 'slide-up',
      easingMode: 'spring',
      spring: { stiffness: 300, damping: 26, mass: 1 },
      durationMs: 360,
      delayMs: 40,
      scrollTimeline: 'view',
      scrollRange: 'entry 0% cover 40%',
      viewTransitionName: 'Hero Title',
      mpaViewTransition: true,
      surface: ['hairline', 'grain', 'spotlight'],
    };
    const out = compileMotion(spec);
    expect(out.jsBytes).toBe(0);
    expect(out.css).not.toMatch(/<script|javascript:|transition:\s*all/i);
    expect(out.css).toContain('@keyframes mi-fx-hero-lead');
    expect(out.css).toContain('transform: translate3d(');
    expect(out.css).toContain('animation-timeline: view()');
    expect(out.css).toContain('animation-range: entry 0% cover 40%');
    expect(out.css).toContain('view-transition-name: hero-title');
    expect(out.css).toContain('@view-transition { navigation: auto; }');
    expect(out.css).toContain('feTurbulence');
    expect(out.css).toContain('0.03'); // <= 3% grain opacity invariant
    expect(out.css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(out.css).toContain('animation: none');
    // Must not animate layout properties
    expect(out.css).not.toMatch(/\b(width|height|top|left|margin|padding)\s*:/i);
  });

  it('flags banned transition: all, non-composited props, and overshoot curves', () => {
    const v = detectMotionViolations({
      css: '.card { transition: all 300ms cubic-bezier(0.3, -0.4, 0.5, 1.4); animation: grow 1s; } @keyframes grow { from { width: 10px; } to { width: 100px; } }',
    });
    const rules = v.map((item) => item.rule);
    expect(rules).toContain('MD306');
    expect(rules).toContain('COMP');
    expect(rules).toContain('MD002');
  });

  it('applies and removes pure-CSS motion atomically in HTML without mutating unrelated lines', () => {
    const html = `<!doctype html>
<html>
<head>
  <title>Demo</title>
</head>
<body>
  <h1 class="text-4xl font-bold">Hello</h1>
  <p class="text-zinc-400">Keep intact</p>
</body>
</html>`;
    const applied = applyMotionToHtml(html, 'index.html', 7, 3, {
      ...DEFAULT_MOTION_SPEC,
      key: 'h1-main',
      effect: 'fade-in',
      durationMs: 280,
    });
    expect(applied.changed).toBe(true);
    expect(applied.after).toContain('data-mi-fx="h1-main"');
    expect(applied.after).toContain('<style data-meinter-motion>');
    expect(applied.after).toContain('prefers-reduced-motion: reduce');
    expect(applied.after).toContain('<p class="text-zinc-400">Keep intact</p>');
    expect(applied.after).not.toContain('<script');

    // Re-applying same key replaces instead of duplicating style tags or attributes.
    // Find <h1>'s updated line after inserting <style data-meinter-motion> into <head>.
    const h1LineAfterApply = applied.after.split('\n').findIndex((l) => l.includes('<h1')) + 1;
    const updated = applyMotionToHtml(applied.after, 'index.html', h1LineAfterApply, 3, {
      ...DEFAULT_MOTION_SPEC,
      key: 'h1-main',
      effect: 'scale-in',
      durationMs: 220,
    });
    expect(updated.after.match(/data-meinter-motion/g)?.length).toBe(1);
    expect(updated.after.match(/<h1[^>]*data-mi-fx="h1-main"/g)?.length).toBe(1);
    expect(updated.after).toContain('scale(');

    // Removing restores clean HTML with no leftover empty style block
    const h1LineAfterUpdate = updated.after.split('\n').findIndex((l) => l.includes('<h1')) + 1;
    const removed = removeMotionFromHtml(updated.after, 'index.html', h1LineAfterUpdate, 3);
    expect(removed.changed).toBe(true);
    expect(removed.after).not.toContain('data-mi-fx=');
    expect(removed.after).not.toContain('data-meinter-motion');
    expect(removed.after).toContain('<p class="text-zinc-400">Keep intact</p>');
  });
});
