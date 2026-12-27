/**
 * Multi-project Builder store supporting up to 20 saved workspaces.
 * Uses IndexedDB (`meinter-projects-v1`) when available with seamless
 * `localStorage` fallback (`meinter.v2.projects.*`) and one-time legacy VFS migration.
 */

import { VFS_STORAGE_KEY, type VfsAssetEntry } from './vfs.js';

export const PROJECTS_DB_NAME = 'meinter-projects-v1';
export const PROJECTS_STORE_NAME = 'projects';
export const PROJECTS_INDEX_KEY = 'meinter.v2.projects.index';
export const PROJECTS_ITEM_PREFIX = 'meinter.v2.projects.item.';
export const PROJECTS_MIGRATED_KEY = 'meinter.v2.projects.migrated';
export const LEGACY_SLOT_ID = 'legacy-slot-1';
export const MAX_PROJECTS = 20;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface ProjectSnapshot {
  id: string;
  name: string;
  entryFile: string;
  files: Record<string, string>;
  assets?: Record<string, VfsAssetEntry>;
  templateId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  entryFile: string;
  fileCount: number;
  assetCount: number;
  templateId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectStoreOptions {
  storage?: StorageLike | null;
  preferIndexedDb?: boolean;
  dbName?: string;
}

interface LegacyVfsPayload {
  name?: unknown;
  entryFile?: unknown;
  files?: unknown;
  projectId?: unknown;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function canUseIndexedDb(opts?: ProjectStoreOptions): boolean {
  if (opts?.preferIndexedDb === false) return false;
  if (opts?.storage && opts.preferIndexedDb !== true) return false;
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function sanitizeProjectId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('Invalid project ID');
  }
  return cleaned;
}

function generateProjectId(prefix = 'proj'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeProjectId(`${prefix}-${Date.now().toString(36)}-${rand}`);
}

function cloneFiles(files: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(files)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function cloneAssets(assets?: Record<string, VfsAssetEntry>): Record<string, VfsAssetEntry> {
  const out: Record<string, VfsAssetEntry> = {};
  if (!assets) return out;
  for (const [k, v] of Object.entries(assets)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (v && typeof v.dataUrl === 'string') {
      out[k] = {
        mime: typeof v.mime === 'string' && v.mime ? v.mime : 'application/octet-stream',
        dataUrl: v.dataUrl,
        size: Number.isFinite(v.size) && v.size >= 0 ? v.size : v.dataUrl.length,
      };
    }
  }
  return out;
}

function toSummary(snapshot: ProjectSnapshot): ProjectSummary {
  return {
    id: snapshot.id,
    name: snapshot.name,
    entryFile: snapshot.entryFile,
    fileCount: Object.keys(snapshot.files).length,
    assetCount: snapshot.assets ? Object.keys(snapshot.assets).length : 0,
    templateId: snapshot.templateId,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
  };
}

function sortSummaries(items: ProjectSummary[]): ProjectSummary[] {
  return [...items].sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
}

function normalizeSnapshot(raw: ProjectSnapshot): ProjectSnapshot {
  const now = Date.now();
  const id = sanitizeProjectId(raw.id || generateProjectId());
  const name = (raw.name || 'Untitled Project').trim().slice(0, 120) || 'Untitled Project';
  const entryFile = (raw.entryFile || 'index.html').replace(/\\/g, '/').replace(/^\.?\//, '');
  const files = cloneFiles(raw.files ?? {});
  const assets = cloneAssets(raw.assets);
  const createdAt = Number.isFinite(raw.createdAt) && raw.createdAt > 0 ? raw.createdAt : now;
  const updatedAt = Number.isFinite(raw.updatedAt) && raw.updatedAt > 0 ? raw.updatedAt : now;
  return {
    id,
    name,
    entryFile,
    files,
    assets: Object.keys(assets).length > 0 ? assets : undefined,
    templateId: typeof raw.templateId === 'string' ? raw.templateId : undefined,
    createdAt,
    updatedAt,
  };
}

// ---------------------------------------------------------------------------
// IndexedDB Driver
// ---------------------------------------------------------------------------

function openProjectsDb(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE_NAME)) {
        db.createObjectStore(PROJECTS_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function idbGetAll(dbName: string): Promise<ProjectSnapshot[]> {
  const db = await openProjectsDb(dbName);
  try {
    return await new Promise<ProjectSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readonly');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as ProjectSnapshot[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB getAll failed'));
    });
  } finally {
    db.close();
  }
}

