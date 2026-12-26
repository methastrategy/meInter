/**
 * AI Context Bridge — packages selected UI node metadata, computed styles,
 * source snippet, and latest diff into a compact Markdown handoff prompt.
 */

import type { AiContextPayload, SelectedNodeInfo } from './types.js';

export function buildAiContext(
  node: SelectedNodeInfo,
  diff?: string,
): AiContextPayload {
  return {
    file: node.loc.file,
    line: node.loc.line,
    col: node.loc.col,
    tag: node.tag,
    parentContext: `<${node.parentTag}> (display: ${node.parentDisplay})`,
    className: node.className,
    classMode: node.classMode,
    computedStyles: { ...node.computedStyles },
    snippet: node.outerHtmlSnippet,
    diff: diff?.trim() ? diff.trim() : undefined,
  };
}

export function formatAiContextMarkdown(payload: AiContextPayload): string {
  const styleEntries = Object.entries(payload.computedStyles)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => `  - ${key}: \`${value}\``)
    .join('\n');

  const lines = [
    `## meInter UI Context — \`<${payload.tag}>\``,
    `- **Source:** \`${payload.file}:${payload.line}:${payload.col}\``,
    `- **Parent:** \`${payload.parentContext}\``,
    `- **Class Mode:** \`${payload.classMode}\``,
    `- **Classes:** \`${payload.className || '(none)'}\``,
  ];

  if (styleEntries) {
    lines.push('- **Computed Styles:**', styleEntries);
  }

  lines.push('', '### Selected Snippet', '```html', payload.snippet, '```');

  if (payload.diff) {
    lines.push('', '### Latest Diff', '```diff', payload.diff, '```');
  }

  return lines.join('\n');
}
