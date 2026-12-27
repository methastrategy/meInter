/**
 * Unified WorkspaceClient abstraction bridging:
 * - VfsWorkspaceClient (in-memory Builder Mode, zero backend, static web safe)
 * - TauriWorkspaceClient (native desktop dialog/fs — zero manual daemon required)
 * - DaemonWorkspaceClient (loopback Node 24 daemon for real local repos & reverse proxy)
 */

import { buildHtmlSrcDoc } from '../code-engine/instrumentation.js';
import { loadTailwindBrowserRuntime } from '../code-engine/tailwind-runtime.js';
import { VirtualWorkspace } from '../code-engine/vfs.js';
import {
  detectFileKind,
  type BuilderTemplateId,
  type WorkspaceFileEntry,
  type WorkspaceMode,
  type WorkspaceSnapshot,
} from '../code-engine/types.js';

export interface WorkspaceClient {
  readonly backend: 'vfs' | 'daemon' | 'tauri';
  readonly mode: WorkspaceMode;
  getSnapshot(): WorkspaceSnapshot;
  listFiles(): Promise<WorkspaceFileEntry[]>;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string, expectedBefore?: string): Promise<void>;
  getPreviewContent(nonce: string, targetFile?: string): { srcdoc?: string; src?: string };
  getPreviewContentAsync(nonce: string, targetFile?: string): Promise<{ srcdoc?: string; src?: string }>;
}

export class VfsWorkspaceClient implements WorkspaceClient {
  readonly backend = 'vfs' as const;
  readonly mode = 'builder' as const;
  readonly #vfs: VirtualWorkspace;

  constructor(vfs: VirtualWorkspace = new VirtualWorkspace()) {
    this.#vfs = vfs;
  }

  get vfs(): VirtualWorkspace {
    return this.#vfs;
  }

  getSnapshot(): WorkspaceSnapshot {
    return {
      mode: this.mode,
      backend: this.backend,
      name: this.#vfs.name,
      entryFile: this.#vfs.entryFile,
      files: this.#vfs.listFiles(),
    };
  }

  async listFiles(): Promise<WorkspaceFileEntry[]> {
    return this.#vfs.listFiles();
  }

  async readFile(path: string): Promise<string> {
    return this.#vfs.readFile(path);
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.#vfs.writeFile(path, content);
  }

  getPreviewContent(nonce: string, targetFile?: string): { srcdoc: string } {
    const entry = targetFile && this.#vfs.hasFile(targetFile) ? targetFile : this.#vfs.entryFile;
    const source = this.#vfs.readFile(entry);
    return { srcdoc: buildHtmlSrcDoc(source, entry, nonce) };
  }

  async getPreviewContentAsync(nonce: string, targetFile?: string): Promise<{ srcdoc: string }> {
    const entry = targetFile && this.#vfs.hasFile(targetFile) ? targetFile : this.#vfs.entryFile;
    const source = this.#vfs.readFile(entry);
    const kind = detectFileKind(entry);
    const twRuntime = await loadTailwindBrowserRuntime().catch(() => undefined);
    if (kind === 'tsx' || kind === 'jsx') {
      const { buildReactVfsSrcDoc } = await import('../code-engine/instrumentation-jsx.js');
      return { srcdoc: buildReactVfsSrcDoc(source, entry, nonce, twRuntime) };
    }
    return { srcdoc: buildHtmlSrcDoc(source, entry, nonce, twRuntime) };
  }
}

const TAURI_SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'target', '.next', '.turbo']);
const TAURI_MAX_FILES = 250;

export function joinSafeLocalPath(rootDir: string, relPath: string): string {
  if (!relPath || relPath.includes('\0')) {
    throw new Error('Invalid relative path');
  }
  const normalizedRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalizedRel.startsWith('/') || /^[a-zA-Z]:/.test(relPath)) {
    throw new Error('Absolute paths are not allowed');
  }
  const segments = normalizedRel.split('/');
  if (segments.some((s) => s === '..')) {
    throw new Error('Path traversal outside workspace root blocked');
  }
  const sep = rootDir.includes('\\') ? '\\' : '/';
  const cleanRoot = rootDir.replace(/[\\/]+$/, '');
  return `${cleanRoot}${sep}${segments.filter((s) => s && s !== '.').join(sep)}`;
}

function inferEntryFileFromList(files: WorkspaceFileEntry[]): string {
  const preferred = ['src/App.tsx', 'src/App.jsx', 'app/page.tsx', 'index.html'];
  for (const p of preferred) {
    if (files.some((f) => f.path === p)) return p;
  }
  return files[0]?.path ?? 'index.html';
}

