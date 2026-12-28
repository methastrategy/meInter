/**
 * meIDE-style Home Studio Hub for meInter v2.4 (Recent-First + Quick Actions + Full Gallery Sub-View).
 * Lazy-loads the 10-template catalog & Preview Showroom so initial eager JS stays lean.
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

const FEATURED_TEMPLATE_IDS = [
  'html-hero',
  'html-editorial-light',
  'html-thai-saas',
  'html-dashboard',
] as const;

const BLANK_HTML_SPEC: LibraryTemplateSpec = {
  id: 'blank-html',
  title: 'Blank HTML',
  subtitle: 'Empty HTML5 + Tailwind v4 canvas ready for Insert blocks',
  category: 'dark',
  accent: '#a3e635',
  entryFile: 'index.html',
  kind: 'html',
  schematicSvg: '',
  files: {
    'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Untitled Project</title>
</head>
<body class="min-h-screen bg-zinc-950 text-zinc-100 p-8">
  <main class="max-w-5xl mx-auto flex flex-col gap-6">
    <section class="p-8 rounded-2xl border border-zinc-800 bg-zinc-900">
      <h1 class="text-3xl font-bold text-white m-0">Start building</h1>
      <p class="text-sm text-zinc-400 mt-2 mb-0">Select this block to edit Tailwind classes, or open Insert to add sections.</p>
    </section>
  </main>
</body>
</html>
`,
  },
};

const BLANK_REACT_SPEC: LibraryTemplateSpec = {
  id: 'blank-react',
  title: 'Blank React TSX',
  subtitle: 'Minimal React component canvas with Tailwind utility classes',
  category: 'react',
  accent: '#a3e635',
  entryFile: 'src/App.tsx',
  kind: 'react',
  schematicSvg: '',
  files: {
    'src/App.tsx': `export default function App() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <section className="max-w-5xl mx-auto p-8 rounded-2xl border border-zinc-800 bg-zinc-900">
        <h1 className="text-3xl font-bold text-white m-0">Start building</h1>
        <p className="text-sm text-zinc-400 mt-2 mb-0">
          Select any element to inspect styles or insert new JSX blocks.
        </p>
      </section>
    </main>
  );
}
`,
  },
};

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

export function removeRecentWorkspace(
  id: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  matchFallback?: { name: string; entryFile: string },
): RecentWorkspaceEntry[] {
  const existing = loadRecentWorkspaces(storage);
  const next = existing.filter((item) => {
    if (item.id === id) return false;
    if (matchFallback && item.name === matchFallback.name && item.entryFile === matchFallback.entryFile) {
      return false;
    }
    return true;
  });
  if (storage) {
    try {
      storage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota failures */
    }
  }
  return next;
}

