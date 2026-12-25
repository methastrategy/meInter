/**
 * meIDE-style Home Startup View for meInter Studio.
 * Template launcher, recent documents (localStorage), drag-and-drop import, and quick actions.
 */

import { STARTER_TEMPLATES, type StarterTemplateId } from '../canvas/templates.js';

export interface RecentDocumentEntry {
  id: string;
  name: string;
  updatedAt: number;
  nodeCount: number;
  snapshotJson?: string;
}

export const RECENT_STORAGE_KEY = 'meinter.recent.v1';
const MAX_RECENT_ITEMS = 8;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadRecentDocuments(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): RecentDocumentEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentDocumentEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.updatedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function recordRecentDocument(
  entry: Omit<RecentDocumentEntry, 'id' | 'updatedAt'> & { id?: string; updatedAt?: number },
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
): RecentDocumentEntry[] {
  const existing = loadRecentDocuments(storage);
  const id = entry.id ?? `doc:${entry.name.toLowerCase()}`;
  // Skip storing multi-megabyte base64 snapshots to respect localStorage quota cleanly.
  const snapshotJson =
    entry.snapshotJson && entry.snapshotJson.length <= 262_144 ? entry.snapshotJson : undefined;
  const next: RecentDocumentEntry[] = [
    {
      id,
      name: entry.name,
      nodeCount: entry.nodeCount,
      updatedAt: entry.updatedAt ?? Date.now(),
      snapshotJson,
    },
    ...existing.filter((item) => item.id !== id && item.name !== entry.name),
  ].slice(0, MAX_RECENT_ITEMS);

  if (storage) {
    try {
      storage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore storage quota failures */
    }
  }
  return next;
}

export interface HomeViewActions {
  onNewTemplate: (templateId: StarterTemplateId) => void;
  onOpenFile: () => void;
  onResumeActive: () => void;
  onOpenRecent: (entry: RecentDocumentEntry) => void;
  onDropFiles: (files: File[]) => void;
  hasActiveDocument: () => boolean;
  getActiveFileLabel: () => string;
}

function buildWireframeMarkup(wireClass: string): string {
  if (wireClass === 'is-tokens') {
    return `<div class="mi-template-wire is-tokens">
      <div class="mi-wire-swatch"></div>
      <div class="mi-wire-swatch is-chalk"></div>
      <div class="mi-wire-swatch is-lime"></div>
      <div class="mi-wire-swatch"></div>
      <div class="mi-wire-swatch"></div>
      <div class="mi-wire-swatch"></div>
    </div>`;
  }
  return `<div class="mi-template-wire ${wireClass}">
    <div class="mi-wire-bar is-accent" style="width: 48%"></div>
    <div class="mi-wire-bar" style="width: 82%"></div>
    <div class="mi-wire-block"></div>
  </div>`;
}

export class HomeView {
  readonly element = document.createElement('section');
  readonly #actions: HomeViewActions;

  constructor(actions: HomeViewActions) {
    this.#actions = actions;
    this.element.className = 'mi-home';
    this.element.setAttribute('aria-label', 'meInter Home');
    this.bindDrop();
    this.render();
  }

