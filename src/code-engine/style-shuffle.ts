/**
 * Deterministic Curated Design-Deck Shuffler (zero purple/indigo AI slop).
 * - 12 WCAG-AA verified palettes
 * - 6 Thai-Latin typography pairs (Thai letter-spacing locked to 0)
 * - 3 radius/elevation presets
 * - 3 rhythm/spacing presets
 * - 4 lockable axes (`palette`, `font`, `radius`, `spacing`)
 * - Deterministic deck history (`shuffleNext` / `prev` / `next`) + pure HTML/CSS patchers
 */

import { patchCssVariable } from './css-patcher.js';
import { applyRanges, makePatchResult } from './html-patcher.js';
import type { PatchResult } from './types.js';

export type StyleAxis = 'palette' | 'font' | 'radius' | 'spacing';

export interface StylePalette {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
}

export interface StyleFontPair {
  id: string;
  label: string;
  thai: string;
  latin: string;
  headingFamily: string;
  bodyFamily: string;
  thaiLetterSpacing: '0';
}

export interface StyleRadiusPreset {
  id: 'sharp' | 'balanced' | 'soft';
  label: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
  elevation: string;
}

export interface StyleSpacingPreset {
  id: 'compact' | 'balanced' | 'airy';
  label: string;
  sectionPad: string;
  cardPad: string;
  gapUnit: string;
}

export interface StyleLocks {
  palette?: boolean;
  font?: boolean;
  radius?: boolean;
  spacing?: boolean;
}

export interface StyleDeckState {
  paletteId: string;
  fontId: string;
  radiusId: StyleRadiusPreset['id'];
  spacingId: StyleSpacingPreset['id'];
  seed: number;
}

export interface ResolvedStyleDeck {
  state: StyleDeckState;
  palette: StylePalette;
  font: StyleFontPair;
  radius: StyleRadiusPreset;
  spacing: StyleSpacingPreset;
}

/** 12 curated WCAG-AA palettes (zero purple/indigo clichés). */
export const STYLE_PALETTES: readonly StylePalette[] = [
  {
    id: 'darkroom-lime',
    name: 'Darkroom Lime',
    mode: 'dark',
    bg: '#09090b',
    surface: '#18181b',
    surfaceAlt: '#27272a',
    border: '#3f3f46',
    text: '#f4f4f5',
    textMuted: '#a1a1aa',
    accent: '#a3e635',
    accentText: '#09090b',
  },
  {
    id: 'editorial-paper',
    name: 'Editorial Paper Light',
    mode: 'light',
    bg: '#f8f7f4',
    surface: '#ffffff',
    surfaceAlt: '#efede8',
    border: '#d6d3cd',
    text: '#18181b',
    textMuted: '#52525b',
    accent: '#18181b',
    accentText: '#ffffff',
  },
  {
    id: 'warm-sand',
    name: 'Warm Sand',
    mode: 'light',
    bg: '#f5efe6',
    surface: '#fffcf7',
    surfaceAlt: '#ebe2d5',
    border: '#d6c7b4',
    text: '#1c1917',
    textMuted: '#57534e',
    accent: '#9a3412',
    accentText: '#fff7ed',
  },
  {
    id: 'swiss-mono',
    name: 'Swiss Red/Mono',
    mode: 'light',
    bg: '#f4f4f5',
    surface: '#ffffff',
    surfaceAlt: '#e4e4e7',
    border: '#d4d4d8',
    text: '#09090b',
    textMuted: '#52525b',
    accent: '#b91c1c',
    accentText: '#ffffff',
  },
  {
    id: 'ocean-slate',
    name: 'Ocean Slate',
    mode: 'dark',
    bg: '#0b1220',
    surface: '#111c30',
    surfaceAlt: '#1b2b47',
    border: '#2c4166',
    text: '#f1f5f9',
    textMuted: '#94a3b8',
    accent: '#38bdf8',
    accentText: '#082f49',
  },
  {
    id: 'emerald-bento',
    name: 'Emerald Bento',
    mode: 'dark',
    bg: '#07130f',
    surface: '#0f221b',
    surfaceAlt: '#17342a',
    border: '#265041',
    text: '#ecfdf5',
    textMuted: '#9ec4b5',
    accent: '#34d399',
    accentText: '#052e16',
  },
  {
    id: 'graphite-amber',
    name: 'Graphite Amber',
    mode: 'dark',
    bg: '#111113',
    surface: '#1c1c1f',
    surfaceAlt: '#27272b',
    border: '#3f3f46',
    text: '#f4f4f5',
    textMuted: '#a1a1aa',
    accent: '#fbbf24',
    accentText: '#18181b',
  },
  {
    id: 'nordic-mist',
    name: 'Nordic Mist',
    mode: 'light',
    bg: '#eef2f6',
    surface: '#ffffff',
    surfaceAlt: '#e2e8f0',
    border: '#cbd5e1',
    text: '#0f172a',
    textMuted: '#475569',
    accent: '#0369a1',
    accentText: '#ffffff',
  },
  {
    id: 'forest-ink',
    name: 'Forest Ink',
    mode: 'dark',
    bg: '#0c140e',
    surface: '#152218',
    surfaceAlt: '#1f3223',
    border: '#314c36',
    text: '#f0fdf4',
    textMuted: '#a7c4ad',
    accent: '#86efac',
    accentText: '#052e16',
  },
  {
    id: 'terracotta-light',
    name: 'Terracotta Light',
    mode: 'light',
    bg: '#faf4f0',
    surface: '#ffffff',
    surfaceAlt: '#f2e6de',
    border: '#dfc9bc',
    text: '#231815',
    textMuted: '#644a42',
    accent: '#c2410c',
    accentText: '#fff7ed',
  },
  {
    id: 'midnight-cyan',
    name: 'Midnight Cyan',
    mode: 'dark',
    bg: '#061116',
    surface: '#0d2028',
    surfaceAlt: '#16313d',
    border: '#244b5c',
    text: '#ecfeff',
    textMuted: '#94bcc7',
    accent: '#22d3ee',
    accentText: '#083344',
  },
  {
    id: 'charcoal-gold',
    name: 'Charcoal Gold',
    mode: 'dark',
    bg: '#141312',
    surface: '#201e1c',
    surfaceAlt: '#2e2b28',
    border: '#443f3a',
    text: '#fafaf9',
    textMuted: '#b5afa8',
    accent: '#eab308',
    accentText: '#1c1917',
  },
];

