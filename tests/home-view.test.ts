import { describe, expect, it } from 'vitest';
import {
  ARTBOARD_PRESETS,
  buildTemplateDocument,
  buildTemplateJson,
  STARTER_TEMPLATES,
} from '../src/canvas/templates.js';
import { loadRecentDocuments, RECENT_STORAGE_KEY, recordRecentDocument } from '../src/ui/home-view.js';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: (key: string) => map.get(key),
  };
}

describe('home-view & starter templates', () => {
  it('builds valid schema v1.1 documents for every starter template', () => {
    const ids = ['blank', ...STARTER_TEMPLATES.map((t) => t.id)] as const;
    for (const id of ids) {
      const doc = buildTemplateDocument(id);
      expect(doc.schemaVersion).toBe('1.1');
      expect(doc.pages?.length).toBe(1);
      expect(doc.activePageId).toBe(doc.pages?.[0].id);
      expect(doc.nodes[doc.rootId]?.kind).toBe('Frame');
      // Ensure every referenced child exists in nodes
      for (const node of Object.values(doc.nodes)) {
        for (const childId of node.children) {
          expect(doc.nodes[childId]).toBeDefined();
        }
      }
      // Round-trip JSON cleanly
      const parsed = JSON.parse(buildTemplateJson(id));
      expect(parsed.schemaVersion).toBe('1.1');
    }
  });

  it('defines card starter as a Component Master', () => {
    const card = buildTemplateDocument('card');
    expect(card.nodes['card-root']?.componentId).toBe('card-root');
  });

  it('exposes all 4 artboard presets with positive dimensions', () => {
    expect(Object.keys(ARTBOARD_PRESETS)).toEqual(['mobile', 'tablet', 'desktop', 'card']);
    for (const preset of Object.values(ARTBOARD_PRESETS)) {
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
    }
  });

  it('records and deduplicates recent documents in storage', () => {
    const storage = memoryStorage();
    recordRecentDocument({ name: 'a.meinter', nodeCount: 4, snapshotJson: '{}', updatedAt: 100 }, storage);
    recordRecentDocument({ name: 'b.meinter', nodeCount: 9, snapshotJson: '{}', updatedAt: 200 }, storage);
    recordRecentDocument({ name: 'a.meinter', nodeCount: 6, snapshotJson: '{"v":2}', updatedAt: 300 }, storage);

    const list = loadRecentDocuments(storage);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe('a.meinter');
    expect(list[0].nodeCount).toBe(6);
    expect(list[1].name).toBe('b.meinter');
    expect(storage.dump(RECENT_STORAGE_KEY)).toBeTruthy();
  });

  it('omits oversized snapshots to avoid localStorage quota blowups', () => {
    const storage = memoryStorage();
    const huge = 'x'.repeat(300_000);
    recordRecentDocument({ name: 'huge.meinter', nodeCount: 2, snapshotJson: huge }, storage);
    const list = loadRecentDocuments(storage);
    expect(list[0].name).toBe('huge.meinter');
    expect(list[0].snapshotJson).toBeUndefined();
  });
});
