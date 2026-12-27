import { describe, expect, it } from 'vitest';
import { clampDrawerHeight, DRAWER_MAX_HEIGHT, DRAWER_MIN_HEIGHT } from '../src/editor/code-drawer.js';
import {
  clampPane,
  DEFAULT_PANE_LAYOUT,
  LAYOUT_STORAGE_KEY,
  LEFT_MAX,
  LEFT_MIN,
  loadPaneLayout,
  RIGHT_MAX,
  RIGHT_MIN,
  savePaneLayout,
} from '../src/ui/pane-resizers.js';

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('pane-resizers', () => {
  it('returns defaults when storage is empty or malformed', () => {
    expect(loadPaneLayout(memoryStorage())).toEqual(DEFAULT_PANE_LAYOUT);
    expect(loadPaneLayout(memoryStorage({ [LAYOUT_STORAGE_KEY]: '{bad json' }))).toEqual(DEFAULT_PANE_LAYOUT);
    expect(loadPaneLayout(memoryStorage({ [LAYOUT_STORAGE_KEY]: '[]' }))).toEqual(DEFAULT_PANE_LAYOUT);
  });

  it('persists and clamps dock widths within bounds', () => {
    const storage = memoryStorage();
    savePaneLayout(
      { leftDockWidth: 310, rightDockWidth: 360, leftCollapsed: true, rightCollapsed: false },
      storage,
    );
    expect(loadPaneLayout(storage)).toEqual({
      leftDockWidth: 310,
      rightDockWidth: 360,
      leftCollapsed: true,
      rightCollapsed: false,
    });

    const outOfRange = memoryStorage({
      [LAYOUT_STORAGE_KEY]: JSON.stringify({ leftDockWidth: 999, rightDockWidth: 10 }),
    });
    expect(loadPaneLayout(outOfRange).leftDockWidth).toBe(LEFT_MAX);
    expect(loadPaneLayout(outOfRange).rightDockWidth).toBe(RIGHT_MIN);
    expect(clampPane(50, LEFT_MIN, LEFT_MAX)).toBe(LEFT_MIN);
    expect(clampPane(900, RIGHT_MIN, RIGHT_MAX)).toBe(RIGHT_MAX);
    expect(clampDrawerHeight(10)).toBe(DRAWER_MIN_HEIGHT);
    expect(clampDrawerHeight(999)).toBe(DRAWER_MAX_HEIGHT);
    expect(clampDrawerHeight(260)).toBe(260);
  });
});
