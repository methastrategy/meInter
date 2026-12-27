import { describe, expect, it } from 'vitest';
import {
  computeStageScale,
  DESKTOP_HEIGHT,
  DESKTOP_WIDTH,
  formatTaskbarClock,
  isDesktopSimEnabled,
  TASKBAR_HEIGHT,
  WORK_HEIGHT,
} from '../src/ui/desktop-stage.js';
import { clamp } from '../src/ui/window-chrome.js';

describe('desktop-stage', () => {
  it('locks virtual monitor work height to 1080 - taskbar', () => {
    expect(DESKTOP_WIDTH).toBe(1920);
    expect(DESKTOP_HEIGHT).toBe(1080);
    expect(WORK_HEIGHT).toBe(DESKTOP_HEIGHT - TASKBAR_HEIGHT);
  });

  it('computes responsive stage scale clamped to [0.15, 1]', () => {
    expect(computeStageScale(1920, 1080)).toBe(1);
    expect(computeStageScale(3840, 2160)).toBe(1);
    expect(computeStageScale(960, 540)).toBeCloseTo(0.5, 4);
    expect(computeStageScale(1920, 540)).toBeCloseTo(0.5, 4);
    expect(computeStageScale(100, 100)).toBeCloseTo(0.15, 4);
    expect(computeStageScale(Number.NaN, 0)).toBe(1);
  });

  it('formats taskbar clock cleanly with padded HH:mm', () => {
    const sample = new Date(2026, 11, 26, 3, 7);
    expect(formatTaskbarClock(sample)).toEqual({ time: '03:07', date: '26/12/2026' });
  });

  it('clamps window coordinates safely', () => {
    expect(clamp(-10, 0, 100)).toBe(0);
    expect(clamp(150, 0, 100)).toBe(100);
    expect(clamp(42, 0, 100)).toBe(42);
  });

  it('keeps virtual desktop simulation opt-in via ?desktop-sim=1 (off by default)', () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { location: { search: '' } };
    try {
      expect(isDesktopSimEnabled()).toBe(false);
      expect(isDesktopSimEnabled('?desktop-sim=0')).toBe(false);
      expect(isDesktopSimEnabled('?foo=bar&desktop-sim=1')).toBe(true);
    } finally {
      if (origWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = origWindow;
    }
  });
});
