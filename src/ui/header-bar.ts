/**
 * Unified 40px Frameless Studio Header Bar (`decorations: false`).
 * Displays meInter mark, File/Edit menus, document title & dirty dot,
 * centered tool pill bar (Canvas view), command palette trigger, Export CTA, and native window controls.
 */

import type { CanvasTool } from '../canvas/canvas-controller.js';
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

export interface HeaderBarActions {
  fileMenu: MenuEntry[];
  editMenu: MenuEntry[];
  onToolSelect: (tool: CanvasTool) => void;
  onToggleAutoLayout: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenPalette: () => void;
  onToggleTheme: () => void;
  onExport: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
}

export interface HeaderBarHandle {
  element: HTMLElement;
  setTitle: (title: string, dirty: boolean) => void;
  setMaximized: (maximized: boolean) => void;
  setToolsVisible: (visible: boolean) => void;
  setToolActive: (toolId: string, active: boolean) => void;
  setToolDisabled: (toolId: string, disabled: boolean) => void;
  setThemeLabel: (theme: 'dark' | 'light') => void;
}

const TOOL_ITEMS: ReadonlyArray<{ id: CanvasTool; label: string; key: string }> = [
  { id: 'select', label: 'Select', key: 'V' },
  { id: 'frame', label: 'Frame', key: 'F' },
  { id: 'rect', label: 'Rect', key: 'R' },
  { id: 'ellipse', label: 'Ellipse', key: 'O' },
  { id: 'text', label: 'Text', key: 'T' },
  { id: 'image', label: 'Image', key: 'I' },
];

