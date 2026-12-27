/**
 * meIDE-style Home Startup View for meInter v2 (Hybrid Visual Builder & Code-First Editor).
 */

import { STARTER_TEMPLATES } from '../code-engine/templates.js';
import type { BuilderTemplateId } from '../code-engine/types.js';

export interface RecentWorkspaceEntry {
  id: string;
  name: string;
  mode: 'builder' | 'code-first';
  entryFile: string;
  updatedAt: number;
}

export const RECENT_STORAGE_KEY = 'meinter.v2.recent';
const MAX_RECENT_ITEMS = 8;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadRecentWorkspaces(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): RecentWorkspaceEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentWorkspaceEntry =>
        Boolean(item) && typeof item.id === 'string' && typeof item.name === 'string',
    );
  } catch {
    return [];
  }
}

export function recordRecentWorkspace(
  entry: Omit<RecentWorkspaceEntry, 'updatedAt'> & { updatedAt?: number },
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
): RecentWorkspaceEntry[] {
  const existing = loadRecentWorkspaces(storage);
  const next: RecentWorkspaceEntry[] = [
    { ...entry, updatedAt: entry.updatedAt ?? Date.now() },
    ...existing.filter((item) => item.id !== entry.id),
  ].slice(0, MAX_RECENT_ITEMS);

  if (storage) {
    try {
      storage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota failures */
    }
  }
  return next;
}

export interface HomeViewActions {
  onNewTemplate: (templateId: BuilderTemplateId) => void;
  onAttachRepo: () => void;
  onResumeActive: () => void;
  hasActiveWorkspace: () => boolean;
  getActiveLabel: () => string;
}

export class HomeView {
  readonly element = document.createElement('section');
  readonly #actions: HomeViewActions;
  readonly #recentList = document.createElement('div');
  readonly #resumeBtn = document.createElement('button');

  constructor(actions: HomeViewActions) {
    this.#actions = actions;
    this.element.className = 'mi-home';
    this.element.setAttribute('aria-label', 'meInter Home');

    const inner = document.createElement('div');
    inner.className = 'mi-home-inner';

    const hero = document.createElement('header');
    hero.className = 'mi-home-hero';
    hero.innerHTML = `
      <div>
        <span class="mi-home-eyebrow">Code-First Studio · v2.0</span>
        <h1 class="mi-home-title">meInter</h1>
        <p class="mi-home-subtitle">Visual Builder &amp; Code-First UI Editor. One single source of truth — real HTML, TSX, and Tailwind code patched safely on disk or in-memory VFS.</p>
      </div>
    `;

    const heroActions = document.createElement('div');
    heroActions.className = 'mi-home-hero-actions';

    const attachBtn = document.createElement('button');
    attachBtn.type = 'button';
    attachBtn.className = 'mi-btn mi-btn-primary';
    attachBtn.textContent = 'Attach Existing Repo…';
    attachBtn.addEventListener('click', () => this.#actions.onAttachRepo());

    this.#resumeBtn.type = 'button';
    this.#resumeBtn.className = 'mi-btn mi-btn-secondary';
    this.#resumeBtn.textContent = 'Resume Workspace';
    this.#resumeBtn.hidden = true;
    this.#resumeBtn.addEventListener('click', () => this.#actions.onResumeActive());

    heroActions.append(attachBtn, this.#resumeBtn);
    hero.append(heroActions);
    inner.append(hero);

    // Builder Starter Templates
    const tplSec = document.createElement('section');
    tplSec.innerHTML = `<h2 class="mi-home-section-title">Start from Scratch (Builder Mode)</h2>`;
    const grid = document.createElement('div');
    grid.className = 'mi-template-grid';

    for (const tpl of STARTER_TEMPLATES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mi-template-card';
      const wire = document.createElement('div');
      wire.className = 'mi-template-wire';
      wire.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:6px;width:100%;padding:12px;">
          <span style="display:inline-block;width:44px;height:8px;border-radius:99px;background:var(--accent-lime);opacity:.9;"></span>
          <span style="display:block;width:80%;height:12px;border-radius:4px;background:var(--ink-primary);opacity:.75;"></span>
          <span style="display:block;width:62%;height:8px;border-radius:4px;background:var(--ink-muted);opacity:.6;"></span>
          <span style="display:inline-block;margin-top:4px;width:68px;height:18px;border-radius:5px;background:var(--accent-lime);"></span>
        </div>
      `;
      card.append(wire);
      const meta = document.createElement('div');
      meta.className = 'mi-template-meta';
      const titleEl = document.createElement('strong');
      titleEl.textContent = tpl.title;
      const subEl = document.createElement('span');
      subEl.textContent = tpl.subtitle;
      meta.append(titleEl, subEl);
      card.append(meta);
      card.addEventListener('click', () => this.#actions.onNewTemplate(tpl.id));
      grid.append(card);
    }
    tplSec.append(grid);
    inner.append(tplSec);

    // Recent Workspaces
    const recentSec = document.createElement('section');
    recentSec.innerHTML = `<h2 class="mi-home-section-title">Recent Workspaces</h2>`;
    this.#recentList.className = 'mi-recent-list';
    recentSec.append(this.#recentList);
    inner.append(recentSec);

    this.element.append(inner);
    this.refresh();
  }

  refresh(): void {
    const hasActive = this.#actions.hasActiveWorkspace();
    this.#resumeBtn.hidden = !hasActive;
    if (hasActive) {
      this.#resumeBtn.textContent = `Resume ${this.#actions.getActiveLabel()}`;
    }

    const recent = loadRecentWorkspaces();
    this.#recentList.innerHTML = '';
    if (recent.length === 0) {
      this.#recentList.innerHTML = `<p style="margin:0;color:var(--ink-muted);font-size:12px;">No recent workspaces yet. Open a Builder starter or attach a local repo.</p>`;
      return;
    }

    for (const entry of recent) {
      const row = document.createElement('div');
      row.className = 'mi-recent-row';
      const nameEl = document.createElement('strong');
      nameEl.textContent = entry.name;
      const metaEl = document.createElement('span');
      metaEl.textContent = `${entry.mode === 'builder' ? 'Builder' : 'Code-First'} · ${entry.entryFile}`;
      row.append(nameEl, metaEl);
      this.#recentList.append(row);
    }
  }
}
