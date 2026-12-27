import { describe, expect, it } from 'vitest';
import { parse } from '@babel/parser';
import { contrastRatio, classifyContrast } from '../src/code-engine/craft-auditor.js';
import {
  LIBRARY_TEMPLATES,
  SECTION_CATEGORIES,
  SECTION_LIBRARY,
  getLibraryTemplate,
  listSectionsByCategory,
  listTemplatesByCategory,
} from '../src/code-engine/library-catalog.js';

const EXPECTED_TEMPLATE_IDS = [
  'html-hero',
  'html-editorial-light',
  'html-thai-saas',
  'html-pricing',
  'html-portfolio',
  'html-waitlist',
  'html-storefront',
  'html-dashboard',
  'html-docs',
  'react-card',
] as const;

const EXPECTED_CATEGORY_COUNTS: Record<string, number> = {
  Navbar: 3,
  Hero: 4,
  Features: 4,
  Pricing: 2,
  Stats: 2,
  Testimonials: 2,
  FAQ: 2,
  Forms: 2,
  Footer: 2,
  'Thai Copy': 2,
};

const MD301_SLOP_GRADIENT_RE =
  /bg-gradient-|linear-gradient|radial-gradient|(from|via|to)-(purple|indigo|violet|fuchsia)-|(bg|text|border)-(purple|indigo|violet|fuchsia)-/i;
