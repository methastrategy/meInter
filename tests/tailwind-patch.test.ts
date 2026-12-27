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

  it('scopes responsive breakpoint updates without overwriting mobile base classes', () => {
    const baseUpdate = classUpdateForControl('fontSize', 'text-xl', '');
    expect(mergeClasses('text-lg md:text-3xl font-bold', baseUpdate.add, baseUpdate.remove)).toBe(
      'md:text-3xl font-bold text-xl',
    );

    const mdUpdate = classUpdateForControl('fontSize', 'text-5xl', 'md:');
    expect(mergeClasses('text-lg md:text-3xl lg:text-6xl', mdUpdate.add, mdUpdate.remove)).toBe(
      'text-lg lg:text-6xl md:text-5xl',
    );

    const mdParsed = extractClassTokens('p-4 md:p-8 flex md:grid font-sans md:tracking-normal', 'md:');
    expect(mdParsed.padding).toEqual({ top: '8', right: '8', bottom: '8', left: '8' });
    expect(mdParsed.display).toBe('grid');
    expect(mdParsed.tracking).toBe('tracking-normal');
  });

  it('handles margin, shadow, border, leading, tracking, and tabular-nums tokens', () => {
    const parsed = extractClassTokens('mt-4 mb-2 border-2 border-zinc-700 shadow-lg leading-relaxed tracking-normal tabular-nums font-mono');
    expect(parsed.margin.top).toBe('4');
    expect(parsed.margin.bottom).toBe('2');
    expect(parsed.borderWidth).toBe('border-2');
    expect(parsed.borderColor).toBe('border-zinc-700');
    expect(parsed.shadow).toBe('shadow-lg');
    expect(parsed.leading).toBe('leading-relaxed');
    expect(parsed.tracking).toBe('tracking-normal');
    expect(parsed.tabularNums).toBe(true);
    expect(parsed.fontFamily).toBe('font-mono');
  });
});
