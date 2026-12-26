import { describe, expect, it } from 'vitest';
import { classUpdateForControl, extractClassTokens, mergeClasses } from '../src/code-engine/tailwind-patch.js';

describe('tailwind-patch', () => {
  it('replaces conflicting padding and background utilities cleanly', () => {
    expect(mergeClasses('flex p-2 bg-zinc-900 rounded-md', ['p-6', 'bg-lime-400'])).toBe(
      'flex rounded-md p-6 bg-lime-400',
    );
  });

  it('preserves unrelated custom classes and removes matching rules', () => {
    const update = classUpdateForControl('p', '8');
    expect(mergeClasses('my-custom px-4 py-2 text-white', update.add, update.remove)).toBe(
      'my-custom text-white p-8',
    );
  });

  it('extracts parsed properties accurately for inspector controls', () => {
    const parsed = extractClassTokens('flex flex-col items-center justify-between gap-4 w-full p-6 text-2xl font-bold text-white bg-zinc-900 rounded-xl');
    expect(parsed.display).toBe('flex');
    expect(parsed.flexDirection).toBe('col');
    expect(parsed.alignItems).toBe('items-center');
    expect(parsed.justifyContent).toBe('justify-between');
    expect(parsed.gap).toBe('gap-4');
    expect(parsed.widthMode).toBe('fill');
    expect(parsed.padding).toEqual({ top: '6', right: '6', bottom: '6', left: '6' });
    expect(parsed.fontSize).toBe('text-2xl');
    expect(parsed.fontWeight).toBe('font-bold');
    expect(parsed.bgColor).toBe('bg-zinc-900');
    expect(parsed.radius).toBe('rounded-xl');
  });
});
