/**
 * meIDE-style Home Startup View for meInter v2.4 (Hybrid Visual Builder & Code-First Editor).
 * Lazy-loads the 10-template catalog & multi-project store so initial eager JS stays lean.
 */

import type { LibraryTemplateSpec, TemplateCategory } from '../code-engine/library-catalog.js';
import type { ProjectSummary } from '../code-engine/project-store.js';
import { STARTER_TEMPLATES } from '../code-engine/templates.js';
import { isTauriEnv } from './desktop-stage.js';
import { openModal } from './modals.js';

export interface RecentWorkspaceEntry {
  id: string;
  name: string;
  mode: 'builder' | 'code-first';
  entryFile: string;
  updatedAt: number;
}

export const RECENT_STORAGE_KEY = 'meinter.v2.recent';
const MAX_RECENT_ITEMS = 20;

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

const SAFE_SVG_TAGS = new Set([
  'svg', 'g', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text', 'tspan',
  'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath',
]);

function renderSafeSchematicSvg(svgString: string): SVGSVGElement | null {
  if (typeof DOMParser === 'undefined') return null;
  try {
    const doc = new DOMParser().parseFromString(svgString, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') return null;
    if (doc.querySelector('parsererror')) return null;

    const sanitizeNode = (el: Element): void => {
      for (const child of Array.from(el.children)) {
        const tag = child.tagName.toLowerCase();
        if (!SAFE_SVG_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim().toLowerCase();
          if (name.startsWith('on') || name === 'href' || name === 'xlink:href' || val.includes('javascript:') || val.includes('data:')) {
            child.removeAttribute(attr.name);
          }
        }
        sanitizeNode(child);
      }
    };
    sanitizeNode(root);
    for (const attr of Array.from(root.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'href' || name === 'xlink:href') {
        root.removeAttribute(attr.name);
      }
    }
    return document.importNode(root, true) as unknown as SVGSVGElement;
  } catch {
    return null;
  }
}

export interface HomeViewActions {
  onNewTemplate: (templateId: string, spec?: LibraryTemplateSpec) => void;
  onAttachRepo: () => void;
  onOpenLocalFolder?: () => void;
  onResumeActive: () => void;
  onOpenProject?: (id: string) => void;
  onDuplicateProject?: (id: string) => void;
  onRenameProject?: (id: string, name: string) => void;
  onDeleteProject?: (id: string) => void;
  onPreviewTemplate?: (spec: LibraryTemplateSpec) => Promise<string>;
  hasActiveWorkspace: () => boolean;
  getActiveLabel: () => string;
}

type GalleryFilter = 'all' | TemplateCategory;

const FILTER_DEFS: ReadonlyArray<{ id: GalleryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'thai', label: 'Thai' },
  { id: 'react', label: 'React' },
];

export class HomeView {
  readonly element = document.createElement('section');
  readonly #actions: HomeViewActions;
  readonly #grid = document.createElement('div');
  readonly #filterBar = document.createElement('div');
  readonly #recentList = document.createElement('div');
  readonly #resumeBtn = document.createElement('button');

  #filter: GalleryFilter = 'all';
  #catalog: readonly LibraryTemplateSpec[] | null = null;
  #catalogLoading = false;
  #projects: ProjectSummary[] = [];

