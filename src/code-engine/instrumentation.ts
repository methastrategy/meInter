/**
 * Zero-touch dev/preview instrumentation helpers.
 * Never persists `data-meinter-id` to disk — applied strictly in-memory when building
 * `srcdoc` previews or proxying dev server responses.
 */

import { parse, type ParserPlugin } from '@babel/parser';
import traverseImport from '@babel/traverse';
import { applyRanges, inspectJsxClassMode, scanHtmlOpenTags } from './ast-patcher.js';
import { getFrameBridgeScript } from './frame-bridge-script.js';
import { OFFLINE_PREVIEW_CSS } from './templates.js';
import { formatSourceId, type TextRangeEdit } from './types.js';

type TraverseFn = typeof traverseImport;
const traverse: TraverseFn =
  typeof traverseImport === 'function'
    ? traverseImport
    : (traverseImport as unknown as { default: TraverseFn }).default;

const SKIP_HTML_TAGS = new Set([
  'html', 'head', 'meta', 'link', 'title', 'script', 'style', 'noscript', 'base', 'br', 'hr',
]);

function escapeHtmlAttr(value: string): string {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;',
  );
}

/**
 * Injects `data-meinter-id="file:line:col"` onto HTML elements in memory.
 */
export function instrumentHtml(source: string, filePath: string): string {
  const tags = scanHtmlOpenTags(source);
  const edits: TextRangeEdit[] = [];

  for (const t of tags) {
    if (SKIP_HTML_TAGS.has(t.tag)) continue;
    const tagText = source.slice(t.openStart, t.openEnd);
    if (/\bdata-meinter-id\s*=/.test(tagText)) continue;
    const id = formatSourceId(filePath, t.line, t.col);
    const insertAt = t.selfClosing && source.slice(t.openEnd - 2, t.openEnd) === '/>'
      ? t.openEnd - 2
      : t.openEnd - 1;
    edits.push({ start: insertAt, end: insertAt, text: ` data-meinter-id="${escapeHtmlAttr(id)}"` });
  }

  return applyRanges(source, edits);
}

/**
 * Injects `data-meinter-id="file:line:col"` onto JSXOpeningElements in memory.
 * Skips Fragments and existing instrumented elements.
 */
export function instrumentJsxModule(source: string, filePath: string): string {
  const plugins: ParserPlugin[] = ['jsx'];
  if (!filePath.toLowerCase().endsWith('.jsx')) plugins.push('typescript');
  const ast = parse(source, { sourceType: 'module', plugins, ranges: true });
  const edits: TextRangeEdit[] = [];

  traverse(ast, {
    JSXOpeningElement(path) {
      const nameNode = path.node.name;
      if (nameNode.end == null || !path.node.loc?.start) return;
      const rawName = source.slice(nameNode.start ?? 0, nameNode.end);
      if (rawName === 'Fragment' || rawName === 'React.Fragment') return;
      const hasAttr = path.node.attributes.some(
        (a) => a.type === 'JSXAttribute' && a.name?.name === 'data-meinter-id',
      );
      if (hasAttr) return;
      const id = formatSourceId(filePath, path.node.loc.start.line, path.node.loc.start.column + 1);
      edits.push({ start: nameNode.end, end: nameNode.end, text: ` data-meinter-id="${escapeHtmlAttr(id)}"` });
    },
  });

  return applyRanges(source, edits);
}

/**
 * Builds a complete offline-safe HTML `srcdoc` string for Builder Mode preview.
 */
export function buildHtmlSrcDoc(htmlSource: string, filePath: string, nonce: string): string {
  const instrumented = instrumentHtml(htmlSource, filePath);
  const styleTag = `<style data-meinter-preview>${OFFLINE_PREVIEW_CSS}</style>`;
  const bridgeTag = `<script data-meinter-bridge>${getFrameBridgeScript(nonce)}</script>`;

  let doc = instrumented;
  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, `${styleTag}\n</head>`);
  } else {
    doc = `${styleTag}\n${doc}`;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `${bridgeTag}\n</body>`);
  } else {
    doc = `${doc}\n${bridgeTag}`;
  }
  return doc;
}

/**
 * Lightweight static JSX preview renderer for React starter components in offline Web VFS mode.
 * Maps every rendered element's `data-meinter-id` back to its EXACT `.tsx` line:col so editing
 * inside the browser preview patches the real `src/App.tsx` file seamlessly.
 */
export function buildReactVfsSrcDoc(tsxSource: string, filePath: string, nonce: string): string {
  const plugins: ParserPlugin[] = ['jsx'];
  if (!filePath.toLowerCase().endsWith('.jsx')) plugins.push('typescript');

  let markup = '';
  try {
    const ast = parse(tsxSource, { sourceType: 'module', plugins, ranges: true });
    let rootJsxStart: number | null = null;
    let rootJsxEnd: number | null = null;

    traverse(ast, {
      ReturnStatement(path) {
        const arg = path.node.argument;
        if (arg && (arg.type === 'JSXElement' || arg.type === 'JSXFragment') && arg.start != null && arg.end != null) {
          rootJsxStart = arg.start;
          rootJsxEnd = arg.end;
          path.stop();
        }
      },
    });

    if (rootJsxStart !== null && rootJsxEnd !== null) {
      const edits: TextRangeEdit[] = [];
      traverse(ast, {
        JSXOpeningElement(path) {
          if (path.node.start == null || path.node.end == null || path.node.name.end == null) return;
          if (path.node.start < rootJsxStart! || path.node.end > rootJsxEnd!) return;
          const loc = path.node.loc?.start;
          if (!loc) return;
          const id = formatSourceId(filePath, loc.line, loc.column + 1);
          const cmode = inspectJsxClassMode(tsxSource, filePath, loc.line, loc.column + 1);
          edits.push({
            start: path.node.name.end,
            end: path.node.name.end,
            text: ` data-meinter-id="${escapeHtmlAttr(id)}" data-meinter-cmode="${cmode}"`,
          });
          for (const attr of path.node.attributes) {
            if (
              attr.type === 'JSXAttribute' &&
              attr.name?.name === 'className' &&
              attr.name.start != null &&
              attr.name.end != null
            ) {
              edits.push({ start: attr.name.start, end: attr.name.end, text: 'class' });
            }
          }
        },
      });
      const transformed = applyRanges(tsxSource, edits);
      const delta = transformed.length - tsxSource.length;
      markup = transformed.slice(rootJsxStart, rootJsxEnd + delta);
    }
  } catch {
    markup = `<pre class="p-6 text-rose-400 text-sm">Failed to parse ${escapeHtmlAttr(filePath)}</pre>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style data-meinter-preview>${OFFLINE_PREVIEW_CSS}</style>
</head>
<body class="bg-zinc-950 text-zinc-100">
${markup}
<script data-meinter-bridge>${getFrameBridgeScript(nonce)}</script>
</body>
</html>`;
}
