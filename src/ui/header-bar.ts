/**
 * Unified 40px Frameless Studio Header Bar (`decorations: false`).
 * Code-First edition: Mode badge, Select/Insert/Preview pills, Viewport presets,
 * Undo/Redo, Command Palette, Copy AI Context CTA, and native window controls.
 */

import type { EditorToolMode, ViewportPresetId, WorkspaceMode } from '../code-engine/types.js';
import {
  ICON_WIN_CLOSE,
  ICON_WIN_MAX,
  ICON_WIN_MIN,
  ICON_WIN_RESTORE,
} from './window-chrome.js';

export interface MenuEntry {
  id: string;
  label: string;
  shortcut?: string;
  divider?: boolean;
  action?: () => void;
}

export interface ShuffleAxisLocks {
  palette: boolean;
  font: boolean;
  radius: boolean;
  spacing: boolean;
}

export interface HeaderBarActions {
  fileMenu: MenuEntry[];
  editMenu: MenuEntry[];
  onToolSelect: (mode: EditorToolMode) => void;
  onViewportSelect: (preset: ViewportPresetId) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenPalette: () => void;
  onCopyAiContext: () => void;
  onOpenAiModal?: () => void;
  onShuffleNext?: (locks: ShuffleAxisLocks) => void;
  onShufflePrev?: () => void;
  onShuffleRedo?: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
}

export interface HeaderBarHandle {
  element: HTMLElement;
  setTitle: (title: string, dirty: boolean) => void;
  setModeBadge: (mode: WorkspaceMode) => void;
  setMaximized: (maximized: boolean) => void;
  setWindowControlsVisible: (visible: boolean) => void;
  setToolsVisible: (visible: boolean) => void;
  setActiveTool: (mode: EditorToolMode) => void;
  setActiveViewport: (preset: ViewportPresetId) => void;
  setUndoRedoState: (canUndo: boolean, canRedo: boolean) => void;
  setShuffleState: (label: string, canPrev: boolean, canNext: boolean) => void;
  getShuffleLocks: () => ShuffleAxisLocks;
}

