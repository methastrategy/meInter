import { describe, expect, it } from 'vitest';
import { buildAiContext, formatAiContextMarkdown } from '../src/code-engine/ai-context.js';
import type { SelectedNodeInfo } from '../src/code-engine/types.js';

describe('ai-context', () => {
  it('formats a compact high-signal Markdown handoff prompt', () => {
    const node: SelectedNodeInfo = {
      id: 'src/App.tsx:10:5',
      tag: 'button',
      text: 'Start',
      loc: { file: 'src/App.tsx', line: 10, col: 5 },
      className: 'px-4 py-2 bg-lime-400',
      classMode: 'static',
      computedStyles: { display: 'inline-flex', paddingTop: '8px' },
      rect: { x: 10, y: 20, width: 100, height: 36 },
      parentTag: 'div',
      parentDisplay: 'flex',
      outerHtmlSnippet: '<button class="px-4 py-2 bg-lime-400">Start</button>',
      childrenCount: 0,
      hasTextOnly: true,
    };
    const md = formatAiContextMarkdown(buildAiContext(node, '-px-2\n+px-4'));
    expect(md).toContain('`src/App.tsx:10:5`');
    expect(md).toContain('`<div> (display: flex)`');
    expect(md).toContain('`px-4 py-2 bg-lime-400`');
    expect(md).toContain('```diff');
    expect(md).toContain('+px-4');
  });
});
