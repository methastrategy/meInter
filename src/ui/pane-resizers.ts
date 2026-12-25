/**
 * Full-edge horizontal drag resizers for Left (Layers) & Right (Inspector/Tokens) docks.
 * Persists user widths in localStorage (`meinter.layout.v1`) and respects virtual stage scale.
 */

import { getStageScale } from './desktop-stage.js';

export interface PaneLayoutPrefs {
  leftDockWidth: number;
  rightDockWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

export const LAYOUT_STORAGE_KEY = 'meinter.layout.v1';

export const LEFT_MIN = 180;
export const LEFT_MAX = 420;
export const RIGHT_MIN = 220;
export const RIGHT_MAX = 460;

export const DEFAULT_PANE_LAYOUT: Readonly<PaneLayoutPrefs> = {
  leftDockWidth: 236,
  rightDockWidth: 284,
  leftCollapsed: false,
  rightCollapsed: false,
};

export function clampPane(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function loadPaneLayout(storage: Pick<Storage, 'getItem'> | null = safeStorage()): PaneLayoutPrefs {
  const prefs: PaneLayoutPrefs = { ...DEFAULT_PANE_LAYOUT };
  if (!storage) return prefs;
  try {
    const raw = storage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return prefs;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return prefs;
    if (typeof parsed.leftDockWidth === 'number' && Number.isFinite(parsed.leftDockWidth)) {
      prefs.leftDockWidth = clampPane(Math.round(parsed.leftDockWidth), LEFT_MIN, LEFT_MAX);
    }
    if (typeof parsed.rightDockWidth === 'number' && Number.isFinite(parsed.rightDockWidth)) {
      prefs.rightDockWidth = clampPane(Math.round(parsed.rightDockWidth), RIGHT_MIN, RIGHT_MAX);
    }
    if (typeof parsed.leftCollapsed === 'boolean') prefs.leftCollapsed = parsed.leftCollapsed;
    if (typeof parsed.rightCollapsed === 'boolean') prefs.rightCollapsed = parsed.rightCollapsed;
  } catch {
    /* ignore invalid layout storage */
  }
  return prefs;
}

export function savePaneLayout(
  prefs: PaneLayoutPrefs,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore quota or disabled storage */
  }
}

export function applyPaneLayoutVars(root: HTMLElement | null, prefs: PaneLayoutPrefs): void {
  if (!root) return;
  root.style.setProperty('--left-dock-w', `${clampPane(prefs.leftDockWidth, LEFT_MIN, LEFT_MAX)}px`);
  root.style.setProperty('--right-dock-w', `${clampPane(prefs.rightDockWidth, RIGHT_MIN, RIGHT_MAX)}px`);
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function attachDockResizer(opts: {
  handle: HTMLElement;
  shell: HTMLElement;
  side: 'left' | 'right';
  prefs: PaneLayoutPrefs;
  onResize?: () => void;
}): () => void {
  const { handle, shell, side, prefs, onResize } = opts;

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const startX = ev.clientX;
    const startWidth = side === 'left' ? prefs.leftDockWidth : prefs.rightDockWidth;
    const min = side === 'left' ? LEFT_MIN : RIGHT_MIN;
    const max = side === 'left' ? LEFT_MAX : RIGHT_MAX;
    const pointerId = ev.pointerId;
    handle.classList.add('is-dragging');
    handle.setPointerCapture?.(pointerId);

    const onMove = (moveEv: PointerEvent) => {
      const scale = getStageScale(shell);
      const dx = (moveEv.clientX - startX) / scale;
      const next = clampPane(Math.round(side === 'left' ? startWidth + dx : startWidth - dx), min, max);
      if (side === 'left') prefs.leftDockWidth = next;
      else prefs.rightDockWidth = next;
      applyPaneLayoutVars(shell, prefs);
      onResize?.();
    };

    const onUp = () => {
      handle.classList.remove('is-dragging');
      try { handle.releasePointerCapture?.(pointerId); } catch { /* ignore */ }
      savePaneLayout(prefs);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const onDblClick = () => {
    if (side === 'left') prefs.leftDockWidth = DEFAULT_PANE_LAYOUT.leftDockWidth;
    else prefs.rightDockWidth = DEFAULT_PANE_LAYOUT.rightDockWidth;
    applyPaneLayoutVars(shell, prefs);
    savePaneLayout(prefs);
    onResize?.();
  };

  handle.addEventListener('pointerdown', onPointerDown);
  handle.addEventListener('dblclick', onDblClick);
  return () => {
    handle.removeEventListener('pointerdown', onPointerDown);
    handle.removeEventListener('dblclick', onDblClick);
  };
}
