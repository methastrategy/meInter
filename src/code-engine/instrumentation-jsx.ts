/**
 * Lazy-loaded JSX/TSX instrumentation for offline React VFS previews.
 * Separated from `instrumentation.ts` so `@babel/*` stays out of the initial web bundle.
 */

import { parse, type ParserPlugin } from '@babel/parser';
import traverseImport from '@babel/traverse';
import { applyRanges, inspectJsxClassMode } from './ast-patcher.js';
import { getFrameBridgeScript } from './frame-bridge-script.js';
import { escapeHtmlAttr } from './instrumentation.js';
import { OFFLINE_PREVIEW_CSS } from './templates.js';
import { formatSourceId, type TextRangeEdit } from './types.js';

type TraverseFn = typeof traverseImport;
const traverse: TraverseFn =
  typeof traverseImport === 'function'
    ? traverseImport
    : (traverseImport as unknown as { default: TraverseFn }).default;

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
 * Lightweight static JSX preview renderer for React starter components in offline Web VFS mode.
 * Maps every rendered element's `data-meinter-id` back to its EXACT `.tsx` line:col so editing
 * inside the browser preview patches the real `src/App.tsx` file seamlessly.
 */
export function buildReactVfsSrcDoc(
  tsxSource: string,
  filePath: string,
  nonce: string,
  tailwindRuntimeScript?: string,
): string {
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

  const styleBlock = tailwindRuntimeScript
    ? `<style data-meinter-preview>@layer base{html,body{background:#09090b;color-scheme:dark;margin:0;font-family:'IBM Plex Sans Thai','Plus Jakarta Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased}button{cursor:pointer}}</style>\n  <script data-meinter-tw>${tailwindRuntimeScript.replace(/<\/script/gi, '<\\/script')}</script>`
    : `<style data-meinter-preview>html,body{background:#09090b;color-scheme:dark}\n${OFFLINE_PREVIEW_CSS}</style>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${styleBlock}
</head>
<body class="bg-zinc-950 text-zinc-100">
${markup}
<script data-meinter-bridge>${getFrameBridgeScript(nonce)}</script>
</body>
</html>`;
}