/** 6 curated Thai-Latin font pairings (all enforce Thai letter-spacing: 0). */
export const STYLE_FONT_PAIRS: readonly StyleFontPair[] = [
  {
    id: 'ibm-plex-jakarta',
    label: 'IBM Plex Thai + Jakarta',
    thai: 'IBM Plex Sans Thai',
    latin: 'Plus Jakarta Sans',
    headingFamily: "'Plus Jakarta Sans', 'IBM Plex Sans Thai', system-ui, sans-serif",
    bodyFamily: "'IBM Plex Sans Thai', 'Plus Jakarta Sans', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
  {
    id: 'anuphan-space',
    label: 'Anuphan + Space Grotesk',
    thai: 'Anuphan',
    latin: 'Space Grotesk',
    headingFamily: "'Space Grotesk', 'Anuphan', system-ui, sans-serif",
    bodyFamily: "'Anuphan', 'Space Grotesk', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
  {
    id: 'noto-dm',
    label: 'Noto Sans Thai + DM Sans',
    thai: 'Noto Sans Thai',
    latin: 'DM Sans',
    headingFamily: "'DM Sans', 'Noto Sans Thai', system-ui, sans-serif",
    bodyFamily: "'Noto Sans Thai', 'DM Sans', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
  {
    id: 'sarabun-instrument',
    label: 'Sarabun + Instrument Serif',
    thai: 'Sarabun',
    latin: 'Instrument Serif',
    headingFamily: "'Instrument Serif', 'Sarabun', Georgia, serif",
    bodyFamily: "'Sarabun', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
  {
    id: 'ibm-plex-jetbrains',
    label: 'IBM Plex Thai + JetBrains Mono',
    thai: 'IBM Plex Sans Thai',
    latin: 'JetBrains Mono',
    headingFamily: "'JetBrains Mono', 'IBM Plex Sans Thai', monospace",
    bodyFamily: "'IBM Plex Sans Thai', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
  {
    id: 'prompt-manrope',
    label: 'Prompt + Manrope',
    thai: 'Prompt',
    latin: 'Manrope',
    headingFamily: "'Manrope', 'Prompt', system-ui, sans-serif",
    bodyFamily: "'Prompt', 'Manrope', system-ui, sans-serif",
    thaiLetterSpacing: '0',
  },
];

/** 3 radius & elevation presets. */
export const STYLE_RADIUS_PRESETS: readonly StyleRadiusPreset[] = [
  {
    id: 'sharp',
    label: 'Sharp',
    radiusSm: '2px',
    radiusMd: '4px',
    radiusLg: '6px',
    elevation: 'none',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    radiusSm: '6px',
    radiusMd: '10px',
    radiusLg: '16px',
    elevation: '0 1px 2px rgba(0, 0, 0, 0.12)',
  },
  {
    id: 'soft',
    label: 'Soft',
    radiusSm: '10px',
    radiusMd: '16px',
    radiusLg: '24px',
    elevation: '0 8px 24px rgba(0, 0, 0, 0.14)',
  },
];

/** 3 spacing / rhythm presets. */
export const STYLE_SPACING_PRESETS: readonly StyleSpacingPreset[] = [
  {
    id: 'compact',
    label: 'Compact',
    sectionPad: '20px',
    cardPad: '16px',
    gapUnit: '12px',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    sectionPad: '32px',
    cardPad: '24px',
    gapUnit: '16px',
  },
  {
    id: 'airy',
    label: 'Airy',
    sectionPad: '48px',
    cardPad: '32px',
    gapUnit: '24px',
  },
];

export const DEFAULT_STYLE_DECK_STATE: StyleDeckState = {
  paletteId: 'darkroom-lime',
  fontId: 'ibm-plex-jakarta',
  radiusId: 'balanced',
  spacingId: 'balanced',
  seed: 1,
};

/** Deterministic Mulberry32 PRNG. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDifferent<T>(items: readonly T[], currentIdx: number, rng: () => number): T {
  if (items.length <= 1) return items[0];
  const offset = 1 + Math.floor(rng() * (items.length - 1));
  return items[(currentIdx + offset) % items.length];
}

export function resolveStyleDeck(state: StyleDeckState): ResolvedStyleDeck {
  const palette = STYLE_PALETTES.find((p) => p.id === state.paletteId) ?? STYLE_PALETTES[0];
  const font = STYLE_FONT_PAIRS.find((f) => f.id === state.fontId) ?? STYLE_FONT_PAIRS[0];
  const radius = STYLE_RADIUS_PRESETS.find((r) => r.id === state.radiusId) ?? STYLE_RADIUS_PRESETS[1];
  const spacing = STYLE_SPACING_PRESETS.find((s) => s.id === state.spacingId) ?? STYLE_SPACING_PRESETS[1];
  return { state, palette, font, radius, spacing };
}

/**
 * Pure deterministic shuffler: given current state, seed, and lock flags, produces
 * the next curated StyleDeckState while leaving locked axes untouched.
 */
export function shuffleNext(
  current: StyleDeckState,
  seed: number,
  locks: StyleLocks = {},
): StyleDeckState {
  const rng = mulberry32(seed);
  const pIdx = Math.max(0, STYLE_PALETTES.findIndex((p) => p.id === current.paletteId));
  const fIdx = Math.max(0, STYLE_FONT_PAIRS.findIndex((f) => f.id === current.fontId));
  const rIdx = Math.max(0, STYLE_RADIUS_PRESETS.findIndex((r) => r.id === current.radiusId));
  const sIdx = Math.max(0, STYLE_SPACING_PRESETS.findIndex((s) => s.id === current.spacingId));

  return {
    paletteId: locks.palette ? current.paletteId : pickDifferent(STYLE_PALETTES, pIdx, rng).id,
    fontId: locks.font ? current.fontId : pickDifferent(STYLE_FONT_PAIRS, fIdx, rng).id,
    radiusId: locks.radius ? current.radiusId : pickDifferent(STYLE_RADIUS_PRESETS, rIdx, rng).id,
    spacingId: locks.spacing ? current.spacingId : pickDifferent(STYLE_SPACING_PRESETS, sIdx, rng).id,
    seed,
  };
}

/** Stateful deterministic history wrapper for UI `← / Shuffle / →`. */
export class StyleShuffleDeck {
  #history: StyleDeckState[];
  #cursor = 0;
  #nextSeed: number;

  constructor(initial: StyleDeckState = DEFAULT_STYLE_DECK_STATE) {
    this.#history = [{ ...initial }];
    this.#nextSeed = initial.seed + 1;
  }

  current(): StyleDeckState {
    return { ...this.#history[this.#cursor] };
  }

  resolved(): ResolvedStyleDeck {
    return resolveStyleDeck(this.#history[this.#cursor]);
  }

  canPrev(): boolean {
    return this.#cursor > 0;
  }

  canNext(): boolean {
    return this.#cursor < this.#history.length - 1;
  }

  shuffleNext(locks: StyleLocks = {}, seed?: number): StyleDeckState {
    const useSeed = seed ?? this.#nextSeed++;
    if (seed !== undefined) this.#nextSeed = seed + 1;
    const next = shuffleNext(this.#history[this.#cursor], useSeed, locks);
    this.#history = this.#history.slice(0, this.#cursor + 1);
    this.#history.push(next);
    this.#cursor = this.#history.length - 1;
    return { ...next };
  }

  prev(): StyleDeckState | null {
    if (!this.canPrev()) return null;
    this.#cursor--;
    return { ...this.#history[this.#cursor] };
  }

  next(): StyleDeckState | null {
    if (!this.canNext()) return null;
    this.#cursor++;
    return { ...this.#history[this.#cursor] };
  }

  reset(state: StyleDeckState = DEFAULT_STYLE_DECK_STATE): StyleDeckState {
    this.#history = [{ ...state }];
    this.#cursor = 0;
    this.#nextSeed = state.seed + 1;
    return { ...state };
  }
}

export function deckToCssVars(state: StyleDeckState): Record<string, string> {
  const { palette, font, radius, spacing } = resolveStyleDeck(state);
  return {
    '--mi-bg': palette.bg,
    '--mi-surface': palette.surface,
    '--mi-surface-alt': palette.surfaceAlt,
    '--mi-border': palette.border,
    '--mi-text': palette.text,
    '--mi-text-muted': palette.textMuted,
    '--mi-accent': palette.accent,
    '--mi-accent-text': palette.accentText,
    '--mi-font-heading': font.headingFamily,
    '--mi-font-body': font.bodyFamily,
    '--mi-thai-tracking': font.thaiLetterSpacing,
    '--mi-radius-sm': radius.radiusSm,
    '--mi-radius-md': radius.radiusMd,
    '--mi-radius-lg': radius.radiusLg,
    '--mi-elevation': radius.elevation,
    '--mi-pad-section': spacing.sectionPad,
    '--mi-pad-card': spacing.cardPad,
    '--mi-gap': spacing.gapUnit,
  };
}

export function buildThemeStyleCss(state: StyleDeckState): string {
  const { palette, font, radius, spacing } = resolveStyleDeck(state);
  const vars = deckToCssVars(state);
  const varLines = Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  return `:root {\n${varLines}\n  color-scheme: ${palette.mode};\n}
body {
  background-color: var(--mi-bg);
  color: var(--mi-text);
  font-family: ${font.bodyFamily};
  letter-spacing: ${font.thaiLetterSpacing};
}
h1, h2, h3, h4 {
  font-family: ${font.headingFamily};
  color: var(--mi-text);
}
main {
  gap: ${spacing.gapUnit};
}
section, article, header {
  background-color: var(--mi-surface);
  border-color: var(--mi-border);
  border-radius: ${radius.radiusLg};
  box-shadow: ${radius.elevation};
}
section {
  padding: ${spacing.sectionPad};
}
article {
  padding: ${spacing.cardPad};
}
button {
  border-radius: ${radius.radiusMd};
}`;
}

const THEME_STYLE_RE = /<style\s+data-meinter-theme(?:\s[^>]*)?>[\s\S]*?<\/style>/i;

/**
 * Applies a curated StyleDeck to an HTML file by upserting a managed `<style data-meinter-theme>` block.
 * Pure and reversible via `CommandHistory` (`Ctrl+Z`).
 */
export function applyStyleDeckToHtml(
  source: string,
  file: string,
  state: StyleDeckState,
): PatchResult {
  const css = buildThemeStyleCss(state);
  const tag = `<style data-meinter-theme>\n${css}\n</style>`;
  const existing = THEME_STYLE_RE.exec(source);

  let after: string;
  if (existing && existing.index !== undefined) {
    after = applyRanges(source, [
      { start: existing.index, end: existing.index + existing[0].length, text: tag },
    ]);
  } else if (/<\/head>/i.test(source)) {
    after = source.replace(/<\/head>/i, () => `  ${tag}\n</head>`);
  } else {
    after = `${tag}\n${source}`;
  }
  return makePatchResult(file, source, after);
}

/**
 * Applies curated StyleDeck CSS custom properties to a stylesheet (`@theme` if present, else `:root`).
 */
export function applyStyleDeckToCss(
  source: string,
  file: string,
  state: StyleDeckState,
): PatchResult {
  const scope = /@theme\b/.test(source) ? '@theme' : ':root';
  const vars = deckToCssVars(state);
  let current = source;
  for (const [name, value] of Object.entries(vars)) {
    const res = patchCssVariable(current, file, name, value, { scope, createBlock: true });
    if (res.changed) current = res.after;
  }
  return makePatchResult(file, source, current);
}
