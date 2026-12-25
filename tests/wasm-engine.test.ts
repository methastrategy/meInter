import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import init, { MeInterEngine } from '../src/wasm/meinter_wasm.js';
import { buildTemplateJson, STARTER_TEMPLATES } from '../src/canvas/templates.js';

const wasmPath = fileURLToPath(new URL('../src/wasm/meinter_wasm_bg.wasm', import.meta.url));

describe('wasm-engine integration', () => {
  beforeAll(async () => {
    await init({ module_or_path: readFileSync(wasmPath) });
  });

  it('loads, computes layout, and exports every starter template in real WASM', () => {
    const engine = new MeInterEngine();
    const ids = ['blank', ...STARTER_TEMPLATES.map((t) => t.id)] as const;
    for (const id of ids) {
      const json = buildTemplateJson(id);
      engine.load_meinter_json(json);
      const state = JSON.parse(engine.get_state_json());
      expect(state.schemaVersion).toBe('1.1');
      const layout = JSON.parse(engine.compute_layout_json());
      expect(layout[state.rootId]).toBeDefined();
      expect(engine.export_svg()).toContain('<svg ');
      expect(engine.export_html_css()).toContain('<!doctype html>');
      expect(engine.export_tailwind()).toContain('<div class="');
    }
    engine.free();
  });

  it('upgrades legacy v1.0 JSON and executes multi-page + component + image commands', () => {
    const engine = new MeInterEngine();
    engine.load_meinter_json(JSON.stringify({
      schemaVersion: '1.0',
      rootId: 'root',
      nodes: {
        root: { id: 'root', kind: 'Frame', name: 'Root', width: 800, height: 600, children: ['card'] },
        card: {
          id: 'card', kind: 'Frame', name: 'Card', x: 10, y: 10, width: 200, height: 100,
          fill: '#16171b', children: ['txt'],
        },
        txt: {
          id: 'txt', kind: 'Text', name: 'Title', x: 12, y: 12, width: 160, height: 24,
          fill: '#e4e4e7',
          text: { content: 'Hello', fontFamily: 'IBM Plex Sans Thai', fontSize: 16, fontWeight: 600, lineHeight: 1.4 },
          children: [],
        },
      },
      tokens: { color: {}, spacing: {}, radius: {}, fontSize: {} },
    }));

    let state = JSON.parse(engine.get_state_json());
    expect(state.schemaVersion).toBe('1.1');
    expect(state.pages).toHaveLength(1);

    // Create page 2
    state = JSON.parse(engine.dispatch_command(JSON.stringify({
      type: 'CreatePage', page_id: 'page-2', name: 'Components',
    })));
    expect(state.activePageId).toBe('page-2');

    // Create component master from page 1 card & instantiate on page 2
    engine.dispatch_command(JSON.stringify({ type: 'CreateComponent', node_id: 'card' }));
    state = JSON.parse(engine.dispatch_command(JSON.stringify({
      type: 'InstantiateComponent',
      component_id: 'card',
      parent_id: state.rootId,
      instance_id: 'inst-a',
      x: 40,
      y: 40,
    })));
    expect(state.nodes['inst-a'].instanceOf).toBe('card');

    // Attach image asset & node
    engine.dispatch_command(JSON.stringify({
      type: 'SetAsset',
      asset_id: 'img-1',
      data_url: 'data:image/png;base64,iVBORw0KGgo=',
    }));
    engine.dispatch_command(JSON.stringify({
      type: 'CreateNode',
      parent_id: state.rootId,
      node: {
        id: 'photo-1',
        kind: 'Image',
        name: 'Photo',
        x: 280,
        y: 40,
        width: 160,
        height: 120,
        radius: 8,
        image: { assetId: 'img-1', fit: 'cover', alt: 'Sample' },
      },
    }));

    const svg = engine.export_svg();
    expect(svg).toContain('<image id="photo-1"');
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(engine.export_html_css()).toContain('object-fit: cover');
    expect(engine.export_tailwind()).toContain('object-cover');
    engine.free();
  });
});
