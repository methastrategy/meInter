import { describe, expect, it } from 'vitest';
import { getStarterTemplate, STARTER_TEMPLATES } from '../src/code-engine/templates.js';
import {
  loadRecentWorkspaces,
  RECENT_STORAGE_KEY,
  recordRecentWorkspace,
  removeRecentWorkspace,
} from '../src/ui/home-view.js';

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

describe('home-view & builder starters', () => {
  it('exposes HTML+Tailwind and React+Tailwind starter templates without data-meinter-id', () => {
    expect(STARTER_TEMPLATES.map((t) => t.id)).toEqual(['html-hero', 'react-card']);
    for (const tpl of STARTER_TEMPLATES) {
      const loaded = getStarterTemplate(tpl.id);
      expect(loaded.files[loaded.entryFile]).toBeTruthy();
      expect(loaded.files[loaded.entryFile]).not.toContain('data-meinter-id');
    }
  });

  it('records and deduplicates recent workspaces', () => {
    const storage = memoryStorage();
    recordRecentWorkspace({ id: 'vfs:html-hero', name: 'Hero', mode: 'builder', entryFile: 'index.html', updatedAt: 100 }, storage);
    recordRecentWorkspace({ id: 'repo:app', name: 'MyApp', mode: 'code-first', entryFile: 'src/App.tsx', updatedAt: 200 }, storage);
    recordRecentWorkspace({ id: 'vfs:html-hero', name: 'Hero v2', mode: 'builder', entryFile: 'index.html', updatedAt: 300 }, storage);

    const list = loadRecentWorkspaces(storage);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe('Hero v2');
    expect(list[1].name).toBe('MyApp');
    expect(storage.dump(RECENT_STORAGE_KEY)).toBeTruthy();
  });

  it('removes recent workspaces by id or fallback name/entryFile match', () => {
    const storage = memoryStorage();
    recordRecentWorkspace({ id: 'vfs:html-hero', name: 'Darkroom Landing', mode: 'builder', entryFile: 'index.html', updatedAt: 100 }, storage);
    recordRecentWorkspace({ id: 'repo:app', name: 'MyApp', mode: 'code-first', entryFile: 'src/App.tsx', updatedAt: 200 }, storage);

    const afterFallback = removeRecentWorkspace('proj-123', storage, { name: 'Darkroom Landing', entryFile: 'index.html' });
    expect(afterFallback.map((x) => x.id)).toEqual(['repo:app']);

    const afterId = removeRecentWorkspace('repo:app', storage);
    expect(afterId).toEqual([]);
  });
});
