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

export interface VfsAssetEntry {
  mime: string;
  dataUrl: string;
  size: number;
}

export interface VfsAssetRecord extends VfsAssetEntry {
  path: string;
}

interface StoredVfs {
  projectId?: string;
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
  #projectId = 'default';
  #name = 'Untitled';
  #entryFile = 'index.html';
  #files = new Map<string, string>();
  #assets = new Map<string, VfsAssetEntry>();
  #dirty = false;

  get projectId(): string {
    return this.#projectId;
  }

  get assets(): Map<string, VfsAssetEntry> {
    return this.#assets;
  }

  get name(): string {
    return this.#name;
  }

  get entryFile(): string {
    return this.#entryFile;
  }

  get dirty(): boolean {
    return this.#dirty;
  }

  setProjectId(id: string): void {
    const cleaned = id.trim();
    if (!cleaned) throw new Error('Project ID cannot be empty');
    this.#projectId = cleaned;
  }

  loadTemplate(templateId: BuilderTemplateId): void {
    const tpl = getStarterTemplate(templateId);
    this.#projectId = `tpl-${templateId}-${Date.now().toString(36)}`;
    this.#name = tpl.title;
    this.#entryFile = tpl.entryFile;
    this.#files.clear();
    this.#assets.clear();
    for (const [path, content] of Object.entries(tpl.files)) {
      this.#files.set(normalizeVfsPath(path), content);
    }
    this.#dirty = false;
    this.persist();
  }