const svg16 = (d: string) =>
  `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON_UNDO = svg16('<path d="M5.5 3.5 2.5 6.5l3 3"/><path d="M2.5 6.5h6.5a4 4 0 0 1 0 8H7"/>');
const ICON_REDO = svg16('<path d="m10.5 3.5 3 3-3 3"/><path d="M13.5 6.5H7a4 4 0 0 0 0 8h2"/>');
const ICON_SHUFFLE = svg16('<path d="M2 4.5h2.5l7 7H14"/><path d="M11.5 2.5 14 4.5l-2.5 2"/><path d="M2 11.5h2.5l2-2"/><path d="M9.5 6.5l2-2H14"/><path d="M11.5 9.5 14 11.5l-2.5 2"/>');
const ICON_SPARK = svg16('<path d="M8 2v2.2M8 11.8V14M2 8h2.2M11.8 8H14M4 4l1.5 1.5M10.5 10.5 12 12M12 4l-1.5 1.5M5.5 10.5 4 12"/>');

const TOOL_ITEMS: ReadonlyArray<{ id: EditorToolMode; label: string; key: string }> = [
  { id: 'select', label: 'Select', key: 'V' },
  { id: 'insert', label: 'Insert', key: 'I' },
  { id: 'preview', label: 'Preview', key: 'P' },
];

const VP_ITEMS: ReadonlyArray<{ id: ViewportPresetId; label: string }> = [
  { id: 'mobile', label: '390' },
  { id: 'tablet', label: '768' },
  { id: 'desktop', label: '1280' },
  { id: 'full', label: 'Full' },
];

export function createHeaderBar(actions: HeaderBarActions): HeaderBarHandle {
  const header = document.createElement('header');
  header.className = 'mi-header';
  header.setAttribute('data-tauri-drag-region', 'true');

  // Left: Brand + Menus + Project Title (mode badge removed per UX request)
  const left = document.createElement('div');
  left.className = 'mi-header-left';
  left.setAttribute('data-tauri-drag-region', 'true');

  const brand = document.createElement('span');
  brand.className = 'mi-brand';
  brand.setAttribute('data-tauri-drag-region', 'true');
  brand.innerHTML = `<span class="mi-brand-mark"><img src="./branding/meinter.png" alt="" width="24" height="24" decoding="async" /></span><span>meInter</span>`;

  const menuGroup = document.createElement('div');
  menuGroup.className = 'mi-menu-bar';
  const fileMenu = buildDropdownMenu('File', actions.fileMenu);
  const editMenu = buildDropdownMenu('Edit', actions.editMenu);
  menuGroup.append(fileMenu.wrap, editMenu.wrap);

  const sep = document.createElement('span');
  sep.className = 'mi-sep-v mi-hdr-hide-sm';

  const titleEl = document.createElement('span');
  titleEl.className = 'mi-proj-title';
  titleEl.setAttribute('data-tauri-drag-region', 'true');
  titleEl.textContent = 'Untitled';

  const dirtyDot = document.createElement('span');
  dirtyDot.className = 'mi-dirty-dot';
  dirtyDot.title = 'Unsaved edits';
  dirtyDot.hidden = true;

  left.append(brand, menuGroup, sep, titleEl, dirtyDot);

  // Center: Tool mode pills + Viewport presets
  const center = document.createElement('div');
  center.className = 'mi-header-center';
  center.setAttribute('data-tauri-drag-region', 'true');

  const toolGroup = document.createElement('div');
  toolGroup.className = 'mi-tool-pills';
  const toolBtns = new Map<EditorToolMode, HTMLButtonElement>();
  for (const item of TOOL_ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mi-tool-pill';
    btn.textContent = item.label;
    btn.title = `${item.label} (${item.key})`;
    btn.addEventListener('click', () => actions.onToolSelect(item.id));
    toolBtns.set(item.id, btn);
    toolGroup.append(btn);
  }

  const vpGroup = document.createElement('div');
  vpGroup.className = 'mi-viewport-pills';
  const vpBtns = new Map<ViewportPresetId, HTMLButtonElement>();
  for (const vp of VP_ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mi-vp-btn';
    btn.textContent = vp.label;
    btn.title = `Viewport ${vp.label}`;
    btn.addEventListener('click', () => actions.onViewportSelect(vp.id));
    vpBtns.set(vp.id, btn);
    vpGroup.append(btn);
  }

  center.append(toolGroup, vpGroup);

  // Right: Undo/Redo, Palette, Copy AI Context, Window Controls
  const right = document.createElement('div');
  right.className = 'mi-header-right';
  right.setAttribute('data-tauri-drag-region', 'true');

  const historyGroup = document.createElement('div');
  historyGroup.className = 'mi-hdr-icon-group';

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'mi-btn mi-btn-ghost mi-btn-icon';
  undoBtn.title = 'Undo (Ctrl+Z)';
  undoBtn.setAttribute('aria-label', 'Undo');
  undoBtn.innerHTML = ICON_UNDO;
  undoBtn.addEventListener('click', actions.onUndo);

  const redoBtn = document.createElement('button');
  redoBtn.type = 'button';
  redoBtn.className = 'mi-btn mi-btn-ghost mi-btn-icon';
  redoBtn.title = 'Redo (Ctrl+Shift+Z)';
  redoBtn.setAttribute('aria-label', 'Redo');
  redoBtn.innerHTML = ICON_REDO;
  redoBtn.addEventListener('click', actions.onRedo);

  historyGroup.append(undoBtn, redoBtn);

  const shuffleLocks: ShuffleAxisLocks = { palette: false, font: false, radius: false, spacing: false };
  const shuffleWrap = document.createElement('div');
  shuffleWrap.className = 'mi-menu-wrap';

  const shuffleBtn = document.createElement('button');
  shuffleBtn.type = 'button';
  shuffleBtn.className = 'mi-btn mi-btn-secondary mi-btn-hdr';
  shuffleBtn.title = 'Style Shuffle Deck (R)';
  shuffleBtn.setAttribute('aria-haspopup', 'dialog');
  shuffleBtn.setAttribute('aria-expanded', 'false');
  shuffleBtn.innerHTML = `${ICON_SHUFFLE}<span class="mi-hdr-label">Shuffle</span>`;

  const shufflePop = document.createElement('div');
  shufflePop.className = 'mi-menu-popup mi-shuffle-popover';
  shufflePop.hidden = true;

  const shuffleTitle = document.createElement('div');
  shuffleTitle.className = 'mi-shuffle-title';
  shuffleTitle.textContent = 'Curated Design Deck';

  const shuffleMeta = document.createElement('div');
  shuffleMeta.className = 'mi-motion-note';
  shuffleMeta.textContent = 'Click Shuffle or press R';

  const shuffleNav = document.createElement('div');
  shuffleNav.className = 'mi-shuffle-nav';
  const prevDeckBtn = document.createElement('button');
  prevDeckBtn.type = 'button';
  prevDeckBtn.className = 'mi-btn mi-btn-sm';
  prevDeckBtn.textContent = '←';
  prevDeckBtn.title = 'Previous deck';
  prevDeckBtn.disabled = true;
  prevDeckBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.onShufflePrev?.();
  });

  const rollBtn = document.createElement('button');
  rollBtn.type = 'button';
  rollBtn.className = 'mi-btn mi-btn-primary mi-btn-sm';
  rollBtn.textContent = 'Shuffle (R)';
  rollBtn.style.flex = '1';
  rollBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.onShuffleNext?.({ ...shuffleLocks });
  });

  const nextDeckBtn = document.createElement('button');
  nextDeckBtn.type = 'button';
  nextDeckBtn.className = 'mi-btn mi-btn-sm';
  nextDeckBtn.textContent = '→';
  nextDeckBtn.title = 'Next deck';
  nextDeckBtn.disabled = true;
  nextDeckBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.onShuffleRedo?.();
  });
  shuffleNav.append(prevDeckBtn, rollBtn, nextDeckBtn);

  const lockRow = document.createElement('div');
  lockRow.className = 'mi-shuffle-locks';
  const axisDefs: ReadonlyArray<{ key: keyof ShuffleAxisLocks; label: string }> = [
    { key: 'palette', label: 'Palette' },
    { key: 'font', label: 'Font' },
    { key: 'radius', label: 'Radius' },
    { key: 'spacing', label: 'Spacing' },
  ];
  for (const ax of axisDefs) {
    const lbtn = document.createElement('button');
    lbtn.type = 'button';
    lbtn.className = 'mi-chip';
    lbtn.textContent = `Lock ${ax.label}`;
    lbtn.setAttribute('aria-pressed', 'false');
    lbtn.addEventListener('click', (e) => {
      e.stopPropagation();
      shuffleLocks[ax.key] = !shuffleLocks[ax.key];
      lbtn.classList.toggle('is-active', shuffleLocks[ax.key]);
      lbtn.setAttribute('aria-pressed', String(shuffleLocks[ax.key]));
    });
    lockRow.append(lbtn);
  }

  shufflePop.append(shuffleTitle, shuffleMeta, shuffleNav, lockRow);
  shuffleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = shufflePop.hidden;
    document.querySelectorAll('.mi-menu-popup').forEach((el) => ((el as HTMLElement).hidden = true));
    shufflePop.hidden = !opening;
    shuffleBtn.setAttribute('aria-expanded', String(opening));
  });
  document.addEventListener('click', (e) => {
    if (!shuffleWrap.contains(e.target as Node)) {
      shufflePop.hidden = true;
      shuffleBtn.setAttribute('aria-expanded', 'false');
    }
  });
  shuffleWrap.append(shuffleBtn, shufflePop);

  const paletteBtn = document.createElement('button');
  paletteBtn.type = 'button';
  paletteBtn.className = 'mi-cmd-trigger mi-hdr-hide-sm';
  paletteBtn.title = 'Command Palette (Ctrl+K)';
  paletteBtn.setAttribute('aria-label', 'Command Palette');
  paletteBtn.innerHTML = `<span>Cmd</span><kbd>Ctrl+K</kbd>`;
  paletteBtn.addEventListener('click', actions.onOpenPalette);

  const aiBtn = document.createElement('button');
  aiBtn.type = 'button';
  aiBtn.className = 'mi-btn mi-btn-primary mi-btn-hdr';
  aiBtn.innerHTML = `${ICON_SPARK}<span>${actions.onOpenAiModal ? 'AI / MCP' : 'AI Context'}</span>`;
  aiBtn.title = actions.onOpenAiModal
    ? 'Open AI & MCP Studio (Wizard, Context, BYOK)'
    : 'Copy AI Context for selected node (Ctrl+Shift+C)';
  aiBtn.addEventListener('click', () => {
    if (actions.onOpenAiModal) actions.onOpenAiModal();
    else actions.onCopyAiContext();
  });

  const rightSep = document.createElement('span');
  rightSep.className = 'mi-sep-v mi-hdr-hide-sm';

  const winSep = document.createElement('span');
  winSep.className = 'mi-sep-v';

  const minBtn = makeWinBtn('Minimize', ICON_WIN_MIN, actions.onMinimize);
  const maxBtn = makeWinBtn('Maximize', ICON_WIN_MAX, actions.onToggleMaximize);
  const closeBtn = makeWinBtn('Close', ICON_WIN_CLOSE, actions.onClose, 'is-close');

  right.append(historyGroup, rightSep, shuffleWrap, paletteBtn, aiBtn, winSep, minBtn, maxBtn, closeBtn);
  header.append(left, center, right);

  return {
    element: header,
    setTitle(title, dirty) {
      titleEl.textContent = title;
      dirtyDot.hidden = !dirty;
    },
    setModeBadge(_mode) {
      // Removed from header bar per UX direction; kept for interface compatibility.
    },
    setMaximized(maximized) {
      maxBtn.innerHTML = maximized ? ICON_WIN_RESTORE : ICON_WIN_MAX;
      maxBtn.title = maximized ? 'Restore' : 'Maximize';
      maxBtn.setAttribute('aria-label', maxBtn.title);
    },
    setWindowControlsVisible(visible) {
      header.classList.toggle('has-win-controls', visible);
      winSep.hidden = !visible;
      minBtn.hidden = !visible;
      maxBtn.hidden = !visible;
      closeBtn.hidden = !visible;
    },
    setToolsVisible(visible) {
      center.hidden = !visible;
    },
    setActiveTool(mode) {
      for (const [k, btn] of toolBtns) btn.classList.toggle('is-active', k === mode);
    },
    setActiveViewport(preset) {
      for (const [k, btn] of vpBtns) btn.classList.toggle('is-active', k === preset);
    },
    setUndoRedoState(canUndo, canRedo) {
      undoBtn.disabled = !canUndo;
      redoBtn.disabled = !canRedo;
    },
    setShuffleState(label, canPrev, canNext) {
      shuffleMeta.textContent = label;
      prevDeckBtn.disabled = !canPrev;
      nextDeckBtn.disabled = !canNext;
    },
    getShuffleLocks() {
      return { ...shuffleLocks };
    },
  };
}

function makeWinBtn(
  label: string,
  svg: string,
  onClick: () => void,
  extraClass = '',
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `mi-win-btn${extraClass ? ` ${extraClass}` : ''}`;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = svg;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

function buildDropdownMenu(label: string, entries: MenuEntry[]) {
  const wrap = document.createElement('div');
  wrap.className = 'mi-menu-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'mi-menu-trigger';
  trigger.textContent = label;
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');

  const menu = document.createElement('div');
  menu.className = 'mi-menu-popup';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;

  const close = () => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };

  for (const entry of entries) {
    if (entry.divider) {
      const div = document.createElement('div');
      div.className = 'mi-menu-divider';
      menu.append(div);
      continue;
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mi-menu-item';
    item.setAttribute('role', 'menuitem');
    item.innerHTML = `<span>${entry.label}</span>${entry.shortcut ? `<kbd>${entry.shortcut}</kbd>` : ''}`;
    item.addEventListener('click', () => {
      close();
      entry.action?.();
    });
    menu.append(item);
  }

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = menu.hidden;
    document.querySelectorAll('.mi-menu-popup').forEach((el) => ((el as HTMLElement).hidden = true));
    menu.hidden = !opening;
    trigger.setAttribute('aria-expanded', String(opening));
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target as Node)) close();
  });

  wrap.append(trigger, menu);
  return { wrap, close };
}