  constructor(actions: HomeViewActions) {
    this.#actions = actions;
    this.element.className = 'mi-home';
    this.element.setAttribute('aria-label', 'meInter Home');

    const inner = document.createElement('div');
    inner.className = 'mi-home-inner';

    const hero = document.createElement('header');
    hero.className = 'mi-home-hero';

    const heroCopy = document.createElement('div');
    const eyebrow = document.createElement('span');
    eyebrow.className = 'mi-home-eyebrow';
    eyebrow.textContent = 'Code-First Studio · v2.4';
    const title = document.createElement('h1');
    title.className = 'mi-home-title';
    title.textContent = 'meInter';
    const sub = document.createElement('p');
    sub.className = 'mi-home-subtitle';
    sub.textContent = 'Visual Builder & Code-First UI Editor. One single source of truth — real HTML, TSX, and Tailwind code patched safely on disk or multi-project VFS.';
    heroCopy.append(eyebrow, title, sub);

    const heroActions = document.createElement('div');
    heroActions.className = 'mi-home-hero-actions';

    if (actions.onOpenLocalFolder) {
      const folderBtn = document.createElement('button');
      folderBtn.type = 'button';
      folderBtn.className = 'mi-btn mi-btn-primary';
      folderBtn.textContent = isTauriEnv() ? 'Open Local Folder…' : 'Open Local Folder (Zero CLI)';
      folderBtn.addEventListener('click', () => this.#actions.onOpenLocalFolder?.());
      heroActions.append(folderBtn);
    }

    const attachBtn = document.createElement('button');
    attachBtn.type = 'button';
    attachBtn.className = actions.onOpenLocalFolder ? 'mi-btn mi-btn-secondary' : 'mi-btn mi-btn-primary';
    attachBtn.textContent = 'Attach Daemon…';
    attachBtn.addEventListener('click', () => this.#actions.onAttachRepo());

    this.#resumeBtn.type = 'button';
    this.#resumeBtn.className = 'mi-btn mi-btn-secondary';
    this.#resumeBtn.textContent = 'Resume Workspace';
    this.#resumeBtn.hidden = true;
    this.#resumeBtn.addEventListener('click', () => this.#actions.onResumeActive());

    heroActions.append(attachBtn, this.#resumeBtn);
    hero.append(heroCopy, heroActions);
    inner.append(hero);

    // Builder Starter Gallery with Filter Chips
    const tplSec = document.createElement('section');
    const tplHead = document.createElement('div');
    tplHead.className = 'mi-home-sec-head';
    const tplTitle = document.createElement('h2');
    tplTitle.className = 'mi-home-section-title';
    tplTitle.textContent = 'Start from Scratch (Builder Mode)';
    this.#filterBar.className = 'mi-chip-group';
    this.#filterBar.setAttribute('role', 'tablist');
    this.#filterBar.setAttribute('aria-label', 'Filter starter templates');
    tplHead.append(tplTitle, this.#filterBar);
    this.#grid.className = 'mi-template-grid';
    tplSec.append(tplHead, this.#grid);
    inner.append(tplSec);

    // Recent / Saved Workspaces
    const recentSec = document.createElement('section');
    const recentTitle = document.createElement('h2');
    recentTitle.className = 'mi-home-section-title';
    recentTitle.textContent = 'Recent Workspaces (up to 20 saved)';
    this.#recentList.className = 'mi-recent-list';
    recentSec.append(recentTitle, this.#recentList);
    inner.append(recentSec);

    this.element.append(inner);
    this.#renderFilterBar();
    this.#renderGallery();
    this.refresh();
    void this.#ensureCatalogLoaded();
  }

  setProjects(projects: ProjectSummary[]): void {
    this.#projects = projects;
    this.#renderRecent();
  }

  refresh(): void {
    const hasActive = this.#actions.hasActiveWorkspace();
    this.#resumeBtn.hidden = !hasActive;
    if (hasActive) {
      this.#resumeBtn.textContent = `Resume ${this.#actions.getActiveLabel()}`;
    }
    this.#renderRecent();
    void this.#ensureCatalogLoaded();
  }

  #ensureCatalogLoaded(): Promise<void> {
    if (this.#catalog || this.#catalogLoading) return Promise.resolve();
    this.#catalogLoading = true;
    return import('../code-engine/library-catalog.js')
      .then(({ LIBRARY_TEMPLATES }) => {
        this.#catalog = LIBRARY_TEMPLATES;
        this.#catalogLoading = false;
        this.#renderGallery();
      })
      .catch(() => {
        this.#catalogLoading = false;
      });
  }

  #renderFilterBar(): void {
    this.#filterBar.replaceChildren();
    for (const def of FILTER_DEFS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `mi-chip${this.#filter === def.id ? ' is-active' : ''}`;
      chip.setAttribute('role', 'tab');
      chip.setAttribute('aria-selected', String(this.#filter === def.id));
      chip.textContent = def.label;
      chip.addEventListener('click', () => {
        this.#filter = def.id;
        this.#renderFilterBar();
        this.#renderGallery();
      });
      this.#filterBar.append(chip);
    }
  }

  #renderGallery(): void {
    this.#grid.replaceChildren();
    const list: readonly (LibraryTemplateSpec | (typeof STARTER_TEMPLATES)[number])[] = this.#catalog
      ? this.#catalog.filter((t) => this.#filter === 'all' || t.category === this.#filter)
      : STARTER_TEMPLATES;

    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'mi-empty-hint';
      empty.textContent = 'No templates match this filter.';
      this.#grid.append(empty);
      return;
    }

    for (const tpl of list) {
      const isLibrary = 'schematicSvg' in tpl;
      const card = document.createElement('article');
      card.className = 'mi-template-card';

      const wire = document.createElement('div');
      wire.className = 'mi-template-wire';
      if (isLibrary) {
        const svgEl = renderSafeSchematicSvg(tpl.schematicSvg);
        if (svgEl) {
          svgEl.setAttribute('width', '100%');
          svgEl.setAttribute('height', '100%');
          wire.append(svgEl);
        }
      } else {
        const fallback = document.createElement('span');
        fallback.className = 'mi-code-pill';
        fallback.textContent = tpl.kind === 'react' ? 'TSX' : 'HTML';
        wire.append(fallback);
      }

      const meta = document.createElement('div');
      meta.className = 'mi-template-meta';
      const titleEl = document.createElement('strong');
      titleEl.textContent = tpl.title;
      const subEl = document.createElement('span');
      subEl.textContent = tpl.subtitle;
      meta.append(titleEl, subEl);

      const acts = document.createElement('div');
      acts.className = 'mi-template-actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'mi-btn mi-btn-sm mi-btn-primary';
      openBtn.textContent = 'Use Template';
      openBtn.addEventListener('click', () => {
        this.#actions.onNewTemplate(tpl.id, isLibrary ? tpl : undefined);
      });
      acts.append(openBtn);

      if (isLibrary && this.#actions.onPreviewTemplate) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'mi-btn mi-btn-sm mi-btn-secondary';
        prevBtn.textContent = 'Preview';
        prevBtn.addEventListener('click', () => {
          void this.#openTemplatePreview(tpl);
        });
        acts.append(prevBtn);
      }

      card.append(wire, meta, acts);
      this.#grid.append(card);
    }
  }

  async #openTemplatePreview(tpl: LibraryTemplateSpec): Promise<void> {
    if (!this.#actions.onPreviewTemplate) return;
    const body = document.createElement('div');
    body.className = 'mi-form-stack';

    const frame = document.createElement('iframe');
    frame.title = `Preview: ${tpl.title}`;
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.style.width = '100%';
    frame.style.height = '440px';
    frame.style.border = '1px solid var(--border-strong)';
    frame.style.borderRadius = '8px';
    frame.style.background = tpl.category === 'light' ? '#fafafa' : '#09090b';

    const srcdoc = await this.#actions.onPreviewTemplate(tpl);
    frame.srcdoc = srcdoc;

    const foot = document.createElement('div');
    foot.style.display = 'flex';
    foot.style.justifyContent = 'flex-end';
    foot.style.gap = '8px';
    const useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.className = 'mi-btn mi-btn-primary';
    useBtn.textContent = `Use ${tpl.title}`;
    const modal = openModal({ title: `${tpl.title} · Live Preview`, size: 'lg', body, footer: foot });
    useBtn.addEventListener('click', () => {
      modal.close();
      this.#actions.onNewTemplate(tpl.id, tpl);
    });
    foot.append(useBtn);
    body.append(frame);
  }

  #renderRecent(): void {
    this.#recentList.replaceChildren();
    if (this.#projects.length > 0) {
      for (const proj of this.#projects) {
        const row = document.createElement('div');
        row.className = 'mi-recent-row';

        const openMain = document.createElement('button');
        openMain.type = 'button';
        openMain.className = 'mi-recent-open';
        const nameEl = document.createElement('strong');
        nameEl.textContent = proj.name;
        const metaEl = document.createElement('span');
        metaEl.textContent = `${proj.entryFile} · ${proj.fileCount} file${proj.fileCount === 1 ? '' : 's'}${proj.assetCount > 0 ? ` · ${proj.assetCount} asset${proj.assetCount === 1 ? '' : 's'}` : ''}`;
        openMain.append(nameEl, metaEl);
        openMain.addEventListener('click', () => this.#actions.onOpenProject?.(proj.id));

        const acts = document.createElement('div');
        acts.className = 'mi-recent-actions';

        const dupBtn = document.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
        dupBtn.textContent = 'Dup';
        dupBtn.title = `Duplicate ${proj.name}`;
        dupBtn.addEventListener('click', () => this.#actions.onDuplicateProject?.(proj.id));

        const renBtn = document.createElement('button');
        renBtn.type = 'button';
        renBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
        renBtn.textContent = 'Ren';
        renBtn.title = `Rename ${proj.name}`;
        renBtn.addEventListener('click', () => {
          const next = window.prompt('Rename workspace:', proj.name)?.trim();
          if (next && next !== proj.name) this.#actions.onRenameProject?.(proj.id, next);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm mi-btn-danger';
        delBtn.textContent = 'Del';
        delBtn.title = `Delete ${proj.name}`;
        delBtn.addEventListener('click', () => this.#actions.onDeleteProject?.(proj.id));

        acts.append(dupBtn, renBtn, delBtn);
        row.append(openMain, acts);
        this.#recentList.append(row);
      }
      return;
    }

    const recent = loadRecentWorkspaces();
    if (recent.length === 0) {
      const empty = document.createElement('p');
      empty.style.margin = '0';
      empty.style.color = 'var(--ink-muted)';
      empty.style.fontSize = '12px';
      empty.textContent = 'No recent workspaces yet. Open a Builder starter or a local folder.';
      this.#recentList.append(empty);
      return;
    }

    for (const entry of recent) {
      const row = document.createElement('div');
      row.className = 'mi-recent-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-recent-open';
      const nameEl = document.createElement('strong');
      nameEl.textContent = entry.name;
      const metaEl = document.createElement('span');
      metaEl.textContent = `${entry.mode === 'builder' ? 'Builder' : 'Code-First'} · ${entry.entryFile}`;
      btn.append(nameEl, metaEl);
      btn.addEventListener('click', () => {
        if (entry.id.startsWith('vfs:')) {
          this.#actions.onNewTemplate(entry.id.slice(4));
        } else {
          this.#actions.onAttachRepo();
        }
      });
      row.append(btn);
      this.#recentList.append(row);
    }
  }
}