const svg16 = (d: string) =>
  `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON_PLUS = svg16('<path d="M8 3.2v9.6M3.2 8h9.6"/>');
const ICON_GRID = svg16('<rect x="2.2" y="2.2" width="4.8" height="4.8" rx="1"/><rect x="9" y="2.2" width="4.8" height="4.8" rx="1"/><rect x="2.2" y="9" width="4.8" height="4.8" rx="1"/><rect x="9" y="9" width="4.8" height="4.8" rx="1"/>');
const ICON_FOLDER = svg16('<path d="M1.75 4.25a1 1 0 0 1 1-1h3.1l1.4 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-10.5a1 1 0 0 1-1-1z"/>');
const ICON_LINK = svg16('<path d="M6.5 9.5a2.5 2.5 0 0 0 3.5 0l2.2-2.2a2.5 2.5 0 1 0-3.5-3.5L7.6 4.9"/><path d="M9.5 6.5a2.5 2.5 0 0 0-3.5 0L3.8 8.7a2.5 2.5 0 1 0 3.5 3.5l1.1-1.1"/>');
const ICON_RESUME = svg16('<path d="M4.5 3.2 12.2 8l-7.7 4.8z"/>');
const ICON_BACK = svg16('<path d="M10 3.5 5.5 8l4.5 4.5"/>');
const ICON_ARROW_RIGHT = svg16('<path d="m6 3.5 4.5 4.5L6 12.5"/>');
const ICON_HTML = svg16('<path d="M5.2 4.8 2.2 8l3 3.2M10.8 4.8l3 3.2-3 3.2M8.9 3.2 7.1 12.8"/>');
const ICON_REACT = svg16('<circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><ellipse cx="8" cy="8" rx="6" ry="2.4"/><ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(60 8 8)"/><ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(120 8 8)"/>');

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
type HomeSubView = 'hub' | 'gallery';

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
  readonly #hubWrap = document.createElement('div');
  readonly #galleryWrap = document.createElement('div');
  readonly #featuredGrid = document.createElement('div');
  readonly #galleryGrid = document.createElement('div');
  readonly #filterBar = document.createElement('div');
  readonly #searchInput = document.createElement('input');
  readonly #galleryCount = document.createElement('span');
  readonly #viewAllBtn = document.createElement('button');
  readonly #recentList = document.createElement('div');
  readonly #resumeBtn = document.createElement('button');

  #view: HomeSubView = 'hub';
  #filter: GalleryFilter = 'all';
  #searchQuery = '';
  #catalog: readonly LibraryTemplateSpec[] | null = null;
  #catalogLoading = false;
  #projects: ProjectSummary[] = [];

  constructor(actions: HomeViewActions) {
    this.#actions = actions;
    this.element.className = 'mi-home';
    this.element.setAttribute('aria-label', 'meInter Home');

    const inner = document.createElement('div');
    inner.className = 'mi-home-inner';

    // =========================================================================
    // Sub-View 1: Home Hub (Quick Actions -> Recent Workspaces -> Featured 4)
    // =========================================================================
    this.#hubWrap.className = 'mi-home-view';

    const hero = document.createElement('header');
    hero.className = 'mi-home-hero';

    const heroCopy = document.createElement('div');
    heroCopy.className = 'mi-home-hero-copy';
    const eyebrow = document.createElement('span');
    eyebrow.className = 'mi-home-eyebrow';
    eyebrow.textContent = 'Code-First Studio · v2.4';
    const title = document.createElement('h1');
    title.className = 'mi-home-title';
    title.textContent = 'meInter';
    const sub = document.createElement('p');
    sub.className = 'mi-home-subtitle';
    sub.textContent = 'Visual builder & code-first editor — real HTML, TSX, and Tailwind synced directly to disk or VFS.';
    heroCopy.append(eyebrow, title, sub);

    this.#resumeBtn.type = 'button';
    this.#resumeBtn.className = 'mi-btn mi-btn-secondary mi-home-resume';
    this.#resumeBtn.innerHTML = `${ICON_RESUME}<span>Resume Workspace</span>`;
    this.#resumeBtn.hidden = true;
    this.#resumeBtn.addEventListener('click', () => this.#actions.onResumeActive());

    hero.append(heroCopy, this.#resumeBtn);
    this.#hubWrap.append(hero);

    // Quick Start Action Cards
    const quickSec = document.createElement('section');
    quickSec.setAttribute('aria-label', 'Start a project');
    const quickGrid = document.createElement('div');
    quickGrid.className = 'mi-quick-grid';

    quickGrid.append(
      this.#makeQuickCard({
        icon: ICON_PLUS,
        title: 'New Blank',
        hint: 'HTML + Tailwind v4 or React TSX',
        primary: true,
        onClick: () => this.#openBlankChooser(),
      }),
      this.#makeQuickCard({
        icon: ICON_GRID,
        title: 'Browse Templates',
        hint: '10 curated dark, light & Thai starters',
        onClick: () => this.#setSubView('gallery'),
      }),
    );

    if (actions.onOpenLocalFolder) {
      quickGrid.append(
        this.#makeQuickCard({
          icon: ICON_FOLDER,
          title: isTauriEnv() ? 'Open Local Folder…' : 'Open Local Folder',
          hint: isTauriEnv() ? 'Pick a project via native dialog' : 'Edit local files directly in browser',
          onClick: () => this.#actions.onOpenLocalFolder?.(),
        }),
      );
    }

    quickGrid.append(
      this.#makeQuickCard({
        icon: ICON_LINK,
        title: 'Attach Daemon…',
        hint: 'Connect a live Vite or dev server',
        onClick: () => this.#actions.onAttachRepo(),
      }),
    );

    quickSec.append(quickGrid);
    this.#hubWrap.append(quickSec);

    // Recent Workspaces (Primary above-the-fold section)
    const recentSec = document.createElement('section');
    recentSec.className = 'mi-home-section';
    const recentHead = document.createElement('div');
    recentHead.className = 'mi-home-section-head';
    const recentTitle = document.createElement('h2');
    recentTitle.className = 'mi-home-section-title';
    recentTitle.textContent = 'Recent Workspaces';
    const recentMeta = document.createElement('span');
    recentMeta.className = 'mi-home-section-meta';
    recentMeta.textContent = 'Up to 20 saved locally';
    recentHead.append(recentTitle, recentMeta);
    this.#recentList.className = 'mi-recent-list';
    recentSec.append(recentHead, this.#recentList);
    this.#hubWrap.append(recentSec);

    // Featured Templates Strip (4 curated starters + View All CTA)
    const featSec = document.createElement('section');
    featSec.className = 'mi-home-section';
    const featHead = document.createElement('div');
    featHead.className = 'mi-home-section-head';
    const featTitle = document.createElement('h2');
    featTitle.className = 'mi-home-section-title';
    featTitle.textContent = 'Featured Templates';
    this.#viewAllBtn.type = 'button';
    this.#viewAllBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm mi-home-view-all';
    this.#viewAllBtn.innerHTML = `<span>View all 10 templates</span>${ICON_ARROW_RIGHT}`;
    this.#viewAllBtn.addEventListener('click', () => this.#setSubView('gallery'));
    featHead.append(featTitle, this.#viewAllBtn);
    this.#featuredGrid.className = 'mi-template-grid';
    featSec.append(featHead, this.#featuredGrid);
    this.#hubWrap.append(featSec);

    // =========================================================================
    // Sub-View 2: Full-Page Template Gallery (Search + Filter Chips + All 10)
    // =========================================================================
    this.#galleryWrap.className = 'mi-home-view';
    this.#galleryWrap.hidden = true;

    const galHeader = document.createElement('header');
    galHeader.className = 'mi-gallery-head';

    const galLeft = document.createElement('div');
    galLeft.className = 'mi-gallery-head-left';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'mi-btn mi-btn-secondary mi-btn-sm mi-gallery-back';
    backBtn.innerHTML = `${ICON_BACK}<span>Back to Home</span>`;
    backBtn.addEventListener('click', () => this.#setSubView('hub'));

    const galTitleWrap = document.createElement('div');
    galTitleWrap.className = 'mi-gallery-title-wrap';
    const galTitle = document.createElement('h1');
    galTitle.className = 'mi-gallery-title';
    galTitle.textContent = 'Template Gallery';
    this.#galleryCount.className = 'mi-home-section-meta';
    galTitleWrap.append(galTitle, this.#galleryCount);
    galLeft.append(backBtn, galTitleWrap);

    const blankInGalBtn = document.createElement('button');
    blankInGalBtn.type = 'button';
    blankInGalBtn.className = 'mi-btn mi-btn-primary mi-btn-sm';
    blankInGalBtn.innerHTML = `${ICON_PLUS}<span>New Blank</span>`;
    blankInGalBtn.addEventListener('click', () => this.#openBlankChooser());

    galHeader.append(galLeft, blankInGalBtn);

    const galControls = document.createElement('div');
    galControls.className = 'mi-gallery-controls';
    this.#searchInput.type = 'search';
    this.#searchInput.className = 'mi-input mi-gallery-search';
    this.#searchInput.placeholder = 'Search templates…';
    this.#searchInput.setAttribute('aria-label', 'Search templates');
    this.#searchInput.addEventListener('input', () => {
      this.#searchQuery = this.#searchInput.value.trim().toLowerCase();
      this.#renderGallery();
    });

    this.#filterBar.className = 'mi-chip-group';
    this.#filterBar.setAttribute('role', 'tablist');
    this.#filterBar.setAttribute('aria-label', 'Filter starter templates');
    galControls.append(this.#searchInput, this.#filterBar);

    this.#galleryGrid.className = 'mi-template-grid';
    this.#galleryWrap.append(galHeader, galControls, this.#galleryGrid);

    inner.append(this.#hubWrap, this.#galleryWrap);
    this.element.append(inner);

    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.#view === 'gallery' && !document.querySelector('.mi-modal-backdrop')) {
        event.preventDefault();
        this.#setSubView('hub');
      }
    });

    this.#renderFilterBar();
    this.#renderFeatured();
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
      const labelSpan = this.#resumeBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = `Resume ${this.#actions.getActiveLabel()}`;
      else this.#resumeBtn.textContent = `Resume ${this.#actions.getActiveLabel()}`;
    }
    this.#renderRecent();
    void this.#ensureCatalogLoaded();
  }

  #setSubView(next: HomeSubView): void {
    this.#view = next;
    this.#hubWrap.hidden = next !== 'hub';
    this.#galleryWrap.hidden = next !== 'gallery';
    this.element.scrollTop = 0;
    if (next === 'gallery') {
      void this.#ensureCatalogLoaded();
      this.#renderGallery();
      this.#searchInput.focus({ preventScroll: true });
    }
  }

  #makeQuickCard(opts: {
    icon: string;
    title: string;
    hint: string;
    primary?: boolean;
    onClick: () => void;
  }): HTMLButtonElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `mi-quick-card${opts.primary ? ' is-primary' : ''}`;
    const iconBox = document.createElement('span');
    iconBox.className = 'mi-quick-icon';
    iconBox.innerHTML = opts.icon;
    const copy = document.createElement('span');
    copy.className = 'mi-quick-copy';
    const strong = document.createElement('strong');
    strong.textContent = opts.title;
    const small = document.createElement('span');
    small.textContent = opts.hint;
    copy.append(strong, small);
    card.append(iconBox, copy);
    card.addEventListener('click', opts.onClick);
    return card;
  }

  #openBlankChooser(): void {
    const body = document.createElement('div');
    body.className = 'mi-blank-choices';

    let closeModal = () => {};
    const makeChoice = (icon: string, spec: LibraryTemplateSpec, badge: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-blank-choice';
      const ico = document.createElement('span');
      ico.className = 'mi-quick-icon';
      ico.innerHTML = icon;
      const copy = document.createElement('span');
      copy.className = 'mi-blank-choice-copy';
      const top = document.createElement('span');
      top.className = 'mi-blank-choice-top';
      const strong = document.createElement('strong');
      strong.textContent = spec.title;
      const tag = document.createElement('span');
      tag.className = 'mi-code-pill';
      tag.textContent = badge;
      top.append(strong, tag);
      const desc = document.createElement('span');
      desc.className = 'mi-blank-choice-desc';
      desc.textContent = spec.subtitle;
      copy.append(top, desc);
      btn.append(ico, copy);
      btn.addEventListener('click', () => {
        closeModal();
        this.#actions.onNewTemplate(spec.id, spec);
      });
      return btn;
    };

    body.append(
      makeChoice(ICON_HTML, BLANK_HTML_SPEC, 'index.html'),
      makeChoice(ICON_REACT, BLANK_REACT_SPEC, 'src/App.tsx'),
    );

    const handle = openModal({
      title: 'Create Blank Project',
      size: 'sm',
      body,
    });
    closeModal = () => handle.close();
  }

  #ensureCatalogLoaded(): Promise<void> {
    if (this.#catalog || this.#catalogLoading) return Promise.resolve();
    this.#catalogLoading = true;
    return import('../code-engine/library-catalog.js')
      .then(({ LIBRARY_TEMPLATES }) => {
        this.#catalog = LIBRARY_TEMPLATES;
        this.#catalogLoading = false;
        const label = this.#viewAllBtn.querySelector('span');
        if (label) label.textContent = `View all ${LIBRARY_TEMPLATES.length} templates`;
        this.#renderFeatured();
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

  #renderFeatured(): void {
    this.#featuredGrid.replaceChildren();
    let list: readonly (LibraryTemplateSpec | (typeof STARTER_TEMPLATES)[number])[];
    if (this.#catalog) {
      const picked = FEATURED_TEMPLATE_IDS
        .map((id) => this.#catalog!.find((t) => t.id === id))
        .filter((t): t is LibraryTemplateSpec => Boolean(t));
      list = picked.length > 0 ? picked : this.#catalog.slice(0, 4);
    } else {
      list = STARTER_TEMPLATES.slice(0, 4);
    }
    for (const tpl of list) {
      this.#featuredGrid.append(this.#buildTemplateCard(tpl));
    }
  }

  #renderGallery(): void {
    this.#galleryGrid.replaceChildren();
    const total = this.#catalog ? this.#catalog.length : STARTER_TEMPLATES.length;
    const base: readonly (LibraryTemplateSpec | (typeof STARTER_TEMPLATES)[number])[] = this.#catalog
      ? this.#catalog
      : STARTER_TEMPLATES;
    const q = this.#searchQuery;
    const list = base.filter((t) => {
      const catOk = !('category' in t) || this.#filter === 'all' || t.category === this.#filter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q)
        || t.subtitle.toLowerCase().includes(q)
        || ('category' in t && t.category.toLowerCase().includes(q))
      );
    });

    this.#galleryCount.textContent =
      list.length === total ? `${total} templates` : `${list.length} of ${total} templates`;

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mi-gallery-empty';
      const msg = document.createElement('p');
      msg.textContent = 'No templates match your search or filter.';
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'mi-btn mi-btn-secondary mi-btn-sm';
      resetBtn.textContent = 'Reset filters';
      resetBtn.addEventListener('click', () => {
        this.#filter = 'all';
        this.#searchQuery = '';
        this.#searchInput.value = '';
        this.#renderFilterBar();
        this.#renderGallery();
      });
      empty.append(msg, resetBtn);
      this.#galleryGrid.append(empty);
      return;
    }

    for (const tpl of list) {
      this.#galleryGrid.append(this.#buildTemplateCard(tpl));
    }
  }

  #buildTemplateCard(tpl: LibraryTemplateSpec | (typeof STARTER_TEMPLATES)[number]): HTMLElement {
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
        void this.#openLivePreview(tpl);
      });
      acts.append(prevBtn);
    }

    card.append(wire, meta, acts);
    return card;
  }

  async #openLivePreview(tpl: LibraryTemplateSpec): Promise<void> {
    if (!this.#actions.onPreviewTemplate) return;
    const { openTemplatePreviewModal } = await import('./template-preview-modal.js');
    openTemplatePreviewModal({
      templates: this.#catalog ?? [tpl],
      initialTemplate: tpl,
      buildSrcDoc: (spec) => this.#actions.onPreviewTemplate!(spec),
      renderSchematic: renderSafeSchematicSvg,
      onUseTemplate: (spec) => this.#actions.onNewTemplate(spec.id, spec),
    });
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
        const topLine = document.createElement('span');
        topLine.className = 'mi-recent-top';
        const nameEl = document.createElement('strong');
        nameEl.textContent = proj.name;
        const badge = document.createElement('span');
        badge.className = 'mi-recent-badge';
        badge.textContent = 'Builder';
        topLine.append(nameEl, badge);
        const metaEl = document.createElement('span');
        metaEl.textContent = `${proj.entryFile} · ${proj.fileCount} file${proj.fileCount === 1 ? '' : 's'}${proj.assetCount > 0 ? ` · ${proj.assetCount} asset${proj.assetCount === 1 ? '' : 's'}` : ''}`;
        openMain.append(topLine, metaEl);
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
      const empty = document.createElement('div');
      empty.className = 'mi-recent-empty';
      const msg = document.createElement('p');
      msg.textContent = 'No recent workspaces yet. Start with a blank canvas or browse templates.';
      const emptyActs = document.createElement('div');
      emptyActs.className = 'mi-recent-empty-actions';
      const blankBtn = document.createElement('button');
      blankBtn.type = 'button';
      blankBtn.className = 'mi-btn mi-btn-primary mi-btn-sm';
      blankBtn.textContent = 'New Blank';
      blankBtn.addEventListener('click', () => this.#openBlankChooser());
      const browseBtn = document.createElement('button');
      browseBtn.type = 'button';
      browseBtn.className = 'mi-btn mi-btn-secondary mi-btn-sm';
      browseBtn.textContent = 'Browse Templates';
      browseBtn.addEventListener('click', () => this.#setSubView('gallery'));
      emptyActs.append(blankBtn, browseBtn);
      empty.append(msg, emptyActs);
      this.#recentList.append(empty);
      return;
    }

    for (const entry of recent) {
      const row = document.createElement('div');
      row.className = 'mi-recent-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-recent-open';
      const topLine = document.createElement('span');
      topLine.className = 'mi-recent-top';
      const nameEl = document.createElement('strong');
      nameEl.textContent = entry.name;
      const badge = document.createElement('span');
      badge.className = 'mi-recent-badge';
      badge.textContent = entry.mode === 'builder' ? 'Builder' : 'Code';
      topLine.append(nameEl, badge);
      const metaEl = document.createElement('span');
      metaEl.textContent = entry.entryFile;
      btn.append(topLine, metaEl);
      btn.addEventListener('click', () => {
        if (entry.id.startsWith('vfs:')) {
          this.#actions.onNewTemplate(entry.id.slice(4));
        } else {
          this.#actions.onAttachRepo();
        }
      });

      const acts = document.createElement('div');
      acts.className = 'mi-recent-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm mi-btn-danger';
      delBtn.textContent = 'Del';
      delBtn.title = `Remove ${entry.name} from recent workspaces`;
      delBtn.addEventListener('click', () => {
        removeRecentWorkspace(entry.id);
        this.#renderRecent();
      });
      acts.append(delBtn);

      row.append(btn, acts);
      this.#recentList.append(row);
    }
  }
}