async function idbGet(dbName: string, id: string): Promise<ProjectSnapshot | null> {
  const db = await openProjectsDb(dbName);
  try {
    return await new Promise<ProjectSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readonly');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as ProjectSnapshot | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB get failed'));
    });
  } finally {
    db.close();
  }
}

async function idbPut(dbName: string, snapshot: ProjectSnapshot): Promise<void> {
  const db = await openProjectsDb(dbName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      store.put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB put failed'));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(dbName: string, id: string): Promise<void> {
  const db = await openProjectsDb(dbName);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// localStorage Fallback Driver
// ---------------------------------------------------------------------------

function lsReadIndex(storage: StorageLike): ProjectSummary[] {
  try {
    const raw = storage.getItem(PROJECTS_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProjectSummary =>
        Boolean(item) && typeof item.id === 'string' && typeof item.name === 'string',
    );
  } catch {
    return [];
  }
}

function lsWriteIndex(storage: StorageLike, summaries: ProjectSummary[]): void {
  storage.setItem(PROJECTS_INDEX_KEY, JSON.stringify(sortSummaries(summaries)));
}

function lsItemKey(id: string): string {
  return `${PROJECTS_ITEM_PREFIX}${id}`;
}

function lsLoadProject(storage: StorageLike, id: string): ProjectSnapshot | null {
  try {
    const raw = storage.getItem(lsItemKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProjectSnapshot;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.files) return null;
    return normalizeSnapshot(parsed);
  } catch {
    return null;
  }
}

function lsSaveProject(storage: StorageLike, snapshot: ProjectSnapshot): ProjectSummary {
  const index = lsReadIndex(storage);
  const exists = index.some((p) => p.id === snapshot.id);
  if (!exists && index.length >= MAX_PROJECTS) {
    throw new Error(`Project limit reached (${MAX_PROJECTS} max). Delete an existing project first.`);
  }
  storage.setItem(lsItemKey(snapshot.id), JSON.stringify(snapshot));
  const summary = toSummary(snapshot);
  const next = [...index.filter((p) => p.id !== snapshot.id), summary];
  lsWriteIndex(storage, next);
  return summary;
}

function lsDeleteProject(storage: StorageLike, id: string): boolean {
  const index = lsReadIndex(storage);
  const next = index.filter((p) => p.id !== id);
  const existed = next.length !== index.length || storage.getItem(lsItemKey(id)) !== null;
  if (storage.removeItem) {
    storage.removeItem(lsItemKey(id));
  }
  lsWriteIndex(storage, next);
  return existed;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function listProjects(opts?: ProjectStoreOptions): Promise<ProjectSummary[]> {
  const dbName = opts?.dbName ?? PROJECTS_DB_NAME;
  if (canUseIndexedDb(opts)) {
    try {
      const all = await idbGetAll(dbName);
      return sortSummaries(all.map((p) => toSummary(normalizeSnapshot(p))));
    } catch {
      /* fall through to localStorage */
    }
  }
  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (!storage) return [];
  return sortSummaries(lsReadIndex(storage));
}

export async function loadProject(id: string, opts?: ProjectStoreOptions): Promise<ProjectSnapshot | null> {
  let safeId: string;
  try {
    safeId = sanitizeProjectId(id);
  } catch {
    return null;
  }
  const dbName = opts?.dbName ?? PROJECTS_DB_NAME;
  if (canUseIndexedDb(opts)) {
    try {
      const found = await idbGet(dbName, safeId);
      if (found) return normalizeSnapshot(found);
    } catch {
      /* fall through to localStorage */
    }
  }
  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (!storage) return null;
  return lsLoadProject(storage, safeId);
}

export async function saveProject(
  input: Omit<ProjectSnapshot, 'createdAt' | 'updatedAt' | 'id'> & {
    id?: string;
    createdAt?: number;
    updatedAt?: number;
  },
  opts?: ProjectStoreOptions,
): Promise<ProjectSummary> {
  const now = Date.now();
  const id = input.id ? sanitizeProjectId(input.id) : generateProjectId();
  const existing = await loadProject(id, opts);
  const snapshot = normalizeSnapshot({
    id,
    name: input.name,
    entryFile: input.entryFile,
    files: input.files,
    assets: input.assets,
    templateId: input.templateId ?? existing?.templateId,
    createdAt: input.createdAt ?? existing?.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  });

  const dbName = opts?.dbName ?? PROJECTS_DB_NAME;
  if (canUseIndexedDb(opts)) {
    try {
      const all = await idbGetAll(dbName);
      const existsInIdb = all.some((p) => p.id === snapshot.id);
      if (!existsInIdb && all.length >= MAX_PROJECTS) {
        throw new Error(`Project limit reached (${MAX_PROJECTS} max). Delete an existing project first.`);
      }
      await idbPut(dbName, snapshot);
      return toSummary(snapshot);
    } catch (err) {
      if (err instanceof Error && /limit reached/i.test(err.message)) throw err;
      /* fall through to localStorage */
    }
  }

  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (!storage) {
    throw new Error('No persistent storage available for saving project');
  }
  return lsSaveProject(storage, snapshot);
}

export async function duplicateProject(
  id: string,
  newName?: string,
  opts?: ProjectStoreOptions,
): Promise<ProjectSnapshot> {
  const original = await loadProject(id, opts);
  if (!original) throw new Error(`Project not found: ${id}`);

  const current = await listProjects(opts);
  if (current.length >= MAX_PROJECTS) {
    throw new Error(`Project limit reached (${MAX_PROJECTS} max). Delete an existing project first.`);
  }

  const now = Date.now();
  const copy = normalizeSnapshot({
    id: generateProjectId('proj'),
    name: newName?.trim() || `${original.name} Copy`,
    entryFile: original.entryFile,
    files: cloneFiles(original.files),
    assets: cloneAssets(original.assets),
    templateId: original.templateId,
    createdAt: now,
    updatedAt: now,
  });
  await saveProject(copy, opts);
  return copy;
}

export async function deleteProject(id: string, opts?: ProjectStoreOptions): Promise<boolean> {
  let safeId: string;
  try {
    safeId = sanitizeProjectId(id);
  } catch {
    return false;
  }
  let deleted = false;
  const dbName = opts?.dbName ?? PROJECTS_DB_NAME;
  if (canUseIndexedDb(opts)) {
    try {
      const existing = await idbGet(dbName, safeId);
      if (existing) {
        await idbDelete(dbName, safeId);
        deleted = true;
      }
    } catch {
      /* fall through */
    }
  }
  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (storage) {
    if (lsDeleteProject(storage, safeId)) deleted = true;
  }
  return deleted;
}

export async function renameProject(
  id: string,
  nextName: string,
  opts?: ProjectStoreOptions,
): Promise<ProjectSummary | null> {
  const cleaned = nextName.trim().slice(0, 120);
  if (!cleaned) throw new Error('Project name cannot be empty');
  const existing = await loadProject(id, opts);
  if (!existing) return null;
  return saveProject({ ...existing, name: cleaned, updatedAt: Date.now() }, opts);
}

/**
 * Seamlessly migrates legacy single-slot `localStorage['meinter.v2.vfs']` into slot 1.
 * Runs idempotently — once migrated, subsequent calls return `null` without resurrecting deleted projects.
 */
export async function migrateLegacyVfs(opts?: ProjectStoreOptions): Promise<ProjectSnapshot | null> {
  const storage = opts?.storage !== undefined ? opts.storage : defaultStorage();
  if (!storage) return null;

  try {
    if (storage.getItem(PROJECTS_MIGRATED_KEY) === '1') return null;
    const raw = storage.getItem(VFS_STORAGE_KEY);
    if (!raw) {
      storage.setItem(PROJECTS_MIGRATED_KEY, '1');
      return null;
    }
    const parsed = JSON.parse(raw) as LegacyVfsPayload;
    if (
      !parsed ||
      typeof parsed.entryFile !== 'string' ||
      !parsed.files ||
      typeof parsed.files !== 'object'
    ) {
      storage.setItem(PROJECTS_MIGRATED_KEY, '1');
      return null;
    }
    const files = cloneFiles(parsed.files as Record<string, string>);
    if (Object.keys(files).length === 0) {
      storage.setItem(PROJECTS_MIGRATED_KEY, '1');
      return null;
    }

    const existing = await loadProject(LEGACY_SLOT_ID, opts);
    if (existing) {
      storage.setItem(PROJECTS_MIGRATED_KEY, '1');
      return null;
    }

    const now = Date.now();
    const migrated = normalizeSnapshot({
      id: LEGACY_SLOT_ID,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Migrated Workspace',
      entryFile: parsed.entryFile,
      files,
      createdAt: now,
      updatedAt: now,
    });
    await saveProject(migrated, opts);
    storage.setItem(PROJECTS_MIGRATED_KEY, '1');
    return migrated;
  } catch {
    return null;
  }
}