export function createHeaderBar(actions: HeaderBarActions): HeaderBarHandle {
  const header = document.createElement('header');
  header.className = 'mi-header';
  header.setAttribute('data-tauri-drag-region', 'true');

  // Left: Brand + Menus + Title
  const left = document.createElement('div');
  left.className = 'mi-header-left';
  left.setAttribute('data-tauri-drag-region', 'true');

  const brand = document.createElement('span');
  brand.className = 'mi-brand';
  brand.setAttribute('data-tauri-drag-region', 'true');
  brand.innerHTML = `<span class="mi-brand-mark">m</span><span>meInter</span>`;

  const fileMenu = buildDropdownMenu('File', actions.fileMenu);
  const editMenu = buildDropdownMenu('Edit', actions.editMenu);

  const sep = document.createElement('span');
  sep.className = 'mi-sep-v';

  const titleEl = document.createElement('span');
  titleEl.className = 'mi-proj-title';
  titleEl.setAttribute('data-tauri-drag-region', 'true');
  titleEl.textContent = 'Untitled.meinter';

  const dirtyDot = document.createElement('span');
  dirtyDot.className = 'mi-dirty-dot';
  dirtyDot.title = 'Unsaved changes';
  dirtyDot.hidden = true;

  left.append(brand, fileMenu.wrap, editMenu.wrap, sep, titleEl, dirtyDot);

  // Center: Tool Pill Bar
  const center = document.createElement('nav');
  center.className = 'mi-header-center';
  center.setAttribute('aria-label', 'Canvas tools');

  const toolButtons = new Map<string, HTMLButtonElement>();
  for (const item of TOOL_ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mi-btn-tool${item.id === 'select' ? ' is-active' : ''}`;
    btn.dataset.toolId = item.id;
    btn.innerHTML = `<span>${item.label}</span><kbd>${item.key}</kbd>`;
    btn.addEventListener('click', () => actions.onToolSelect(item.id));
    toolButtons.set(item.id, btn);
    center.append(btn);
  }

  const autoLayoutBtn = document.createElement('button');
  autoLayoutBtn.type = 'button';
  autoLayoutBtn.className = 'mi-btn-tool';
  autoLayoutBtn.dataset.toolId = 'autolayout';
  autoLayoutBtn.disabled = true;
  autoLayoutBtn.innerHTML = `<span>Auto-Layout</span><kbd>A</kbd>`;
  autoLayoutBtn.addEventListener('click', () => actions.onToggleAutoLayout());
  toolButtons.set('autolayout', autoLayoutBtn);
  center.append(autoLayoutBtn);

  // Right: Actions + Window controls
  const right = document.createElement('div');
  right.className = 'mi-header-right';

  const undoBtn = makeHeaderBtn('↶', 'mi-btn mi-btn-ghost mi-btn-sm', 'Undo (Ctrl+Z)', actions.onUndo);
  const redoBtn = makeHeaderBtn('↷', 'mi-btn mi-btn-ghost mi-btn-sm', 'Redo (Ctrl+Shift+Z)', actions.onRedo);

  const cmdBtn = document.createElement('button');
  cmdBtn.type = 'button';
  cmdBtn.className = 'mi-cmd-trigger';
  cmdBtn.title = 'Open Command Palette (Ctrl+K)';
  cmdBtn.innerHTML = `<span>Commands</span><kbd>Ctrl+K</kbd>`;
  cmdBtn.addEventListener('click', actions.onOpenPalette);

  const themeBtn = makeHeaderBtn('Dark', 'mi-btn mi-btn-sm', 'Toggle canvas background theme', actions.onToggleTheme);
  const exportBtn = makeHeaderBtn('Export', 'mi-btn mi-btn-chalk mi-btn-sm', 'Export SVG / PNG / HTML / Tailwind (Ctrl+Shift+E)', actions.onExport);

  const winCtrls = document.createElement('div');
  winCtrls.className = 'mi-win-controls';
  winCtrls.setAttribute('role', 'group');
  winCtrls.setAttribute('aria-label', 'Window controls');

  const minBtn = makeWinBtn(ICON_WIN_MIN, 'Minimize', '', actions.onMinimize);
  const maxBtn = makeWinBtn(ICON_WIN_RESTORE, 'Restore window', '', actions.onToggleMaximize);
  const closeBtn = makeWinBtn(ICON_WIN_CLOSE, 'Close', 'is-close', actions.onClose);
  winCtrls.append(minBtn, maxBtn, closeBtn);

  right.append(undoBtn, redoBtn, cmdBtn, themeBtn, exportBtn, winCtrls);
  header.append(left, center, right);

  // Close open menus on outside click / Escape
  const closeMenus = () => {
    fileMenu.close();
    editMenu.close();
  };
  document.addEventListener('pointerdown', (ev) => {
    if (!(ev.target instanceof Node) || (!fileMenu.wrap.contains(ev.target) && !editMenu.wrap.contains(ev.target))) {
      closeMenus();
    }
  });
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') closeMenus();
  });

  return {
    element: header,
    setTitle(title, dirty) {
      titleEl.textContent = title;
      dirtyDot.hidden = !dirty;
    },
    setMaximized(maximized) {
      maxBtn.innerHTML = maximized ? ICON_WIN_RESTORE : ICON_WIN_MAX;
      maxBtn.title = maximized ? 'Restore window' : 'Maximize window';
      maxBtn.setAttribute('aria-label', maxBtn.title);
      maxBtn.setAttribute('aria-pressed', String(maximized));
    },
    setToolsVisible(visible) {
      center.classList.toggle('is-hidden', !visible);
    },
    setToolActive(toolId, active) {
      const btn = toolButtons.get(toolId);
      if (!btn) return;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    },
    setToolDisabled(toolId, disabled) {
      const btn = toolButtons.get(toolId);
      if (btn) btn.disabled = disabled;
    },
    setThemeLabel(theme) {
      themeBtn.textContent = theme === 'dark' ? 'Dark' : 'Light';
    },
  };
}

function makeHeaderBtn(label: string, className: string, title: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.addEventListener('click', onClick);
  return btn;
}

function makeWinBtn(svg: string, title: string, extraClass: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `mi-win-btn${extraClass ? ` ${extraClass}` : ''}`;
  btn.innerHTML = svg;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.addEventListener('click', onClick);
  return btn;
}

function buildDropdownMenu(label: string, entries: MenuEntry[]) {
  const wrap = document.createElement('div');
  wrap.className = 'mi-menu-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'mi-btn mi-btn-ghost mi-btn-sm';
  trigger.textContent = label;
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');

  const popover = document.createElement('div');
  popover.className = 'mi-menu-popover';
  popover.setAttribute('role', 'menu');
  popover.hidden = true;

  const close = () => {
    popover.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };

  for (const entry of entries) {
    if (entry.divider) {
      const div = document.createElement('div');
      div.className = 'mi-menu-divider';
      popover.append(div);
      continue;
    }
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mi-menu-item';
    item.setAttribute('role', 'menuitem');
    const lbl = document.createElement('span');
    lbl.textContent = entry.label;
    item.append(lbl);
    if (entry.shortcut) {
      const kbd = document.createElement('kbd');
      kbd.textContent = entry.shortcut;
      item.append(kbd);
    }
    item.addEventListener('click', () => {
      close();
      entry.action?.();
    });
    popover.append(item);
  }

  trigger.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const open = popover.hidden;
    popover.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  });

  wrap.append(trigger, popover);
  return { wrap, close };
}
