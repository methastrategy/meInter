import { describe, expect, it } from 'vitest';
import { filterPaletteCommands, type PaletteCommand } from '../src/ui/command-palette.js';

const noop = () => {};

const SAMPLE_COMMANDS: PaletteCommand[] = [
  { id: 'fit', label: 'Zoom to Fit Page', group: 'View', shortcut: 'Shift+1', run: noop },
  { id: 'sel', label: 'Zoom to Selection', group: 'View', shortcut: 'Shift+2', run: noop },
  { id: 'mob', label: 'Insert Artboard: Mobile (390×844)', group: 'Artboards', keywords: 'ios phone', run: noop },
  { id: 'exp', label: 'Export (SVG / PNG / HTML / Tailwind)…', group: 'Export', shortcut: 'Ctrl+Shift+E', run: noop },
  { id: 'comp', label: 'Create Component Master from Selection', group: 'Components', run: noop },
];

describe('command-palette', () => {
  it('returns all commands when query is empty', () => {
    expect(filterPaletteCommands(SAMPLE_COMMANDS, '')).toHaveLength(SAMPLE_COMMANDS.length);
    expect(filterPaletteCommands(SAMPLE_COMMANDS, '   ')).toHaveLength(SAMPLE_COMMANDS.length);
  });

  it('ranks direct prefix matches and searches keywords & groups', () => {
    const zoom = filterPaletteCommands(SAMPLE_COMMANDS, 'zoom');
    expect(zoom.map((c) => c.id)).toEqual(['fit', 'sel']);

    const ios = filterPaletteCommands(SAMPLE_COMMANDS, 'ios');
    expect(ios.map((c) => c.id)).toEqual(['mob']);

    const tailwind = filterPaletteCommands(SAMPLE_COMMANDS, 'tailwind');
    expect(tailwind.map((c) => c.id)).toEqual(['exp']);
  });

  it('supports ordered subsequence fuzzy matching', () => {
    const matches = filterPaletteCommands(SAMPLE_COMMANDS, 'zfp');
    expect(matches.map((c) => c.id)).toContain('fit');
  });
});