function baseNameOf(dir: string): string {
  const parts = dir.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || dir;
}

/**
 * Native Tauri v2 desktop workspace client using `@tauri-apps/plugin-dialog` & `@tauri-apps/plugin-fs`.
 * Loaded lazily so web builds never pull desktop IPC code eagerly.
 */
export class TauriWorkspaceClient implements WorkspaceClient {
  readonly backend = 'tauri' as const;
  readonly mode: WorkspaceMode;
  readonly #rootDir: string;
  #snapshot: WorkspaceSnapshot;

  constructor(rootDir: string, snapshot: WorkspaceSnapshot) {
    this.#rootDir = rootDir;
    this.mode = snapshot.mode;
    this.#snapshot = snapshot;
  }

  static async pickAndOpen(mode: WorkspaceMode = 'code-first'): Promise<TauriWorkspaceClient | null> {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Open Local Project Folder',
    });
    if (!selected || Array.isArray(selected)) return null;
    return TauriWorkspaceClient.openFolder(selected, mode);
  }

  static async openFolder(rootDir: string, mode: WorkspaceMode = 'code-first'): Promise<TauriWorkspaceClient> {
    const files = await TauriWorkspaceClient.#scanDir(rootDir);
    const entryFile = inferEntryFileFromList(files);
    const name = baseNameOf(rootDir);
    return new TauriWorkspaceClient(rootDir, {
      mode,
      backend: 'tauri',
      name,
      entryFile,
      files,
      rootDir,
    });
  }

  static async #scanDir(rootDir: string): Promise<WorkspaceFileEntry[]> {
    const { readDir, stat } = await import('@tauri-apps/plugin-fs');
    const out: WorkspaceFileEntry[] = [];

    const walk = async (prefix: string): Promise<void> => {
      if (out.length >= TAURI_MAX_FILES) return;
      const dirPath = prefix ? joinSafeLocalPath(rootDir, prefix) : rootDir;
      const entries = await readDir(dirPath);
      for (const entry of entries) {
        if (out.length >= TAURI_MAX_FILES) break;
        if (!entry.name || TAURI_SKIP_DIRS.has(entry.name)) continue;
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory) {
          await walk(rel);
        } else if (entry.isFile) {
          let size = 0;
          try {
            const info = await stat(joinSafeLocalPath(rootDir, rel));
            size = info.size;
          } catch {
            size = 0;
          }
          out.push({ path: rel.replace(/\\/g, '/'), kind: detectFileKind(rel), size });
        }
      }
    };

    await walk('');
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  getSnapshot(): WorkspaceSnapshot {
    return this.#snapshot;
  }

  async listFiles(): Promise<WorkspaceFileEntry[]> {
    const files = await TauriWorkspaceClient.#scanDir(this.#rootDir);
    this.#snapshot = { ...this.#snapshot, files };
    return files;
  }

  async readFile(relPath: string): Promise<string> {
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    return readTextFile(joinSafeLocalPath(this.#rootDir, relPath));
  }

  async writeFile(relPath: string, content: string, expectedBefore?: string): Promise<void> {
    const { readTextFile, writeTextFile } = await import('@tauri-apps/plugin-fs');
    const abs = joinSafeLocalPath(this.#rootDir, relPath);
    if (expectedBefore !== undefined) {
      const current = await readTextFile(abs);
      if (current !== expectedBefore) {
        throw new Error('File changed on disk since last read; reload before patching');
      }
    }
    await writeTextFile(abs, content);
  }

  getPreviewContent(_nonce: string): { srcdoc: string } {
    return { srcdoc: '<!doctype html><html><body style="background:#09090b;color:#a1a1aa;font-family:sans-serif;padding:24px;">Loading preview…</body></html>' };
  }

  async getPreviewContentAsync(nonce: string, targetFile?: string): Promise<{ srcdoc: string }> {
    const entry = targetFile || this.#snapshot.entryFile;
    const source = await this.readFile(entry);
    const kind = detectFileKind(entry);
    const twRuntime = await loadTailwindBrowserRuntime().catch(() => undefined);
    if (kind === 'tsx' || kind === 'jsx') {
      const { buildReactVfsSrcDoc } = await import('../code-engine/instrumentation-jsx.js');
      return { srcdoc: buildReactVfsSrcDoc(source, entry, nonce, twRuntime) };
    }
    return { srcdoc: buildHtmlSrcDoc(source, entry, nonce, twRuntime) };
  }
}

export interface DaemonConfig {
  baseUrl: string;
  token: string;
}

export class DaemonWorkspaceClient implements WorkspaceClient {
  readonly backend = 'daemon' as const;
  readonly mode: WorkspaceMode;
  readonly #config: DaemonConfig;
  #snapshot: WorkspaceSnapshot;

  constructor(config: DaemonConfig, snapshot: WorkspaceSnapshot) {
    this.#config = {
      baseUrl: config.baseUrl.replace(/\/+$/, ''),
      token: config.token,
    };
    this.mode = snapshot.mode;
    this.#snapshot = snapshot;
  }

  static async health(baseUrl: string, token: string): Promise<{ ok: boolean; version?: string; error?: string }> {
    try {
      const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`, {
        headers: { 'X-MeInter-Token': token },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = (await res.json()) as { ok: boolean; version: string };
      return data;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Daemon unreachable' };
    }
  }

  static async openRepo(
    config: DaemonConfig,
    opts: { mode: WorkspaceMode; rootDir: string; targetUrl?: string },
  ): Promise<DaemonWorkspaceClient> {
    const res = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/api/workspace/open`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-MeInter-Token': config.token,
      },
      body: JSON.stringify(opts),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Failed to open workspace (HTTP ${res.status})`);
    }
    const snapshot = (await res.json()) as WorkspaceSnapshot;
    return new DaemonWorkspaceClient(config, snapshot);
  }

  static async scaffold(
    config: DaemonConfig,
    opts: { rootDir: string; templateId: BuilderTemplateId; files: Record<string, string>; entryFile: string; name: string },
  ): Promise<DaemonWorkspaceClient> {
    const res = await fetch(`${config.baseUrl.replace(/\/+$/, '')}/api/workspace/scaffold`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-MeInter-Token': config.token,
      },
      body: JSON.stringify(opts),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Failed to scaffold project (HTTP ${res.status})`);
    }
    const snapshot = (await res.json()) as WorkspaceSnapshot;
    return new DaemonWorkspaceClient(config, snapshot);
  }

  #headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-MeInter-Token': this.#config.token,
    };
  }

  getSnapshot(): WorkspaceSnapshot {
    return this.#snapshot;
  }

  async listFiles(): Promise<WorkspaceFileEntry[]> {
    const res = await fetch(`${this.#config.baseUrl}/api/files`, { headers: this.#headers() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { files: WorkspaceFileEntry[] };
    this.#snapshot = { ...this.#snapshot, files: data.files };
    return data.files;
  }

  async readFile(path: string): Promise<string> {
    const res = await fetch(`${this.#config.baseUrl}/api/file?path=${encodeURIComponent(path)}`, {
      headers: this.#headers(),
    });
    if (!res.ok) throw new Error(`Failed to read ${path} (HTTP ${res.status})`);
    const data = (await res.json()) as { content: string };
    return data.content;
  }

  async writeFile(path: string, content: string, expectedBefore?: string): Promise<void> {
    const res = await fetch(`${this.#config.baseUrl}/api/patch`, {
      method: 'POST',
      headers: this.#headers(),
      body: JSON.stringify({ file: path, after: content, expectedBefore }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `Write failed (HTTP ${res.status})`);
    }
  }

  getPreviewContent(nonce: string): { src: string } {
    const q = new URLSearchParams({ token: this.#config.token, nonce });
    return { src: `${this.#config.baseUrl}/proxy/?${q.toString()}` };
  }

  async getPreviewContentAsync(nonce: string): Promise<{ src: string }> {
    return this.getPreviewContent(nonce);
  }

  subscribeFileChanges(onChange: (ev: { path: string; kind: string; timestamp: number }) => void): () => void {
    const ctrl = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`${this.#config.baseUrl}/api/events`, {
          headers: { 'X-MeInter-Token': this.#config.token },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        while (!ctrl.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() ?? '';
          for (const frame of frames) {
            if (!frame.includes('event: file-change')) continue;
            const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              onChange(JSON.parse(dataLine.slice(6)) as { path: string; kind: string; timestamp: number });
            } catch {
              /* skip malformed frame */
            }
          }
        }
      } catch {
        /* aborted or daemon disconnected */
      }
    })();
    return () => ctrl.abort();
  }

  async pushSelection(selection: unknown): Promise<void> {
    await fetch(`${this.#config.baseUrl}/api/selection`, {
      method: 'POST',
      headers: this.#headers(),
      body: JSON.stringify(selection ?? {}),
    }).catch(() => undefined);
  }

  async pushAuditReport(report: unknown): Promise<void> {
    await fetch(`${this.#config.baseUrl}/api/audit-result`, {
      method: 'POST',
      headers: this.#headers(),
      body: JSON.stringify(report ?? {}),
    }).catch(() => undefined);
  }
}
