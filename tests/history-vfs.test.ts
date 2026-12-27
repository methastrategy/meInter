import { describe, expect, it } from 'vitest';
import { CommandHistory } from '../src/code-engine/history.js';
import { VirtualWorkspace } from '../src/code-engine/vfs.js';

describe('CommandHistory & VirtualWorkspace', () => {
  it('supports execute, undo, redo, and rapid coalescing', () => {
    const h = new CommandHistory(10);
    h.push({ label: 'p-2', file: 'index.html', before: 'v0', after: 'v1', coalesceKey: 'pad' });
    h.push({ label: 'p-4', file: 'index.html', before: 'v1', after: 'v2', coalesceKey: 'pad' });
    expect(h.undoCount).toBe(1);
    expect(h.latest?.before).toBe('v0');
    expect(h.latest?.after).toBe('v2');

    const undone = h.undo();
    expect(undone?.before).toBe('v0');
    expect(h.canRedo).toBe(true);

    const redone = h.redo();
    expect(redone?.after).toBe('v2');
  });

  it('loads HTML and React builder templates cleanly without data-meinter-id on disk', () => {
    const vfs = new VirtualWorkspace();
    vfs.loadTemplate('html-hero');
    expect(vfs.entryFile).toBe('index.html');
    expect(vfs.readFile('index.html')).not.toContain('data-meinter-id');

    vfs.loadTemplate('react-card');
    expect(vfs.entryFile).toBe('src/App.tsx');
    expect(vfs.readFile('src/App.tsx')).not.toContain('data-meinter-id');
    expect(vfs.listFiles().some((f) => f.path === 'package.json')).toBe(true);
  });

  it('creates, renames, switches, and deletes multi-page HTML files safely', () => {
    const vfs = new VirtualWorkspace();
    vfs.loadTemplate('html-hero');

    const added = vfs.createPage('pricing');
    expect(added).toBe('pricing.html');
    expect(vfs.hasFile('pricing.html')).toBe(true);
    expect(vfs.readFile('pricing.html')).not.toContain('data-meinter-id');

    vfs.setEntryFile('pricing.html');
    expect(vfs.entryFile).toBe('pricing.html');

    const renamed = vfs.renameFile('pricing.html', 'plans');
    expect(renamed).toBe('plans.html');
    expect(vfs.entryFile).toBe('plans.html');

    vfs.deleteFile('plans.html');
    expect(vfs.hasFile('plans.html')).toBe(false);
    expect(vfs.entryFile).toBe('index.html');
    expect(() => vfs.deleteFile('index.html')).toThrow(/last remaining/i);
  });
});
