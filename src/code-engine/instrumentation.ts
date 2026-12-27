/**
 * Zero-touch HTML preview instrumentation helper (zero Babel dependency).
 * Never persists `data-meinter-id` to disk — applied strictly in-memory for `srcdoc` previews.
 * For JSX/TSX instrumentation, import `./instrumentation-jsx.js` dynamically so Babel is lazy-loaded.
 */

import { applyRanges, scanHtmlOpenTags } from './html-patcher.js';
import { getFrameBridgeScript } from './frame-bridge-script.js';
import { OFFLINE_PREVIEW_CSS } from './templates.js';
import { formatSourceId, type TextRangeEdit } from './types.js';

const SKIP_HTML_TAGS = new Set([
  'html', 'head', 'meta', 'link', 'title', 'script', 'style', 'noscript', 'base', 'br', 'hr',
]);

export function escapeHtmlAttr(value: string): string {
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

const TAILWIND_BASE_STYLE = `@layer base{html,body{background:#09090b;color-scheme:dark;margin:0;font-family:'IBM Plex Sans Thai','Plus Jakarta Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased}button{cursor:pointer}}`;

/**
 * Builds a complete offline-safe HTML `srcdoc` string for Builder Mode preview.
 * When `tailwindRuntimeScript` is provided, injects Tailwind CSS v4 browser runtime
 * (with `@layer base` defaults so `@layer utilities` always wins specificity).
 */
export function buildHtmlSrcDoc(
  htmlSource: string,
  filePath: string,
  nonce: string,
  tailwindRuntimeScript?: string,
): string {
  const instrumented = instrumentHtml(htmlSource, filePath);
  const styleTag = tailwindRuntimeScript
    ? `<style data-meinter-preview>${TAILWIND_BASE_STYLE}</style>\n<script data-meinter-tw>${tailwindRuntimeScript.replace(/<\/script/gi, '<\\/script')}</script>`
    : `<style data-meinter-preview>html,body{background:#09090b;color-scheme:dark}\n${OFFLINE_PREVIEW_CSS}</style>`;
  const bridgeTag = `<script data-meinter-bridge>${getFrameBridgeScript(nonce)}</script>`;

  let doc = instrumented;
  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, () => `${styleTag}\n</head>`);
  } else {
    doc = `${styleTag}\n${doc}`;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, () => `${bridgeTag}\n</body>`);
  } else {
    doc = `${doc}\n${bridgeTag}`;
  }
  return doc;
}
