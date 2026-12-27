/**
 * Collapsible Bottom Code & Diff Drawer (synced to selected element's file:line).
 * Pure DOM builders (`textContent` only — zero raw innerHTML sinks).
 */

import { getStageScale } from '../ui/desktop-stage.js';

export type CodeDrawerTab = 'source' | 'diff';

export interface CodeDrawerPrefs {
  open: boolean;
  height: number;
  tab: CodeDrawerTab;
}

export const DRAWER_STORAGE_KEY = 'meinter.drawer.v1';
export const DRAWER_MIN_HEIGHT = 120;
export const DRAWER_MAX_HEIGHT = 480;

const DEFAULT_DRAWER_PREFS: Readonly<CodeDrawerPrefs> = {
  open: false,
  height: 220,
  tab: 'source',
};

export interface CodeDrawerCallbacks {
  onCopy: (text: string, label: string) => void;
  onRevert: () => void;
  onToggle?: (open: boolean) => void;
}

export interface CodeDrawerState {
  file: string;
  source: string | null;
  diff: string;
  selectedLine: number | null;
  selectedCol: number | null;
  canUndo: boolean;
  loading?: boolean;
  error?: string | null;
}

export function clampDrawerHeight(value: number): number {
  return Math.max(DRAWER_MIN_HEIGHT, Math.min(DRAWER_MAX_HEIGHT, Math.round(value)));
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function loadDrawerPrefs(): CodeDrawerPrefs {
  const prefs: CodeDrawerPrefs = { ...DEFAULT_DRAWER_PREFS };
  const storage = safeStorage();
  if (!storage) return prefs;
  try {
    const raw = storage.getItem(DRAWER_STORAGE_KEY);
    if (!raw) return prefs;
    const parsed = JSON.parse(raw) as Partial<CodeDrawerPrefs>;
    if (typeof parsed.open === 'boolean') prefs.open = parsed.open;
    if (typeof parsed.height === 'number' && Number.isFinite(parsed.height)) {
      prefs.height = clampDrawerHeight(parsed.height);
    }
    if (parsed.tab === 'source' || parsed.tab === 'diff') prefs.tab = parsed.tab;
  } catch {
    /* ignore invalid persisted state */
  }
  return prefs;
}

function saveDrawerPrefs(prefs: CodeDrawerPrefs): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.setItem(DRAWER_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore quota errors */
  }
}

