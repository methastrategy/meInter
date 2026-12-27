import { describe, expect, it } from 'vitest';
import {
  deleteProject,
  duplicateProject,
  LEGACY_SLOT_ID,
  listProjects,
  loadProject,
  MAX_PROJECTS,
  migrateLegacyVfs,
  PROJECTS_MIGRATED_KEY,
  renameProject,
  saveProject,
  type StorageLike,
} from '../src/code-engine/project-store.js';
import { VFS_STORAGE_KEY, VirtualWorkspace } from '../src/code-engine/vfs.js';

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('project-store & VirtualWorkspace assets', () => {
  it('supports full multi-project CRUD via localStorage fallback', async () => {
    const storage = createMemoryStorage();
    const opts = { storage, preferIndexedDb: false };

    const s1 = await saveProject(
      {
        id: 'alpha',
        name: 'Alpha Site',
        entryFile: 'index.html',
        files: { 'index.html': '<h1>Alpha</h1>' },
        assets: {
          'assets/logo.svg': {
            mime: 'image/svg+xml',
            dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
            size: 11,
          },
        },
        updatedAt: 100,
      },
      opts,
    );
    expect(s1.fileCount).toBe(1);
    expect(s1.assetCount).toBe(1);

    const loaded = await loadProject('alpha', opts);
    expect(loaded?.name).toBe('Alpha Site');
    expect(loaded?.assets?.['assets/logo.svg']?.mime).toBe('image/svg+xml');

    const dup = await duplicateProject('alpha', undefined, opts);
    expect(dup.id).not.toBe('alpha');
    expect(dup.name).toBe('Alpha Site Copy');
    expect(dup.assets?.['assets/logo.svg']).toBeTruthy();

    const renamed = await renameProject('alpha', 'Alpha v2', opts);
    expect(renamed?.name).toBe('Alpha v2');

    const list = await listProjects(opts);
    expect(list).toHaveLength(2);
    expect(list.map((p) => p.id)).toContain('alpha');
    expect(list.map((p) => p.id)).toContain(dup.id);

    expect(await deleteProject(dup.id, opts)).toBe(true);
    expect(await loadProject(dup.id, opts)).toBeNull();
    expect(await listProjects(opts)).toHaveLength(1);
  });

  it('enforces the 20-project cap cleanly', async () => {
    const storage = createMemoryStorage();
    const opts = { storage, preferIndexedDb: false };

    for (let i = 1; i <= MAX_PROJECTS; i++) {
      await saveProject(
        {
          id: `p-${i}`,
          name: `Project ${i}`,
          entryFile: 'index.html',
          files: { 'index.html': `<p>${i}</p>` },
        },
        opts,
      );
    }

    expect(await listProjects(opts)).toHaveLength(MAX_PROJECTS);
    await expect(
      saveProject(
        {
          id: 'p-overflow',
          name: 'Too Many',
          entryFile: 'index.html',
          files: { 'index.html': '<p>21</p>' },
        },
        opts,
      ),
    ).rejects.toThrow(/20 max/i);

    await expect(duplicateProject('p-1', undefined, opts)).rejects.toThrow(/20 max/i);

    // Updating an existing slot still succeeds at capacity
    const updated = await saveProject(
      {
        id: 'p-1',
        name: 'Project 1 Updated',
        entryFile: 'index.html',
        files: { 'index.html': '<p>1b</p>' },
      },
      opts,
    );
    expect(updated.name).toBe('Project 1 Updated');
  });

  it('migrates legacy meinter.v2.vfs into slot 1 once without resurrecting deleted projects', async () => {
    const storage = createMemoryStorage();
    const opts = { storage, preferIndexedDb: false };
    storage.setItem(
      VFS_STORAGE_KEY,
      JSON.stringify({
        name: 'Legacy Hero',
        entryFile: 'index.html',
        files: { 'index.html': '<h1>Legacy</h1>' },
      }),
    );

    const migrated = await migrateLegacyVfs(opts);
    expect(migrated?.id).toBe(LEGACY_SLOT_ID);
    expect(migrated?.name).toBe('Legacy Hero');
    expect(migrated?.files['index.html']).toBe('<h1>Legacy</h1>');
    expect(storage.getItem(PROJECTS_MIGRATED_KEY)).toBe('1');

    // Deleting migrated project must NOT resurrect it on subsequent migrate calls
    await deleteProject(LEGACY_SLOT_ID, opts);
    expect(await migrateLegacyVfs(opts)).toBeNull();
    expect(await loadProject(LEGACY_SLOT_ID, opts)).toBeNull();
  });

  it('tracks projectId and binary/dataUrl assets in VirtualWorkspace with traversal protection', () => {
    const vfs = new VirtualWorkspace();
    vfs.loadTemplate('html-hero');
    expect(vfs.projectId).toBeTruthy();

    vfs.setProjectId('my-project-42');
    expect(vfs.projectId).toBe('my-project-42');

    const added = vfs.addAsset('./assets/hero.png', {
      mime: 'image/png',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      size: 16,
    });
    expect(added).toBe('assets/hero.png');
    expect(vfs.assets.size).toBe(1);
    expect(vfs.listAssets()[0].path).toBe('assets/hero.png');
    expect(vfs.getAsset('assets/hero.png')?.mime).toBe('image/png');

    expect(() =>
      vfs.addAsset('../secret.png', {
        mime: 'image/png',
        dataUrl: 'data:image/png;base64,AAAA',
        size: 4,
      }),
    ).toThrow(/traversal/i);

    expect(() =>
      vfs.addAsset('assets/bad.png', {
        mime: 'image/png',
        dataUrl: 'javascript:alert(1)',
        size: 10,
      }),
    ).toThrow(/data:/i);

    expect(vfs.removeAsset('assets/hero.png')).toBe(true);
    expect(vfs.listAssets()).toHaveLength(0);
  });
});
