/**
 * Starter document templates & artboard presets for meInter Studio.
 * Uses neutral dark/chalk surfaces with Electric Lime accents matching the new visual system.
 */

import type { Document as SceneDocument, Node, NodeSpec, TextProps } from '../engine/meinter-types.js';

export type StarterTemplateId = 'blank' | 'mobile' | 'desktop' | 'card' | 'design-system';
export type ArtboardPresetId = 'mobile' | 'tablet' | 'desktop' | 'card';

export interface TemplateMeta {
  id: StarterTemplateId;
  title: string;
  description: string;
  dimensions: string;
  wireClass: 'is-mobile' | 'is-desktop' | 'is-card' | 'is-tokens';
}

export interface ArtboardPreset {
  id: ArtboardPresetId;
  name: string;
  width: number;
  height: number;
  radius: number;
  fill: string;
  stroke: string;
}

export const CANVAS_FONT = 'IBM Plex Sans Thai, Plus Jakarta Sans, sans-serif';

export function makeTextProps(content: string, fontSize = 18, fontWeight = 500, lineHeight = 1.45): TextProps {
  return { content, fontFamily: CANVAS_FONT, fontSize, fontWeight, lineHeight };
}

export const STARTER_TEMPLATES: readonly TemplateMeta[] = [
  {
    id: 'mobile',
    title: 'Mobile App',
    description: 'iOS-sized screen with header, hero card, and CTA.',
    dimensions: '390 × 844',
    wireClass: 'is-mobile',
  },
  {
    id: 'desktop',
    title: 'Desktop Web',
    description: 'Responsive landing frame with nav, hero, and 3-column grid.',
    dimensions: '1440 × 900',
    wireClass: 'is-desktop',
  },
  {
    id: 'card',
    title: 'Component Card',
    description: 'Auto-Layout UI card ready for Component Master creation.',
    dimensions: '400 × 320',
    wireClass: 'is-card',
  },
  {
    id: 'design-system',
    title: 'Design System Sheet',
    description: 'Color swatches, type scale, Thai/Latin specimen, and tokens.',
    dimensions: '1120 × 720',
    wireClass: 'is-tokens',
  },
];

export const ARTBOARD_PRESETS: Record<ArtboardPresetId, ArtboardPreset> = {
  mobile: { id: 'mobile', name: 'Mobile 390×844', width: 390, height: 844, radius: 28, fill: '#16171b', stroke: '#383a42' },
  tablet: { id: 'tablet', name: 'Tablet 768×1024', width: 768, height: 1024, radius: 20, fill: '#16171b', stroke: '#383a42' },
  desktop: { id: 'desktop', name: 'Desktop 1440×900', width: 1440, height: 900, radius: 12, fill: '#16171b', stroke: '#383a42' },
  card: { id: 'card', name: 'Card 400×320', width: 400, height: 320, radius: 16, fill: '#1e2026', stroke: '#383a42' },
};

function makeNode(spec: NodeSpec, children: string[] = []): Node {
  return {
    id: spec.id,
    kind: spec.kind,
    name: spec.name ?? spec.id,
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    width: spec.width ?? 100,
    height: spec.height ?? 100,
    layoutMode: spec.layoutMode ?? 'free',
    gap: spec.gap ?? 0,
    padding: {
      top: spec.padding?.top ?? 0,
      right: spec.padding?.right ?? 0,
      bottom: spec.padding?.bottom ?? 0,
      left: spec.padding?.left ?? 0,
    },
    alignItems: spec.alignItems ?? 'start',
    justifyContent: spec.justifyContent ?? 'start',
    sizing: {
      widthMode: spec.sizing?.widthMode ?? 'fixed',
      heightMode: spec.sizing?.heightMode ?? 'fixed',
    },
    fill: spec.fill ?? null,
    stroke: spec.stroke ?? null,
    radius: spec.radius ?? null,
    text: spec.text ?? null,
    ...(spec.image ? { image: spec.image } : {}),
    ...(spec.componentId ? { componentId: spec.componentId } : {}),
    ...(spec.instanceOf ? { instanceOf: spec.instanceOf } : {}),
    ...(spec.sourceNodeId ? { sourceNodeId: spec.sourceNodeId } : {}),
    ...(spec.overrides ? { overrides: spec.overrides } : {}),
    children,
  };
}