  loadFromMap(
    name: string,
    entryFile: string,
    files: Record<string, string>,
    opts?: {
      projectId?: string;
      assets?: Record<string, VfsAssetEntry> | Map<string, VfsAssetEntry>;
      persist?: boolean;
    },
  ): void {
    if (opts?.projectId) this.#projectId = opts.projectId;
    this.#name = name;
    this.#entryFile = normalizeVfsPath(entryFile);
    this.#files.clear();
    for (const [path, content] of Object.entries(files)) {
      this.#files.set(normalizeVfsPath(path), content);
    }
    this.#assets.clear();
    if (opts?.assets) {
      const entries = opts.assets instanceof Map
        ? opts.assets.entries()
        : Object.entries(opts.assets);
      for (const [path, entry] of entries) {
        if (entry && typeof entry.dataUrl === 'string') {
          this.#assets.set(normalizeAssetPath(path), {
            mime: entry.mime || 'application/octet-stream',
            dataUrl: entry.dataUrl,
            size: Number.isFinite(entry.size) ? entry.size : entry.dataUrl.length,
          });
        }
      }
    }
    this.#dirty = false;
    if (opts?.persist !== false) this.persist();
  }

  restore(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
    if (!storage) return false;
    try {
      const raw = storage.getItem(VFS_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as StoredVfs;
      if (!parsed || typeof parsed.entryFile !== 'string' || !parsed.files) return false;
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        this.#projectId = parsed.projectId.trim();
      }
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
      const payload: StoredVfs = {
        projectId: this.#projectId,
        name: this.#name,
        entryFile: this.#entryFile,
        files,
      };
      storage.setItem(VFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota failures */
    }
  }

  addAsset(path: string, asset: VfsAssetEntry): string {
    const key = normalizeAssetPath(path);
    if (!asset || typeof asset.dataUrl !== 'string' || !asset.dataUrl.startsWith('data:')) {
      throw new Error('Asset must provide a valid data: URL');
    }
    this.#assets.set(key, {
      mime: asset.mime || 'application/octet-stream',
      dataUrl: asset.dataUrl,
      size: Number.isFinite(asset.size) && asset.size >= 0 ? asset.size : asset.dataUrl.length,
    });
    this.#dirty = true;
    return key;
  }

  removeAsset(path: string): boolean {
    const key = normalizeAssetPath(path);
    const deleted = this.#assets.delete(key);
    if (deleted) this.#dirty = true;
    return deleted;
  }

  getAsset(path: string): VfsAssetEntry | undefined {
    try {
      return this.#assets.get(normalizeAssetPath(path));
    } catch {
      return undefined;
    }
  }

  listAssets(): VfsAssetRecord[] {
    return [...this.#assets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([path, entry]) => ({ path, ...entry }));
  }

  getAssetsRecord(): Record<string, VfsAssetEntry> {
    const out: Record<string, VfsAssetEntry> = {};
    for (const [k, v] of this.#assets) out[k] = { ...v };
    return out;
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

  setEntryFile(path: string): void {
    const key = normalizeVfsPath(path);
    if (!this.#files.has(key)) throw new Error(`File not found in VFS: ${key}`);
    this.#entryFile = key;
    this.persist();
  }

  getAllFiles(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of this.#files) out[k] = v;
    return out;
  }

  createPage(rawName: string, content?: string): string {
    const cleaned = normalizeVfsPath(rawName.trim())
      .replace(/[^a-zA-Z0-9._\-/]/g, '-')
      .replace(/\/+/g, '/');
    if (!cleaned || cleaned.includes('..')) {
      throw new Error('Invalid page filename');
    }
    const path = /\.html?$/i.test(cleaned) ? cleaned : `${cleaned}.html`;
    if (this.#files.has(path)) {
      throw new Error(`Page already exists: ${path}`);
    }
    const title = path.split('/').pop()?.replace(/\.html?$/i, '') || 'Page';
    this.#files.set(path, content ?? buildBlankPageHtml(title));
    this.#dirty = true;
    this.persist();
    return path;
  }

  renameFile(oldPath: string, rawNewName: string): string {
    const from = normalizeVfsPath(oldPath);
    if (!this.#files.has(from)) throw new Error(`File not found in VFS: ${from}`);
    const cleaned = normalizeVfsPath(rawNewName.trim())
      .replace(/[^a-zA-Z0-9._\-/]/g, '-')
      .replace(/\/+/g, '/');
    if (!cleaned || cleaned.includes('..')) throw new Error('Invalid filename');
    const to = /\.html?$/i.test(from) && !/\.html?$/i.test(cleaned) ? `${cleaned}.html` : cleaned;
    if (to === from) return from;
    if (this.#files.has(to)) throw new Error(`File already exists: ${to}`);
    const content = this.#files.get(from)!;
    this.#files.delete(from);
    this.#files.set(to, content);
    if (this.#entryFile === from) this.#entryFile = to;
    this.#dirty = true;
    this.persist();
    return to;
  }

  deleteFile(path: string): void {
    const key = normalizeVfsPath(path);
    if (!this.#files.has(key)) throw new Error(`File not found in VFS: ${key}`);
    if (this.#files.size <= 1) throw new Error('Cannot delete the last remaining file');
    this.#files.delete(key);
    if (this.#entryFile === key) {
      const next = [...this.#files.keys()].sort((a, b) => a.localeCompare(b))[0];
      this.#entryFile = next;
    }
    this.#dirty = true;
    this.persist();
  }

  markSaved(): void {
    this.#dirty = false;
  }
}

export function buildBlankPageHtml(title: string): string {
  const safeTitle = title.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 p-8">
  <main class="max-w-3xl mx-auto flex flex-col gap-6">
    <section class="flex flex-col gap-4 p-8 rounded-2xl bg-zinc-900 border border-zinc-800">
      <span class="w-fit px-3 py-1 rounded-full bg-zinc-800 text-lime-400 text-xs font-medium">New Page</span>
      <h1 class="text-4xl font-bold text-white m-0">${safeTitle}</h1>
      <p class="text-base text-zinc-400 m-0">Start editing this page visually or switch to another page from the Files tab.</p>
    </section>
  </main>
</body>
</html>
`;
}

export function normalizeVfsPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.?\//, '');
}

export function normalizeAssetPath(p: string): string {
  const norm = normalizeVfsPath(p.trim());
  if (!norm || norm.includes('\0') || /^[a-zA-Z]:/.test(norm) || norm.startsWith('/')) {
    throw new Error(`Invalid asset path: ${p}`);
  }
  const parts = norm.split('/').filter((s) => s && s !== '.');
  if (parts.length === 0 || parts.some((s) => s === '..')) {
    throw new Error(`Asset path traversal blocked: ${p}`);
  }
  return parts.join('/');
}
