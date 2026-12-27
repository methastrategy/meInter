/**
 * Browser File System Access API (`window.showDirectoryPicker`) workspace adapter.
 * Zero CLI, zero daemon, zero token paste on Chromium browsers (Chrome / Edge / Arc).
 * Gracefully degrades on unsupported browsers (Firefox / Safari) via `isFsAccessSupported()`.
 */

import { buildHtmlSrcDoc } from '../code-engine/instrumentation.js';
import {
  encodeBytesToDataUrl,
  guessMimeType,
  inlineLocalHtmlAssets,
  type InlineHtmlResult,
} from '../code-engine/static-inliner.js';
import { loadTailwindBrowserRuntime } from '../code-engine/tailwind-runtime.js';
import {
  detectFileKind,
  type WorkspaceFileEntry,
  type WorkspaceMode,
  type WorkspaceSnapshot,
} from '../code-engine/types.js';

export const FS_ACCESS_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'target',
  '.next',
  '.turbo',
]);

export const FS_ACCESS_MAX_FILES = 250;

export interface FsAccessWorkspaceSnapshot extends Omit<WorkspaceSnapshot, 'backend'> {
  backend: 'fs-access';
}

export interface FsAccessPreviewResult {
  srcdoc: string;
  inlineReport?: InlineHtmlResult;
  warning?: string;
}

interface FsWritableLike {
  write(data: string | Uint8Array | BufferSource): Promise<void>;
  close(): Promise<void>;
}

interface FsFileHandleLike {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FsWritableLike>;
}

interface FsDirHandleLike {
  kind: 'directory';
  name: string;
  entries(): AsyncIterableIterator<[string, FsFileHandleLike | FsDirHandleLike]>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
}

type DirectoryPickerFn = (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirHandleLike>;

/**
 * Returns true when the current browser supports `window.showDirectoryPicker`.
 */
export function isFsAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const picker = (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  return typeof picker === 'function';
}

function splitSafeRelativePath(relPath: string): string[] {
  if (!relPath || relPath.includes('\0')) {
    throw new Error('Invalid relative path');
  }
  const normalized = relPath.replace(/\\/g, '/').trim();
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error('Absolute paths are not allowed');
  }
  const rawSegments = normalized.split('/');
  const segments: string[] = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      throw new Error('Path traversal outside workspace root blocked');
    }
    segments.push(seg);
  }
  if (segments.length === 0) {
    throw new Error('Invalid empty relative path');
  }
  return segments;
}

function inferEntryFile(files: WorkspaceFileEntry[]): string {
  const preferred = ['index.html', 'src/App.tsx', 'src/App.jsx', 'app/page.tsx'];
  for (const p of preferred) {
    if (files.some((f) => f.path === p)) return p;
  }
  return files[0]?.path ?? 'index.html';
}

