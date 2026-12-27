/**
 * Unified WorkspaceClient abstraction bridging:
 * - VfsWorkspaceClient (in-memory Builder Mode, zero backend, static web safe)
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
  readonly backend: 'vfs' | 'daemon';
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
}