const MD306_TRANSITION_ALL_RE = /\btransition-all\b|transition\s*:\s*all\b/i;
const NON_ZERO_TRACKING_RE = /\btracking-(tighter|tight|wide|wider|widest)\b|\btracking-\[/i;
const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;
const UNSAFE_SVG_RE = /<script\b|<foreignObject\b|\bon[a-z]+\s*=|javascript:/i;
const SCRIPT_TAG_RE = /<script\b/i;
const INTERACTIVE_TAG_RE = /<(button|a|input|select|summary)\b[^>]*>/gi;

function extractOpeningTags(source: string): string[] {
  return [...source.matchAll(INTERACTIVE_TAG_RE)].map((m) => m[0]);
}

function assertBalancedHtmlTags(html: string, label: string): void {
  const voidTags = new Set(['meta', 'link', 'input', 'br', 'hr', 'img', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);
  const stripped = html
    .replace(/<!doctype[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  const stack: string[] = [];
  const tagRe = /<\/?([a-z][a-z0-9]*)\b[^>]*\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(stripped)) !== null) {
    const raw = match[0];
    const tag = match[1].toLowerCase();
    if (voidTags.has(tag) || raw.endsWith('/>')) continue;
    if (raw.startsWith('</')) {
      const open = stack.pop();
      expect(open, `${label}: closing </${tag}> mismatched with <${open ?? 'none'}>`).toBe(tag);
    } else {
      stack.push(tag);
    }
  }
  expect(stack, `${label}: unclosed HTML tags remaining`).toEqual([]);
}

describe('LIBRARY_TEMPLATES', () => {
  it('contains all 10 required starter templates with valid unique metadata', () => {
    expect(LIBRARY_TEMPLATES).toHaveLength(10);
    const ids = LIBRARY_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(10);
    for (const requiredId of EXPECTED_TEMPLATE_IDS) {
      expect(ids).toContain(requiredId);
    }
    expect(new Set(LIBRARY_TEMPLATES.map((t) => t.category))).toEqual(
      new Set(['dark', 'light', 'thai', 'react']),
    );
  });

  it('gives every template a unique, sanitized schematicSvg', () => {
    const svgs = new Set<string>();
    for (const tpl of LIBRARY_TEMPLATES) {
      const svg = tpl.schematicSvg.trim();
      expect(svg.startsWith('<svg '), `${tpl.id} schematic must start with <svg`).toBe(true);
      expect(svg.endsWith('</svg>'), `${tpl.id} schematic must end with </svg>`).toBe(true);
      expect(svg, `${tpl.id} schematic must define viewBox`).toContain('viewBox=');
      expect(svg, `${tpl.id} schematic must include aria-label`).toContain('aria-label=');
      expect(UNSAFE_SVG_RE.test(svg), `${tpl.id} schematic contains unsafe markup`).toBe(false);
      svgs.add(svg);
    }
    expect(svgs.size).toBe(10);
  });

  it('enforces zero MD301 slop gradients, zero MD306 transition-all, and zero script injection', () => {
    for (const tpl of LIBRARY_TEMPLATES) {
      for (const [filePath, content] of Object.entries(tpl.files)) {
        expect(MD301_SLOP_GRADIENT_RE.test(content), `${tpl.id}/${filePath} has MD301 gradient/purple`).toBe(false);
        expect(MD306_TRANSITION_ALL_RE.test(content), `${tpl.id}/${filePath} has MD306 transition-all`).toBe(false);

        if (tpl.kind === 'html') {
          expect(SCRIPT_TAG_RE.test(content), `${tpl.id}/${filePath} must not contain <script>`).toBe(false);
          expect(content, `${tpl.id}/${filePath} should include prefers-reduced-motion`).toContain(
            'prefers-reduced-motion: reduce',
          );
        } else if (filePath === 'index.html') {
          // React Vite entry allows strictly the external module entry script with empty body
          const scripts = [...content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
          expect(scripts.length).toBe(1);
          expect(scripts[0][0]).toContain('src="/src/main.tsx"');
          expect(scripts[0][1].trim()).toBe('');
        } else {
          expect(SCRIPT_TAG_RE.test(content), `${tpl.id}/${filePath} must not contain <script>`).toBe(false);
        }
      }
    }
  });

  it('validates balanced HTML markup, min-h-11 interactive controls, and responsive classes', () => {
    for (const tpl of LIBRARY_TEMPLATES) {
      if (tpl.kind === 'html') {
        const html = tpl.files[tpl.entryFile];
        expect(html).toContain('<!doctype html>');
        assertBalancedHtmlTags(html, tpl.id);
        expect(/\b(sm|md|lg):/.test(html), `${tpl.id} must include responsive breakpoints`).toBe(true);

        const controls = extractOpeningTags(html);
        expect(controls.length, `${tpl.id} should include interactive controls`).toBeGreaterThan(0);
        for (const tag of controls) {
          expect(tag, `${tpl.id} control missing min-h-11: ${tag}`).toContain('min-h-11');
        }
      }
    }
  });

  it('validates React starter TSX syntax, @theme tokens, and min-h-11 controls', () => {
    const reactTpl = getLibraryTemplate('react-card');
    expect(reactTpl).toBeDefined();
    expect(reactTpl!.files['src/theme.css']).toContain('@theme {');
    expect(reactTpl!.files['src/theme.css']).toContain('--color-accent:');
    expect(reactTpl!.files['src/main.tsx']).toContain("import './theme.css'");

    for (const tsxPath of ['src/main.tsx', 'src/App.tsx']) {
      const code = reactTpl!.files[tsxPath];
      expect(() =>
        parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'] }),
      ).not.toThrow();
    }

    const appControls = extractOpeningTags(reactTpl!.files['src/App.tsx']);
    expect(appControls.length).toBeGreaterThan(0);
    for (const tag of appControls) {
      expect(tag, `react-card control missing min-h-11: ${tag}`).toContain('min-h-11');
    }
  });

  it('locks Thai copy templates to letter-spacing: 0 with zero non-zero tracking classes', () => {
    const thaiTpl = getLibraryTemplate('html-thai-saas');
    expect(thaiTpl).toBeDefined();
    const html = thaiTpl!.files['index.html'];
    expect(THAI_CHAR_RE.test(html)).toBe(true);
    expect(html).toContain('letter-spacing: 0');
    expect(html).toContain('tracking-normal');
    expect(NON_ZERO_TRACKING_RE.test(html)).toBe(false);
  });

  it('meets WCAG AA/AAA contrast across core template palette pairs', () => {
    const pairs: Array<[string, string, string]> = [
      ['html-hero primary ink', '#f4f4f5', '#18181b'],
      ['html-hero lime CTA', '#09090b', '#a3e635'],
      ['html-editorial-light body', '#44403c', '#fafaf9'],
      ['html-editorial-light terracotta CTA', '#ffffff', '#c2410c'],
      ['html-thai-saas teal CTA', '#ffffff', '#0f766e'],
      ['html-pricing amber CTA', '#09090b', '#fbbf24'],
      ['html-portfolio cyan CTA', '#0a0a0a', '#22d3ee'],
      ['html-waitlist forest CTA', '#ffffff', '#15803d'],
      ['html-storefront red filter', '#ffffff', '#b91c1c'],
      ['html-dashboard sky CTA', '#09090b', '#38bdf8'],
      ['html-docs cyan CTA', '#ffffff', '#0e7490'],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      const level = classifyContrast(ratio, 14, 500);
      expect(
        level === 'AA' || level === 'AAA',
        `${label} contrast ${ratio}:1 (${level}) must be AA or AAA`,
      ).toBe(true);
    }
  });

  it('filters templates accurately by category', () => {
    expect(listTemplatesByCategory('all')).toHaveLength(10);
    expect(listTemplatesByCategory('dark').every((t) => t.category === 'dark')).toBe(true);
    expect(listTemplatesByCategory('light').every((t) => t.category === 'light')).toBe(true);
    expect(listTemplatesByCategory('thai').map((t) => t.id)).toEqual(['html-thai-saas']);
    expect(listTemplatesByCategory('react').map((t) => t.id)).toEqual(['react-card']);
  });
});

describe('SECTION_LIBRARY', () => {
  it('provides >= 25 unique responsive blocks across all 10 required categories', () => {
    expect(SECTION_LIBRARY.length).toBeGreaterThanOrEqual(25);
    expect(new Set(SECTION_LIBRARY.map((s) => s.id)).size).toBe(SECTION_LIBRARY.length);

    for (const category of SECTION_CATEGORIES) {
      const items = listSectionsByCategory(category);
      expect(items.length, `Category ${category} count`).toBeGreaterThanOrEqual(
        EXPECTED_CATEGORY_COUNTS[category],
      );
    }
    expect(listSectionsByCategory('all')).toHaveLength(SECTION_LIBRARY.length);
  });

  it('validates html & jsx payloads, anti-slop rules, min-h-11 controls, and Thai tracking', () => {
    for (const block of SECTION_LIBRARY) {
      expect(block.html.trim().length).toBeGreaterThan(20);
      expect(block.jsx.trim().length).toBeGreaterThan(20);

      expect(MD301_SLOP_GRADIENT_RE.test(block.html), `${block.id} html has MD301`).toBe(false);
      expect(MD301_SLOP_GRADIENT_RE.test(block.jsx), `${block.id} jsx has MD301`).toBe(false);
      expect(MD306_TRANSITION_ALL_RE.test(block.html), `${block.id} html has MD306`).toBe(false);
      expect(MD306_TRANSITION_ALL_RE.test(block.jsx), `${block.id} jsx has MD306`).toBe(false);
      expect(SCRIPT_TAG_RE.test(block.html), `${block.id} html has <script>`).toBe(false);
      expect(SCRIPT_TAG_RE.test(block.jsx), `${block.id} jsx has <script>`).toBe(false);

      expect(/\b(sm|md|lg):/.test(block.html), `${block.id} html missing responsive prefix`).toBe(true);
      expect(/\b(sm|md|lg):/.test(block.jsx), `${block.id} jsx missing responsive prefix`).toBe(true);
      expect(block.jsx, `${block.id} jsx must use className=`).toContain('className=');
      expect(/\bclass="/.test(block.jsx), `${block.id} jsx must not use HTML class=`).toBe(false);

      assertBalancedHtmlTags(block.html, `section:${block.id}:html`);

      // Parse JSX snippet wrapped in a fragment
      expect(
        () => parse(`export const Block = () => (<>${block.jsx}</>);`, {
          sourceType: 'module',
          plugins: ['typescript', 'jsx'],
        }),
        `section:${block.id}:jsx failed Babel parse`,
      ).not.toThrow();

      for (const tag of extractOpeningTags(block.html)) {
        expect(tag, `${block.id} html control missing min-h-11: ${tag}`).toContain('min-h-11');
      }
      for (const tag of extractOpeningTags(block.jsx)) {
        expect(tag, `${block.id} jsx control missing min-h-11: ${tag}`).toContain('min-h-11');
      }

      if (block.category === 'Thai Copy' || THAI_CHAR_RE.test(block.html)) {
        expect(NON_ZERO_TRACKING_RE.test(block.html), `${block.id} Thai html has non-zero tracking`).toBe(false);
        expect(NON_ZERO_TRACKING_RE.test(block.jsx), `${block.id} Thai jsx has non-zero tracking`).toBe(false);
        expect(block.html, `${block.id} Thai html should specify tracking-normal`).toContain('tracking-normal');
      }
    }
  });
});