function hasExternalJsxImports(source: string): boolean {
  return /^\s*import\s+[\s\S]*?\s+from\s+['"](?!react['"]|react-dom)/m.test(source)
    || /^\s*import\s+['"].+\.css['"]/m.test(source);
}

export class FsAccessWorkspaceClient {
  readonly backend = 'fs-access' as const;
  readonly mode: WorkspaceMode;
  readonly #rootHandle: FsDirHandleLike;
  #snapshot: FsAccessWorkspaceSnapshot;

  constructor(rootHandle: FsDirHandleLike, snapshot: FsAccessWorkspaceSnapshot) {
    this.#rootHandle = rootHandle;
    this.mode = snapshot.mode;
    this.#snapshot = snapshot;
  }

  static async pickAndOpen(mode: WorkspaceMode = 'code-first'): Promise<FsAccessWorkspaceClient | null> {
    if (!isFsAccessSupported()) {
      throw new Error(
        'This browser does not support File System Access API (showDirectoryPicker). Use Chrome/Edge/Arc, drag-drop import, or the desktop app.',
      );
    }
    const picker = (window as unknown as { showDirectoryPicker: DirectoryPickerFn }).showDirectoryPicker;
    let handle: FsDirHandleLike;
    try {
      handle = await picker({ mode: 'readwrite' });
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') {
        return null;
      }
      throw err;
    }
    return FsAccessWorkspaceClient.fromDirectoryHandle(handle, mode);
  }

  static async fromDirectoryHandle(
    handle: FsDirHandleLike,
    mode: WorkspaceMode = 'code-first',
  ): Promise<FsAccessWorkspaceClient> {
    const files = await FsAccessWorkspaceClient.#scanDir(handle);
    const entryFile = inferEntryFile(files);
    return new FsAccessWorkspaceClient(handle, {
      mode,
      backend: 'fs-access',
      name: handle.name || 'Local Folder',
      entryFile,
      files,
    });
  }

  static async #scanDir(root: FsDirHandleLike): Promise<WorkspaceFileEntry[]> {
    const out: WorkspaceFileEntry[] = [];

    const walk = async (dir: FsDirHandleLike, prefix: string): Promise<void> => {
      if (out.length >= FS_ACCESS_MAX_FILES) return;
      for await (const [name, entry] of dir.entries()) {
        if (out.length >= FS_ACCESS_MAX_FILES) break;
        if (!name || FS_ACCESS_SKIP_DIRS.has(name)) continue;
        const rel = prefix ? `${prefix}/${name}` : name;
        if (entry.kind === 'directory') {
          await walk(entry, rel);
        } else if (entry.kind === 'file') {
          let size = 0;
          try {
            const file = await entry.getFile();
            size = file.size;
          } catch {
            size = 0;
          }
          out.push({ path: rel, kind: detectFileKind(rel), size });
        }
      }
    };

    await walk(root, '');
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  async #resolveParentDir(segments: string[], create: boolean): Promise<{ dir: FsDirHandleLike; name: string }> {
    let dir = this.#rootHandle;
    for (let i = 0; i < segments.length - 1; i++) {
      dir = await dir.getDirectoryHandle(segments[i], { create });
    }
    return { dir, name: segments[segments.length - 1] };
  }

  async #getFileHandle(relPath: string, create = false): Promise<FsFileHandleLike> {
    const segments = splitSafeRelativePath(relPath);
    const { dir, name } = await this.#resolveParentDir(segments, create);
    return dir.getFileHandle(name, { create });
  }

  getSnapshot(): FsAccessWorkspaceSnapshot {
    return this.#snapshot;
  }

  async listFiles(): Promise<WorkspaceFileEntry[]> {
    const files = await FsAccessWorkspaceClient.#scanDir(this.#rootHandle);
    this.#snapshot = { ...this.#snapshot, files };
    return files;
  }

  async readFile(relPath: string): Promise<string> {
    const fh = await this.#getFileHandle(relPath, false);
    const file = await fh.getFile();
    return file.text();
  }

  async readBinaryAsDataUrl(relPath: string): Promise<{ dataUrl: string; size: number } | null> {
    try {
      const fh = await this.#getFileHandle(relPath, false);
      const file = await fh.getFile();
      const buf = await file.arrayBuffer();
      const mime = file.type || guessMimeType(relPath);
      return {
        dataUrl: encodeBytesToDataUrl(new Uint8Array(buf), mime),
        size: file.size,
      };
    } catch {
      return null;
    }
  }

  async writeFile(relPath: string, content: string, expectedBefore?: string): Promise<void> {
    const fh = await this.#getFileHandle(relPath, false);
    if (expectedBefore !== undefined) {
      const current = await (await fh.getFile()).text();
      if (current !== expectedBefore) {
        throw new Error('File changed on disk since last read; reload before patching');
      }
    }
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
  }

  async createFile(relPath: string, content: string): Promise<void> {
    const fh = await this.#getFileHandle(relPath, true);
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
    await this.listFiles();
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    const from = splitSafeRelativePath(oldPath).join('/');
    const to = splitSafeRelativePath(newPath).join('/');
    if (from === to) return;

    const srcHandle = await this.#getFileHandle(from, false);
    const srcFile = await srcHandle.getFile();
    const bytes = new Uint8Array(await srcFile.arrayBuffer());

    const dstHandle = await this.#getFileHandle(to, true);
    const writable = await dstHandle.createWritable();
    await writable.write(bytes);
    await writable.close();

    const oldSegments = from.split('/');
    const { dir, name } = await this.#resolveParentDir(oldSegments, false);
    await dir.removeEntry(name, { recursive: false });

    const nextEntry = this.#snapshot.entryFile === from ? to : this.#snapshot.entryFile;
    this.#snapshot = { ...this.#snapshot, entryFile: nextEntry };
    await this.listFiles();
  }

  async deleteFile(relPath: string): Promise<void> {
    const segments = splitSafeRelativePath(relPath);
    const { dir, name } = await this.#resolveParentDir(segments, false);
    await dir.removeEntry(name, { recursive: false });
    await this.listFiles();
  }

  async writeBinaryAsset(relPath: string, bytes: Uint8Array, _mime?: string): Promise<string> {
    const segments = splitSafeRelativePath(relPath);
    const fh = await this.#getFileHandle(segments.join('/'), true);
    const writable = await fh.createWritable();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await writable.write(copy);
    await writable.close();
    await this.listFiles();
    return segments.join('/');
  }

  getPreviewContent(_nonce: string): { srcdoc: string } {
    return {
      srcdoc:
        '<!doctype html><html><body style="background:#09090b;color:#a1a1aa;font-family:sans-serif;padding:24px;">Loading local folder preview…</body></html>',
    };
  }

  async getPreviewContentAsync(nonce: string, targetFile?: string): Promise<FsAccessPreviewResult> {
    const entry = targetFile || this.#snapshot.entryFile;
    const source = await this.readFile(entry);
    const kind = detectFileKind(entry);
    const twRuntime = await loadTailwindBrowserRuntime().catch(() => undefined);

    if (kind === 'tsx' || kind === 'jsx') {
      const { buildReactVfsSrcDoc } = await import('../code-engine/instrumentation-jsx.js');
      const warning = hasExternalJsxImports(source)
        ? 'React/Vite project with external imports detected — attach Daemon for full HMR.'
        : undefined;
      return { srcdoc: buildReactVfsSrcDoc(source, entry, nonce, twRuntime), warning };
    }

    const inlined = await inlineLocalHtmlAssets({
      html: source,
      entryFile: entry,
      readText: async (path) => {
        try {
          return await this.readFile(path);
        } catch {
          return null;
        }
      },
      readDataUrl: (path) => this.readBinaryAsDataUrl(path),
    });

    const warning = inlined.capped
      ? 'Some local assets exceeded the inline size cap (4 MB per asset / 16 MB total).'
      : undefined;

    return {
      srcdoc: buildHtmlSrcDoc(inlined.html, entry, nonce, twRuntime),
      inlineReport: inlined,
      warning,
    };
  }
}
