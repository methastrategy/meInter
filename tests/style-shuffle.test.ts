import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../src/code-engine/craft-auditor.js';
import {
  applyStyleDeckToCss,
  applyStyleDeckToHtml,
  DEFAULT_STYLE_DECK_STATE,
  shuffleNext,
  STYLE_FONT_PAIRS,
  STYLE_PALETTES,
  STYLE_RADIUS_PRESETS,
  STYLE_SPACING_PRESETS,
  StyleShuffleDeck,
} from '../src/code-engine/style-shuffle.js';

describe('style-shuffle', () => {
  it('ships 12 WCAG-AA palettes with zero purple/indigo slop, 6 Thai-Latin fonts, 3 radii, 3 spacing presets', () => {
    expect(STYLE_PALETTES).toHaveLength(12);
    expect(STYLE_FONT_PAIRS).toHaveLength(6);
    expect(STYLE_RADIUS_PRESETS).toHaveLength(3);
    expect(STYLE_SPACING_PRESETS).toHaveLength(3);

    const forbidden = ['#6366f1', '#8b5cf6', '#a855f7', '#7c3aed', '#4f46e5', '#9333ea'];
    for (const p of STYLE_PALETTES) {
      expect(forbidden).not.toContain(p.accent.toLowerCase());
      expect(contrastRatio(p.text, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.text, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textMuted, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentText, p.accent)).toBeGreaterThanOrEqual(4.5);
    }

    for (const f of STYLE_FONT_PAIRS) {
      expect(f.thaiLetterSpacing).toBe('0');
    }
  });

  it('shuffles deterministically, honors lockable axes, and tracks prev/next history', () => {
    const a = shuffleNext(DEFAULT_STYLE_DECK_STATE, 42, {});
    const b = shuffleNext(DEFAULT_STYLE_DECK_STATE, 42, {});
    expect(a).toEqual(b);

    const locked = shuffleNext(DEFAULT_STYLE_DECK_STATE, 77, { palette: true, font: true });
    expect(locked.paletteId).toBe(DEFAULT_STYLE_DECK_STATE.paletteId);
    expect(locked.fontId).toBe(DEFAULT_STYLE_DECK_STATE.fontId);
    expect(locked.radiusId).not.toBe(DEFAULT_STYLE_DECK_STATE.radiusId);
    expect(locked.spacingId).not.toBe(DEFAULT_STYLE_DECK_STATE.spacingId);

    const deck = new StyleShuffleDeck(DEFAULT_STYLE_DECK_STATE);
    expect(deck.canPrev()).toBe(false);
    const s1 = deck.shuffleNext({}, 10);
    const s2 = deck.shuffleNext({}, 20);
    expect(deck.canPrev()).toBe(true);
    expect(deck.prev()).toEqual(s1);
    expect(deck.canNext()).toBe(true);
    expect(deck.next()).toEqual(s2);
    expect(deck.next()).toBeNull();
  });

  it('patches HTML and CSS (@theme / :root) cleanly and reversibly', () => {
    const html = '<!doctype html><html><head><title>Test</title></head><body><h1>Hi</h1></body></html>';
    const nextState = shuffleNext(DEFAULT_STYLE_DECK_STATE, 99, {});

    const p1 = applyStyleDeckToHtml(html, 'index.html', nextState);
    expect(p1.changed).toBe(true);
    expect(p1.after).toContain('<style data-meinter-theme>');
    expect(p1.after).toContain('--mi-accent:');
    expect(p1.after).toContain('letter-spacing: 0;');

    // Re-applying replaces existing <style data-meinter-theme> cleanly instead of duplicating
    const p2 = applyStyleDeckToHtml(p1.after, 'index.html', DEFAULT_STYLE_DECK_STATE);
    expect(p2.after.match(/<style data-meinter-theme>/g)).toHaveLength(1);
    expect(p2.after).toContain('#a3e635');

    const css = '@theme {\n  --mi-accent: #000000;\n}\n';
    const cssPatch = applyStyleDeckToCss(css, 'src/theme.css', DEFAULT_STYLE_DECK_STATE);
    expect(cssPatch.changed).toBe(true);
    expect(cssPatch.after).toContain('--mi-accent: #a3e635;');
    expect(cssPatch.after).toContain('--mi-thai-tracking: 0;');
  });
});