  render(): void {
    const recents = loadRecentDocuments();
    const hasActive = this.#actions.hasActiveDocument();
    const activeLabel = this.#actions.getActiveFileLabel();

    this.element.innerHTML = '';
    const container = document.createElement('div');
    container.className = 'mi-home-container';

    // Hero
    const hero = document.createElement('header');
    hero.className = 'mi-home-hero';
    hero.innerHTML = `
      <div class="mi-home-hero-copy">
        <span class="mi-home-eyebrow">meInter Studio · Rust / WASM Engine v1.1</span>
        <h1 class="mi-home-title">Design systems in neutral precision.</h1>
        <p class="mi-home-subtitle">100% local RAM prototyping with multi-page flows, components, Thai/Latin type, and SVG/HTML/Tailwind export.</p>
      </div>
    `;
    const actions = document.createElement('div');
    actions.className = 'mi-home-actions';

    if (hasActive) {
      const resumeBtn = document.createElement('button');
      resumeBtn.type = 'button';
      resumeBtn.className = 'mi-btn mi-btn-lime';
      resumeBtn.textContent = `Resume ${activeLabel}`;
      resumeBtn.addEventListener('click', () => this.#actions.onResumeActive());
      actions.append(resumeBtn);
    }

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'mi-btn mi-btn-chalk';
    newBtn.textContent = '+ New Blank Canvas';
    newBtn.addEventListener('click', () => this.#actions.onNewTemplate('blank'));

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mi-btn';
    openBtn.textContent = 'Open .meinter…';
    openBtn.addEventListener('click', () => this.#actions.onOpenFile());

    actions.append(newBtn, openBtn);
    hero.append(actions);
    container.append(hero);

    // Templates Section
    const tplSec = document.createElement('section');
    tplSec.innerHTML = `
      <div class="mi-home-section-head">
        <h2 class="mi-home-section-title">Start from a Template</h2>
        <span class="mi-home-section-meta">${STARTER_TEMPLATES.length} presets · Chalk & Lime tokens</span>
      </div>
    `;
    const tplGrid = document.createElement('div');
    tplGrid.className = 'mi-template-grid';

    for (const tpl of STARTER_TEMPLATES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mi-template-card';
      card.dataset.templateId = tpl.id;
      card.innerHTML = `
        <div class="mi-template-thumb">${buildWireframeMarkup(tpl.wireClass)}</div>
        <strong>${tpl.title}</strong>
        <span>${tpl.description}</span>
        <span class="mi-template-size">${tpl.dimensions}</span>
      `;
      card.addEventListener('click', () => this.#actions.onNewTemplate(tpl.id));
      tplGrid.append(card);
    }
    tplSec.append(tplGrid);
    container.append(tplSec);

    // Bottom Grid: Recent Documents + Quick Import
    const bottom = document.createElement('div');
    bottom.className = 'mi-home-bottom-grid';

    const recentCard = document.createElement('section');
    recentCard.className = 'mi-card';
    recentCard.innerHTML = `
      <div class="mi-home-section-head" style="margin-bottom: 0;">
        <h2 class="mi-home-section-title">Recent Documents</h2>
        <span class="mi-home-section-meta">${recents.length} stored locally</span>
      </div>
    `;
    if (recents.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mi-empty-box';
      empty.textContent = 'No recent files yet. Open a .meinter file or save a document to pin it here.';
      recentCard.append(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'mi-recent-list';
      for (const entry of recents) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'mi-recent-row';
        const stamp = new Date(entry.updatedAt).toLocaleString('en-GB', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        const meta = document.createElement('span');
        meta.className = 'mi-recent-meta';
        const nameEl = document.createElement('strong');
        nameEl.textContent = entry.name;
        const subEl = document.createElement('small');
        subEl.textContent = `${entry.nodeCount} layers · ${stamp}`;
        meta.append(nameEl, subEl);
        const badge = document.createElement('span');
        badge.className = 'mi-home-section-meta';
        badge.textContent = entry.snapshotJson ? 'Open' : 'Pick file';
        row.append(meta, badge);
        row.addEventListener('click', () => this.#actions.onOpenRecent(entry));
        list.append(row);
      }
      recentCard.append(list);
    }

    const importCard = document.createElement('section');
    importCard.className = 'mi-card';
    importCard.innerHTML = `
      <div class="mi-home-section-head" style="margin-bottom: 0;">
        <h2 class="mi-home-section-title">Local Import & Specs</h2>
        <span class="mi-home-section-meta">Zero-cloud RAM</span>
      </div>
      <div class="mi-drop-box">
        <strong>Drag &amp; drop a .meinter or .json file here</strong>
        <span>Supports backward-compatible schema v1.0 → v1.1 auto-upgrade, Multi-Page trees, Component Masters/Instances, and embedded Image layers.</span>
      </div>
      <div class="mi-shortcut-row"><span>Command Palette</span><kbd>Ctrl+K</kbd></div>
      <div class="mi-shortcut-row"><span>Zoom to Fit / Selection</span><kbd>Shift+1 / Shift+2</kbd></div>
      <div class="mi-shortcut-row"><span>Export SVG / PNG / HTML / Tailwind</span><kbd>Ctrl+Shift+E</kbd></div>
    `;

    bottom.append(recentCard, importCard);
    container.append(bottom);
    this.element.append(container);
  }

  private bindDrop(): void {
    this.element.addEventListener('dragover', (event) => {
      event.preventDefault();
      this.element.classList.add('is-drag-over');
    });
    this.element.addEventListener('dragleave', (event) => {
      if (event.target === this.element) {
        this.element.classList.remove('is-drag-over');
      }
    });
    this.element.addEventListener('drop', (event) => {
      event.preventDefault();
      this.element.classList.remove('is-drag-over');
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length > 0) this.#actions.onDropFiles(files);
    });
  }
}
