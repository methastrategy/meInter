/**
 * In-memory Virtual File System for zero-backend Builder Mode (works on static web hosts).
 */

import { getStarterTemplate } from './templates.js';
import {
  detectFileKind,
  type BuilderTemplateId,
  type WorkspaceFileEntry,
} from './types.js';

export const VFS_STORAGE_KEY = 'meinter.v2.vfs';

interface StoredVfs {
  name: string;
  entryFile: string;
  files: Record<string, string>;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export class VirtualWorkspace {
  #name = 'Untitled';
  #entryFile = 'index.html';
  #files = new Map<string, string>();
  #dirty = false;

  get name(): string {
    return this.#name;
  }

  get entryFile(): string {
    return this.#entryFile;
  }

  get dirty(): boolean {
    return this.#dirty;
  }

  loadTemplate(templateId: BuilderTemplateId): void {
    const tpl = getStarterTemplate(templateId);
    this.#name = tpl.title;
    this.#entryFile = tpl.entryFile;
    this.#files.clear();
    for (const [path, content] of Object.entries(tpl.files)) {
      this.#files.set(normalizeVfsPath(path), content);
    }
    this.#dirty = false;
    this.persist();
  }

  loadFromMap(name: string, entryFile: string, files: Record<string, string>): void {
    this.#name = name;
    this.#entryFile = normalizeVfsPath(entryFile);
    this.#files.clear();
    for (const [path, content] of Object.entries(files)) {
      this.#files.set(normalizeVfsPath(path), content);
    }
    this.#dirty = false;
    this.persist();
  }

  restore(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
    if (!storage) return false;
    try {
      const raw = storage.getItem(VFS_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as StoredVfs;
      if (!parsed || typeof parsed.entryFile !== 'string' || !parsed.files) return false;
      this.#name = parsed.name || 'Workspace';
      this.#entryFile = normalizeVfsPath(parsed.entryFile);
      this.#files.clear();
      for (const [p, c] of Object.entries(parsed.files)) {
        if (typeof c === 'string') this.#files.set(normalizeVfsPath(p), c);
      }
      return this.#files.size > 0;
    } catch {
      return false;
    }
  }

  persist(storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
    if (!storage) return;
    try {
      const files: Record<string, string> = {};
      for (const [p, c] of this.#files) files[p] = c;
      const payload: StoredVfs = { name: this.#name, entryFile: this.#entryFile, files };
      storage.setItem(VFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota failures */
    }
  }

  listFiles(): WorkspaceFileEntry[] {
    return [...this.#files.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([path, content]) => ({
        path,
        kind: detectFileKind(path),
        size: content.length,
      }));
  }

  readFile(path: string): string {
    const key = normalizeVfsPath(path);
    const val = this.#files.get(key);
    if (val === undefined) throw new Error(`File not found in VFS: ${key}`);
    return val;
  }

  hasFile(path: string): boolean {
    return this.#files.has(normalizeVfsPath(path));
  }

  writeFile(path: string, content: string): void {
    const key = normalizeVfsPath(path);
    this.#files.set(key, content);
    this.#dirty = true;
    this.persist();
  }

  markSaved(): void {
    this.#dirty = false;
  }
}

export function normalizeVfsPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.?\//, '');
}