export class CodeDrawer {
  readonly element = document.createElement('section');
  readonly resizer = document.createElement('div');
  readonly #bar = document.createElement('div');
  readonly #tabSource = document.createElement('button');
  readonly #tabDiff = document.createElement('button');
  readonly #locPill = document.createElement('span');
  readonly #revertBtn = document.createElement('button');
  readonly #copyBtn = document.createElement('button');
  readonly #toggleBtn = document.createElement('button');
  readonly #body = document.createElement('div');
  readonly #callbacks: CodeDrawerCallbacks;
  readonly #prefs: CodeDrawerPrefs = loadDrawerPrefs();
  #state: CodeDrawerState = {
    file: '',
    source: null,
    diff: '',
    selectedLine: null,
    selectedCol: null,
    canUndo: false,
    loading: false,
    error: null,
  };
  #cleanupResize: (() => void) | null = null;

  constructor(callbacks: CodeDrawerCallbacks) {
    this.#callbacks = callbacks;

    this.resizer.className = 'mi-drawer-resizer';
    this.resizer.setAttribute('role', 'separator');
    this.resizer.setAttribute('aria-orientation', 'horizontal');
    this.resizer.setAttribute('aria-label', 'Resize Code & Diff drawer');

    this.element.className = 'mi-code-drawer';
    this.element.setAttribute('aria-label', 'Code and Diff Drawer');

    this.#bar.className = 'mi-drawer-bar';

    const left = document.createElement('div');
    left.className = 'mi-drawer-bar-group';

    this.#tabSource.type = 'button';
    this.#tabSource.className = 'mi-drawer-tab';
    this.#tabSource.textContent = 'Source';
    this.#tabSource.addEventListener('click', () => this.setTab('source'));

    this.#tabDiff.type = 'button';
    this.#tabDiff.className = 'mi-drawer-tab';
    this.#tabDiff.textContent = 'Diff';
    this.#tabDiff.addEventListener('click', () => this.setTab('diff'));

    this.#locPill.className = 'mi-code-pill';
    this.#locPill.textContent = 'No file';

    left.append(this.#tabSource, this.#tabDiff, this.#locPill);

    const right = document.createElement('div');
    right.className = 'mi-drawer-bar-group';

    this.#revertBtn.type = 'button';
    this.#revertBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
    this.#revertBtn.textContent = 'Revert';
    this.#revertBtn.title = 'Revert latest patch (Ctrl+Z)';
    this.#revertBtn.addEventListener('click', () => this.#callbacks.onRevert());

    this.#copyBtn.type = 'button';
    this.#copyBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
    this.#copyBtn.textContent = 'Copy';
    this.#copyBtn.addEventListener('click', () => {
      const text = this.#prefs.tab === 'diff' ? this.#state.diff : (this.#state.source ?? '');
      if (text) this.#callbacks.onCopy(text, this.#prefs.tab === 'diff' ? 'Diff' : 'Source');
    });

    this.#toggleBtn.type = 'button';
    this.#toggleBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
    this.#toggleBtn.title = 'Toggle Code & Diff Drawer (Ctrl+`)';
    this.#toggleBtn.setAttribute('aria-label', 'Toggle Code and Diff Drawer');
    this.#toggleBtn.addEventListener('click', () => this.toggle());

    right.append(this.#revertBtn, this.#copyBtn, this.#toggleBtn);
    this.#bar.append(left, right);

    this.#body.className = 'mi-drawer-body';
    this.element.append(this.#bar, this.#body);

    this.#attachResizer();
    this.#applyOpenState();
    this.#render();
  }

  get isOpen(): boolean {
    return this.#prefs.open;
  }

  setState(patch: Partial<CodeDrawerState>): void {
    this.#state = { ...this.#state, ...patch };
    this.#render();
  }

  setTab(tab: CodeDrawerTab): void {
    this.#prefs.tab = tab;
    if (!this.#prefs.open) {
      this.#prefs.open = true;
      this.#applyOpenState();
      this.#callbacks.onToggle?.(true);
    }
    saveDrawerPrefs(this.#prefs);
    this.#render();
  }

  setOpen(open: boolean): void {
    this.#prefs.open = open;
    saveDrawerPrefs(this.#prefs);
    this.#applyOpenState();
    this.#render();
    this.#callbacks.onToggle?.(open);
  }

  toggle(): void {
    this.setOpen(!this.#prefs.open);
  }

  dispose(): void {
    this.#cleanupResize?.();
    this.#cleanupResize = null;
  }

  #applyOpenState(): void {
    this.element.classList.toggle('is-open', this.#prefs.open);
    this.resizer.hidden = !this.#prefs.open;
    this.#body.hidden = !this.#prefs.open;
    this.element.style.height = this.#prefs.open ? `${this.#prefs.height}px` : '';
    this.#toggleBtn.textContent = this.#prefs.open ? 'Hide' : 'Code & Diff';
    this.#toggleBtn.setAttribute('aria-expanded', String(this.#prefs.open));
  }

  #attachResizer(): void {
    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || !this.#prefs.open) return;
      ev.preventDefault();
      const startY = ev.clientY;
      const startH = this.#prefs.height;
      const pid = ev.pointerId;
      this.resizer.classList.add('is-dragging');
      this.resizer.setPointerCapture?.(pid);

      const onMove = (moveEv: PointerEvent) => {
        const scale = getStageScale(this.element);
        const dy = (startY - moveEv.clientY) / scale;
        this.#prefs.height = clampDrawerHeight(startH + dy);
        this.element.style.height = `${this.#prefs.height}px`;
      };

      const onUp = () => {
        this.resizer.classList.remove('is-dragging');
        try { this.resizer.releasePointerCapture?.(pid); } catch { /* ignore */ }
        saveDrawerPrefs(this.#prefs);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const onDblClick = () => {
      this.#prefs.height = DEFAULT_DRAWER_PREFS.height;
      if (this.#prefs.open) this.element.style.height = `${this.#prefs.height}px`;
      saveDrawerPrefs(this.#prefs);
    };

    this.resizer.addEventListener('pointerdown', onPointerDown);
    this.resizer.addEventListener('dblclick', onDblClick);
    this.#cleanupResize = () => {
      this.resizer.removeEventListener('pointerdown', onPointerDown);
      this.resizer.removeEventListener('dblclick', onDblClick);
    };
  }

  #render(): void {
    this.#tabSource.classList.toggle('is-active', this.#prefs.tab === 'source');
    this.#tabDiff.classList.toggle('is-active', this.#prefs.tab === 'diff');

    const { file, source, diff, selectedLine, selectedCol, canUndo, loading, error } = this.#state;
    this.#locPill.textContent = file
      ? selectedLine
        ? `${file}:${selectedLine}${selectedCol ? `:${selectedCol}` : ''}`
        : file
      : 'No file';
    this.#revertBtn.disabled = !canUndo;
    const activeText = this.#prefs.tab === 'diff' ? diff : (source ?? '');
    this.#copyBtn.disabled = !activeText;

    if (!this.#prefs.open) return;

    this.#body.replaceChildren();

    if (loading) {
      this.#body.append(makeEmptyHint('Loading source…'));
      return;
    }
    if (error) {
      const errEl = makeEmptyHint(error);
      errEl.classList.add('is-error');
      this.#body.append(errEl);
      return;
    }

    if (this.#prefs.tab === 'diff') {
      if (!diff) {
        this.#body.append(makeEmptyHint('No edits recorded yet. Modify any element to inspect its unified diff.'));
        return;
      }
      const pre = document.createElement('div');
      pre.className = 'mi-code-view';
      for (const line of diff.split('\n')) {
        const row = document.createElement('div');
        row.className = 'mi-code-line';
        if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
          row.classList.add('is-diff-hdr');
        } else if (line.startsWith('+')) {
          row.classList.add('is-diff-add');
        } else if (line.startsWith('-')) {
          row.classList.add('is-diff-del');
        }
        const txt = document.createElement('span');
        txt.className = 'mi-code-text';
        txt.textContent = line || ' ';
        row.append(txt);
        pre.append(row);
      }
      this.#body.append(pre);
      return;
    }

    if (source === null) {
      this.#body.append(makeEmptyHint('Open a starter template or attach a repo to inspect live source code.'));
      return;
    }

    const view = document.createElement('div');
    view.className = 'mi-code-view';
    const lines = source.split('\n');
    let selectedRow: HTMLElement | null = null;

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      const row = document.createElement('div');
      row.className = 'mi-code-line';
      if (selectedLine === lineNo) {
        row.classList.add('is-selected');
        selectedRow = row;
      }
      const num = document.createElement('span');
      num.className = 'mi-code-ln';
      num.textContent = String(lineNo);
      const txt = document.createElement('span');
      txt.className = 'mi-code-text';
      txt.textContent = lines[i] || ' ';
      row.append(num, txt);
      view.append(row);
    }

    this.#body.append(view);
    if (selectedRow) {
      selectedRow.scrollIntoView({ block: 'center' });
    }
  }
}

function makeEmptyHint(message: string): HTMLElement {
  const el = document.createElement('p');
  el.className = 'mi-empty-hint';
  el.textContent = message;
  return el;
}