function baseDocument(nodes: Record<string, Node>, rootChildren: string[]): SceneDocument {
  nodes['root'] = makeNode(
    { id: 'root', kind: 'Frame', name: 'Page 1', x: 0, y: 0, width: 1440, height: 900 },
    rootChildren,
  );
  return {
    schemaVersion: '1.1',
    rootId: 'root',
    pages: [{ id: 'page-1', name: 'Page 1', rootId: 'root' }],
    activePageId: 'page-1',
    assets: {},
    nodes,
    tokens: {
      color: {
        surface: '#16171b',
        raised: '#1e2026',
        border: '#383a42',
        chalk: '#e4e4e7',
        muted: '#a1a1aa',
        lime: '#a3e635',
        inkDark: '#0f1408',
      },
      spacing: { xs: 6, sm: 12, md: 16, lg: 24, xl: 32 },
      radius: { sm: 6, md: 12, lg: 20, pill: 999 },
      fontSize: { caption: 12, body: 15, subtitle: 20, title: 34, display: 48 },
    },
  };
}

export function buildTemplateDocument(templateId: StarterTemplateId): SceneDocument {
  if (templateId === 'blank') {
    return baseDocument({}, []);
  }

  if (templateId === 'mobile') {
    const nodes: Record<string, Node> = {
      'mob-frame': makeNode(
        {
          id: 'mob-frame',
          kind: 'Frame',
          name: 'Mobile App',
          x: 0,
          y: 0,
          width: 390,
          height: 844,
          layoutMode: 'flex-col',
          gap: { $token: 'spacing.md' },
          padding: { top: 44, right: 24, bottom: 28, left: 24 },
          fill: { $token: 'color.surface' },
          stroke: { color: { $token: 'color.border' }, width: 1 },
          radius: 32,
        },
        ['mob-kicker', 'mob-title', 'mob-sub', 'mob-card', 'mob-cta'],
      ),
      'mob-kicker': makeNode({
        id: 'mob-kicker',
        kind: 'Text',
        name: 'Kicker',
        width: 342,
        height: 22,
        fill: { $token: 'color.lime' },
        text: makeTextProps('MEINTER MOBILE KIT', 12, 600, 1.3),
      }),
      'mob-title': makeNode({
        id: 'mob-title',
        kind: 'Text',
        name: 'Headline',
        width: 342,
        height: 92,
        fill: { $token: 'color.chalk' },
        text: makeTextProps('Design faster\nทุกหน้าจอในเครื่องเดียว', 30, 700, 1.25),
      }),
      'mob-sub': makeNode({
        id: 'mob-sub',
        kind: 'Text',
        name: 'Subtitle',
        width: 342,
        height: 48,
        fill: { $token: 'color.muted' },
        text: makeTextProps('Auto-layout mobile screen with live design token bindings.', 14, 400, 1.5),
      }),
      'mob-card': makeNode(
        {
          id: 'mob-card',
          kind: 'Frame',
          name: 'Feature Card',
          width: 342,
          height: 180,
          layoutMode: 'flex-col',
          gap: 10,
          padding: { top: 20, right: 20, bottom: 20, left: 20 },
          fill: { $token: 'color.raised' },
          stroke: { color: { $token: 'color.border' }, width: 1 },
          radius: { $token: 'radius.md' },
        },
        ['mob-dot', 'mob-card-title', 'mob-card-copy'],
      ),
      'mob-dot': makeNode({
        id: 'mob-dot',
        kind: 'Ellipse',
        name: 'Status Dot',
        width: 28,
        height: 28,
        fill: { $token: 'color.lime' },
      }),
      'mob-card-title': makeNode({
        id: 'mob-card-title',
        kind: 'Text',
        name: 'Card Title',
        width: 302,
        height: 28,
        fill: { $token: 'color.chalk' },
        text: makeTextProps('100% Local RAM Engine', 18, 600, 1.35),
      }),
      'mob-card-copy': makeNode({
        id: 'mob-card-copy',
        kind: 'Text',
        name: 'Card Copy',
        width: 302,
        height: 48,
        fill: { $token: 'color.muted' },
        text: makeTextProps('Zero cloud uploads. Export clean SVG, PNG, HTML & Tailwind.', 13, 400, 1.5),
      }),
      'mob-cta': makeNode(
        {
          id: 'mob-cta',
          kind: 'Frame',
          name: 'Primary CTA',
          width: 342,
          height: 48,
          layoutMode: 'flex-row',
          alignItems: 'center',
          justifyContent: 'center',
          fill: { $token: 'color.lime' },
          radius: { $token: 'radius.sm' },
        },
        ['mob-cta-label'],
      ),
      'mob-cta-label': makeNode({
        id: 'mob-cta-label',
        kind: 'Text',
        name: 'CTA Label',
        width: 140,
        height: 24,
        fill: { $token: 'color.inkDark' },
        text: makeTextProps('Get Started', 15, 700, 1.3),
      }),
    };
    return baseDocument(nodes, ['mob-frame']);
  }

  if (templateId === 'desktop') {
    const nodes: Record<string, Node> = {
      'desk-frame': makeNode(
        {
          id: 'desk-frame',
          kind: 'Frame',
          name: 'Desktop Web',
          x: 0,
          y: 0,
          width: 1440,
          height: 900,
          layoutMode: 'flex-col',
          gap: 32,
          padding: { top: 28, right: 64, bottom: 48, left: 64 },
          fill: { $token: 'color.surface' },
          stroke: { color: { $token: 'color.border' }, width: 1 },
          radius: 14,
        },
        ['desk-nav', 'desk-hero', 'desk-grid'],
      ),
      'desk-nav': makeNode(
        {
          id: 'desk-nav',
          kind: 'Frame',
          name: 'Navbar',
          width: 1312,
          height: 56,
          layoutMode: 'flex-row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: { top: 0, right: 20, bottom: 0, left: 20 },
          fill: { $token: 'color.raised' },
          radius: 10,
          stroke: { color: { $token: 'color.border' }, width: 1 },
        },
        ['desk-brand', 'desk-nav-cta'],
      ),
      'desk-brand': makeNode({
        id: 'desk-brand',
        kind: 'Text',
        name: 'Brand',
        width: 160,
        height: 26,
        fill: { $token: 'color.chalk' },
        text: makeTextProps('meInter Studio', 18, 700, 1.3),
      }),
      'desk-nav-cta': makeNode(
        {
          id: 'desk-nav-cta',
          kind: 'Frame',
          name: 'Nav Button',
          width: 120,
          height: 34,
          layoutMode: 'flex-row',
          alignItems: 'center',
          justifyContent: 'center',
          fill: { $token: 'color.lime' },
          radius: 6,
        },
        ['desk-nav-cta-txt'],
      ),
      'desk-nav-cta-txt': makeNode({
        id: 'desk-nav-cta-txt',
        kind: 'Text',
        name: 'Button Text',
        width: 80,
        height: 20,
        fill: { $token: 'color.inkDark' },
        text: makeTextProps('Launch', 13, 700, 1.3),
      }),
      'desk-hero': makeNode(
        {
          id: 'desk-hero',
          kind: 'Frame',
          name: 'Hero Section',
          width: 1312,
          height: 240,
          layoutMode: 'flex-col',
          gap: 14,
          padding: { top: 36, right: 0, bottom: 16, left: 0 },
        },
        ['desk-hero-tag', 'desk-hero-title', 'desk-hero-sub'],
      ),
      'desk-hero-tag': makeNode({
        id: 'desk-hero-tag',
        kind: 'Text',
        name: 'Tag',
        width: 300,
        height: 22,
        fill: { $token: 'color.lime' },
        text: makeTextProps('DESIGN SYSTEMS · PROTOTYPING', 12, 600, 1.3),
      }),
      'desk-hero-title': makeNode({
        id: 'desk-hero-title',
        kind: 'Text',
        name: 'Hero Title',
        width: 960,
        height: 70,
        fill: { $token: 'color.chalk' },
        text: makeTextProps('Interfaces crafted in neutral precision', 46, 700, 1.2),
      }),
      'desk-hero-sub': makeNode({
        id: 'desk-hero-sub',
        kind: 'Text',
        name: 'Hero Subtitle',
        width: 720,
        height: 52,
        fill: { $token: 'color.muted' },
        text: makeTextProps('Token-linked layouts built on Rust/WASM. รองรับภาษาไทยและอังกฤษเต็มรูปแบบ.', 19, 400, 1.5),
      }),
      'desk-grid': makeNode(
        {
          id: 'desk-grid',
          kind: 'Frame',
          name: 'Feature Grid',
          width: 1312,
          height: 260,
          layoutMode: 'flex-row',
          gap: 20,
        },
        ['desk-c1', 'desk-c2', 'desk-c3'],
      ),
      'desk-c1': makeNode({
        id: 'desk-c1',
        kind: 'Frame',
        name: 'Card 1',
        width: 424,
        height: 260,
        layoutMode: 'flex-col',
        gap: 10,
        padding: { top: 24, right: 24, bottom: 24, left: 24 },
        fill: { $token: 'color.raised' },
        stroke: { color: { $token: 'color.border' }, width: 1 },
        radius: 12,
      }, ['desk-c1-t', 'desk-c1-p']),
      'desk-c1-t': makeNode({
        id: 'desk-c1-t', kind: 'Text', name: 'Card 1 Title', width: 376, height: 28,
        fill: { $token: 'color.chalk' }, text: makeTextProps('Multi-Page Canvas', 20, 600, 1.3),
      }),
      'desk-c1-p': makeNode({
        id: 'desk-c1-p', kind: 'Text', name: 'Card 1 Copy', width: 376, height: 56,
        fill: { $token: 'color.muted' }, text: makeTextProps('Organize flows, mobile screens, and specs cleanly across pages.', 14, 400, 1.5),
      }),
      'desk-c2': makeNode({
        id: 'desk-c2',
        kind: 'Frame',
        name: 'Card 2',
        width: 424,
        height: 260,
        layoutMode: 'flex-col',
        gap: 10,
        padding: { top: 24, right: 24, bottom: 24, left: 24 },
        fill: { $token: 'color.raised' },
        stroke: { color: { $token: 'color.border' }, width: 1 },
        radius: 12,
      }, ['desk-c2-t', 'desk-c2-p']),
      'desk-c2-t': makeNode({
        id: 'desk-c2-t', kind: 'Text', name: 'Card 2 Title', width: 376, height: 28,
        fill: { $token: 'color.chalk' }, text: makeTextProps('Master Components', 20, 600, 1.3),
      }),
      'desk-c2-p': makeNode({
        id: 'desk-c2-p', kind: 'Text', name: 'Card 2 Copy', width: 376, height: 56,
        fill: { $token: 'color.muted' }, text: makeTextProps('Update once on the Master and propagate to every linked instance.', 14, 400, 1.5),
      }),
      'desk-c3': makeNode({
        id: 'desk-c3',
        kind: 'Frame',
        name: 'Card 3',
        width: 424,
        height: 260,
        layoutMode: 'flex-col',
        gap: 10,
        padding: { top: 24, right: 24, bottom: 24, left: 24 },
        fill: { $token: 'color.raised' },
        stroke: { color: { $token: 'color.border' }, width: 1 },
        radius: 12,
      }, ['desk-c3-t', 'desk-c3-p']),
      'desk-c3-t': makeNode({
        id: 'desk-c3-t', kind: 'Text', name: 'Card 3 Title', width: 376, height: 28,
        fill: { $token: 'color.chalk' }, text: makeTextProps('Code Export', 20, 600, 1.3),
      }),
      'desk-c3-p': makeNode({
        id: 'desk-c3-p', kind: 'Text', name: 'Card 3 Copy', width: 376, height: 56,
        fill: { $token: 'color.muted' }, text: makeTextProps('Emit production SVG, PNG (1x–3x), HTML+CSS, and Tailwind markup.', 14, 400, 1.5),
      }),
    };
    return baseDocument(nodes, ['desk-frame']);
  }

  if (templateId === 'card') {
    const nodes: Record<string, Node> = {
      'card-root': makeNode(
        {
          id: 'card-root',
          kind: 'Frame',
          name: 'Component Card',
          x: 0,
          y: 0,
          width: 400,
          height: 320,
          layoutMode: 'flex-col',
          gap: 16,
          padding: { top: 24, right: 24, bottom: 24, left: 24 },
          fill: { $token: 'color.surface' },
          stroke: { color: { $token: 'color.border' }, width: 1 },
          radius: 16,
          componentId: 'card-root',
        },
        ['card-top', 'card-title', 'card-desc', 'card-btn'],
      ),
      'card-top': makeNode(
        {
          id: 'card-top',
          kind: 'Frame',
          name: 'Header Row',
          width: 352,
          height: 36,
          layoutMode: 'flex-row',
          alignItems: 'center',
          justifyContent: 'space-between',
        },
        ['card-avatar', 'card-badge'],
      ),
      'card-avatar': makeNode({
        id: 'card-avatar', kind: 'Ellipse', name: 'Avatar', width: 36, height: 36,
        fill: { $token: 'color.lime' },
      }),
      'card-badge': makeNode({
        id: 'card-badge', kind: 'Text', name: 'Badge', width: 88, height: 22,
        fill: { $token: 'color.lime' }, text: makeTextProps('MASTER', 12, 700, 1.3),
      }),
      'card-title': makeNode({
        id: 'card-title', kind: 'Text', name: 'Title', width: 352, height: 36,
        fill: { $token: 'color.chalk' }, text: makeTextProps('Reusable Card Component', 22, 700, 1.3),
      }),
      'card-desc': makeNode({
        id: 'card-desc', kind: 'Text', name: 'Description', width: 352, height: 72,
        fill: { $token: 'color.muted' }, text: makeTextProps('Instantiate from the Inspector or Command Palette (Ctrl+K). Local overrides stay intact.', 14, 400, 1.5),
      }),
      'card-btn': makeNode(
        {
          id: 'card-btn', kind: 'Frame', name: 'Action Button', width: 160, height: 42,
          layoutMode: 'flex-row', alignItems: 'center', justifyContent: 'center',
          fill: { $token: 'color.chalk' }, radius: 8,
        },
        ['card-btn-label'],
      ),
      'card-btn-label': makeNode({
        id: 'card-btn-label', kind: 'Text', name: 'Label', width: 112, height: 22,
        fill: { $token: 'color.inkDark' }, text: makeTextProps('Inspect', 14, 600, 1.3),
      }),
    };
    return baseDocument(nodes, ['card-root']);
  }

  // design-system
  const nodes: Record<string, Node> = {
    'ds-sheet': makeNode(
      {
        id: 'ds-sheet',
        kind: 'Frame',
        name: 'Design System Sheet',
        x: 0,
        y: 0,
        width: 1040,
        height: 640,
        fill: { $token: 'color.surface' },
        stroke: { color: { $token: 'color.border' }, width: 1 },
        radius: 16,
      },
      ['ds-kicker', 'ds-title', 'ds-sub', 'ds-swatch-1', 'ds-swatch-2', 'ds-swatch-3', 'ds-swatch-4', 'ds-type-box'],
    ),
    'ds-kicker': makeNode({
      id: 'ds-kicker', kind: 'Text', name: 'Sheet Kicker', x: 40, y: 36, width: 420, height: 24,
      fill: { $token: 'color.lime' }, text: makeTextProps('MEINTER DESIGN TOKENS v1.1', 13, 600, 1.3),
    }),
    'ds-title': makeNode({
      id: 'ds-title', kind: 'Text', name: 'Sheet Headline', x: 40, y: 68, width: 680, height: 64,
      fill: { $token: 'color.chalk' }, text: makeTextProps('Chalk Monochrome + Lime', 44, 700, 1.2),
    }),
    'ds-sub': makeNode({
      id: 'ds-sub', kind: 'Text', name: 'Sheet Subtitle', x: 40, y: 138, width: 680, height: 34,
      fill: { $token: 'color.muted' }, text: makeTextProps('Neutral chrome keeps canvas color evaluation 100% accurate · ระบบสีกลางสำหรับงานออกแบบ', 16, 400, 1.45),
    }),
    'ds-swatch-1': makeNode({
      id: 'ds-swatch-1', kind: 'Rect', name: 'Swatch Surface', x: 40, y: 204, width: 220, height: 112,
      fill: { $token: 'color.raised' }, stroke: { color: { $token: 'color.border' }, width: 1 }, radius: 12,
    }),
    'ds-swatch-2': makeNode({
      id: 'ds-swatch-2', kind: 'Rect', name: 'Swatch Border', x: 284, y: 204, width: 220, height: 112,
      fill: { $token: 'color.border' }, radius: 12,
    }),
    'ds-swatch-3': makeNode({
      id: 'ds-swatch-3', kind: 'Rect', name: 'Swatch Chalk', x: 528, y: 204, width: 220, height: 112,
      fill: { $token: 'color.chalk' }, radius: 12,
    }),
    'ds-swatch-4': makeNode({
      id: 'ds-swatch-4', kind: 'Rect', name: 'Swatch Lime', x: 772, y: 204, width: 228, height: 112,
      fill: { $token: 'color.lime' }, radius: 12,
    }),
    'ds-type-box': makeNode(
      {
        id: 'ds-type-box', kind: 'Frame', name: 'Typography Card', x: 40, y: 348, width: 960, height: 248,
        layoutMode: 'flex-col', gap: 14, padding: { top: 28, right: 32, bottom: 28, left: 32 },
        fill: { $token: 'color.raised' }, stroke: { color: { $token: 'color.border' }, width: 1 }, radius: 12,
      },
      ['ds-thai', 'ds-latin', 'ds-meta'],
    ),
    'ds-thai': makeNode({
      id: 'ds-thai', kind: 'Text', name: 'Thai Sample', width: 896, height: 56,
      fill: { $token: 'color.chalk' }, text: makeTextProps('ตัวอักษรคมชัด สัดส่วนสมดุลทั้งไทยและอังกฤษ', 34, 700, 1.35),
    }),
    'ds-latin': makeNode({
      id: 'ds-latin', kind: 'Text', name: 'Latin Sample', width: 896, height: 48,
      fill: { $token: 'color.muted' }, text: makeTextProps('The quick brown fox jumps over the lazy dog — 0123456789', 26, 500, 1.35),
    }),
    'ds-meta': makeNode({
      id: 'ds-meta', kind: 'Text', name: 'Type Meta', width: 896, height: 28,
      fill: { $token: 'color.lime' }, text: makeTextProps('IBM Plex Sans Thai · Plus Jakarta Sans · letter-spacing: 0', 14, 500, 1.4),
    }),
  };
  return baseDocument(nodes, ['ds-sheet']);
}

export function buildTemplateJson(templateId: StarterTemplateId): string {
  return JSON.stringify(buildTemplateDocument(templateId));
}
