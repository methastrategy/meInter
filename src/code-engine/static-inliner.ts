/**
 * Zero-dependency Multi-File Static Asset & CSS Inliner.
 * Bundles relative local `<link rel="stylesheet">`, `<img src="...">`, and CSS `url(...)`
 * strictly in memory for sandboxed `srcdoc` previews (never mutates files on disk).
 */

export const MAX_INLINE_ASSET_BYTES = 4 * 1024 * 1024; // 4 MB per asset
export const MAX_INLINE_TOTAL_BYTES = 16 * 1024 * 1024; // 16 MB total

export interface InlineSkipRecord {
  ref: string;
  reason: 'blocked' | 'missing' | 'size-cap' | 'total-cap' | 'unsupported';
}

export interface InlineHtmlResult {
  html: string;
  inlinedCss: string[];
  inlinedAssets: string[];
  skipped: InlineSkipRecord[];
  totalBytes: number;
  capped: boolean;
}

export interface InlinedAssetPayload {
  dataUrl: string;
  size: number;
}

export interface StaticInlinerOptions {
  html: string;
  entryFile: string;
  readText: (path: string) => Promise<string | null> | string | null;
  readDataUrl?: (path: string) => Promise<InlinedAssetPayload | null> | InlinedAssetPayload | null;
  maxAssetBytes?: number;
  maxTotalBytes?: number;
}

const BLOCKED_SCHEME_RE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/;
const DRIVE_LETTER_RE = /^[a-zA-Z]:[\\/]/;

const MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  avif: 'image/avif',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  css: 'text/css',
};

export function guessMimeType(filePath: string): string {
  const clean = filePath.split(/[?#]/)[0];
  const ext = clean.split('.').pop()?.toLowerCase() ?? '';
  return MIME_MAP[ext] ?? 'application/octet-stream';
}

export function encodeBytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function escapeAttr(val: string): string {
  return val.replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;',
  );
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).byteLength;
  return Buffer.byteLength(text, 'utf8');
}

function dirOf(filePath: string): string {
  const norm = filePath.replace(/\\/g, '/').replace(/^\.?\//, '');
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

/**
 * Resolves a relative asset/stylesheet reference against `baseFile` strictly inside
 * the workspace root. Returns `null` for absolute URLs, `javascript:`, `data:`,
 * root-absolute paths, Windows drive letters, null bytes, or `..` traversal escapes.
 */
export function resolveSafeWorkspacePath(baseFile: string, rawRef: string): string | null {
  const trimmed = rawRef.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.includes('\0')) return null;

  if (BLOCKED_SCHEME_RE.test(trimmed) || DRIVE_LETTER_RE.test(trimmed)) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return null;

  // Strip query string and fragment before resolving
  const withoutQuery = trimmed.split(/[?#]/)[0];
  if (!withoutQuery) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || DRIVE_LETTER_RE.test(decoded) || decoded.startsWith('/')) {
    return null;
  }

  const baseDir = dirOf(baseFile);
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : [];
  const parts = decoded.replace(/\\/g, '/').split('/');

  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) return null; // traversal outside workspace root blocked
      stack.pop();
    } else {
      stack.push(part);
    }
  }

  return stack.length > 0 ? stack.join('/') : null;
}

function getHtmlAttr(tag: string, name: string): { value: string; start: number; end: number; quote: string } | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(tag);
  if (!m || m.index === undefined) return null;
  const quote = m[1] !== undefined ? '"' : m[2] !== undefined ? "'" : '';
  const value = m[1] ?? m[2] ?? m[3] ?? '';
  return { value, start: m.index, end: m.index + m[0].length, quote };
}

const SAFE_DATA_URL_RE = /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9._-]+=[a-z0-9._-]+)*;base64,[A-Za-z0-9+/=]+$/i;

function isSafeBase64DataUrl(raw: string): boolean {
  return SAFE_DATA_URL_RE.test(raw) && !/["'<>\s()]/.test(raw);
}

function isDataUri(ref: string): boolean {
  return /^data:/i.test(ref.trim());
}

function isUnsafeUri(ref: string): boolean {
  const t = ref.trim().toLowerCase();
  return t.startsWith('javascript:') || t.startsWith('vbscript:') || t.startsWith('file:');
}

/**
 * Inlines relative stylesheets, images, and CSS `url(...)` references into HTML in memory.
 * Uses function replacers everywhere so `$` sequences in CSS or data URIs are never expanded.
 */
export async function inlineLocalHtmlAssets(opts: StaticInlinerOptions): Promise<InlineHtmlResult> {
  const maxAssetBytes = opts.maxAssetBytes ?? MAX_INLINE_ASSET_BYTES;
  const maxTotalBytes = opts.maxTotalBytes ?? MAX_INLINE_TOTAL_BYTES;

  const inlinedCss: string[] = [];
  const inlinedAssets: string[] = [];
  const skipped: InlineSkipRecord[] = [];
  const seenCss = new Set<string>();
  const dataUrlCache = new Map<string, InlinedAssetPayload | null>();

  let totalBytes = 0;
  let capped = false;

  const consumeBudget = (ref: string, size: number): boolean => {
    if (size > maxAssetBytes) {
      skipped.push({ ref, reason: 'size-cap' });
      capped = true;
      return false;
    }
    if (totalBytes + size > maxTotalBytes) {
      skipped.push({ ref, reason: 'total-cap' });
      capped = true;
      return false;
    }
    totalBytes += size;
    return true;
  };

  const resolveAssetPayload = async (ref: string, baseFile: string): Promise<string | null> => {
    const trimmed = ref.trim();
    if (!trimmed || trimmed.startsWith('#') || isDataUri(trimmed)) return null;
    if (isUnsafeUri(trimmed)) {
      skipped.push({ ref: trimmed, reason: 'blocked' });
      return null;
    }
    const resolved = resolveSafeWorkspacePath(baseFile, trimmed);
    if (!resolved) {
      if (!/^https?:\/\//i.test(trimmed)) {
        skipped.push({ ref: trimmed, reason: 'blocked' });
      }
      return null;
    }
    if (!opts.readDataUrl) {
      skipped.push({ ref: trimmed, reason: 'unsupported' });
      return null;
    }

    let payload = dataUrlCache.get(resolved);
    if (payload === undefined) {
      payload = await opts.readDataUrl(resolved);
      dataUrlCache.set(resolved, payload);
    }
    if (!payload) {
      skipped.push({ ref: trimmed, reason: 'missing' });
      return null;
    }
    if (!isSafeBase64DataUrl(payload.dataUrl)) {
      skipped.push({ ref: trimmed, reason: 'blocked' });
      return null;
    }
    if (!consumeBudget(trimmed, payload.size)) return null;
    if (!inlinedAssets.includes(resolved)) inlinedAssets.push(resolved);
    return payload.dataUrl;
  };

  const rewriteCssUrls = async (css: string, cssFile: string): Promise<string> => {
    const urlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;
    const matches: Array<{ fullStart: number; fullEnd: number; ref: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = urlRe.exec(css))) {
      if (m.index === undefined) continue;
      matches.push({
        fullStart: m.index,
        fullEnd: m.index + m[0].length,
        ref: (m[1] ?? m[2] ?? m[3] ?? '').trim(),
      });
    }
    if (matches.length === 0) return css;

    let out = css;
    for (let i = matches.length - 1; i >= 0; i--) {
      const hit = matches[i];
      const dataUrl = await resolveAssetPayload(hit.ref, cssFile);
      if (!dataUrl) continue;
      const replacement = `url("${dataUrl}")`;
      out = out.slice(0, hit.fullStart) + replacement + out.slice(hit.fullEnd);
    }
    return out;
  };

  let html = opts.html;

  // 1. Inline relative <link rel="stylesheet" href="...">
  const linkRe = /<link\b[^>]*>/gi;
  const linkMatches: Array<{ start: number; end: number; tag: string }> = [];
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(html))) {
    if (lm.index === undefined) continue;
    linkMatches.push({ start: lm.index, end: lm.index + lm[0].length, tag: lm[0] });
  }

  for (let i = linkMatches.length - 1; i >= 0; i--) {
    const hit = linkMatches[i];
    const rel = getHtmlAttr(hit.tag, 'rel');
    if (!rel || !rel.value.toLowerCase().split(/\s+/).includes('stylesheet')) continue;
    const href = getHtmlAttr(hit.tag, 'href');
    if (!href) continue;

    const rawHref = href.value.trim();
    if (isDataUri(rawHref)) continue;
    if (isUnsafeUri(rawHref)) {
      skipped.push({ ref: rawHref, reason: 'blocked' });
      continue;
    }
    const resolved = resolveSafeWorkspacePath(opts.entryFile, rawHref);
    if (!resolved) {
      if (!/^https?:\/\//i.test(rawHref)) skipped.push({ ref: rawHref, reason: 'blocked' });
      continue;
    }
    if (seenCss.has(resolved)) {
      html = html.slice(0, hit.start) + html.slice(hit.end);
      continue;
    }

    const cssText = await opts.readText(resolved);
    if (cssText === null) {
      skipped.push({ ref: rawHref, reason: 'missing' });
      continue;
    }
    const cssBytes = utf8ByteLength(cssText);
    if (!consumeBudget(rawHref, cssBytes)) continue;

    seenCss.add(resolved);
    const rewrittenCss = await rewriteCssUrls(cssText, resolved);
    const safeCss = rewrittenCss.replace(/<\/style/gi, () => '<\\/style');
    const styleTag = `<style data-meinter-inlined="${escapeAttr(resolved)}">\n${safeCss}\n</style>`;
    html = html.slice(0, hit.start) + styleTag + html.slice(hit.end);
    inlinedCss.push(resolved);
  }

  // 2. Rewrite url(...) inside existing <style>...</style> blocks (excluding just-inlined ones)
  const styleBlockRe = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
  const styleMatches: Array<{ start: number; end: number; attrs: string; body: string }> = [];
  let sm: RegExpExecArray | null;
  while ((sm = styleBlockRe.exec(html))) {
    if (sm.index === undefined) continue;
    if (/data-meinter-inlined\s*=/i.test(sm[1])) continue;
    styleMatches.push({ start: sm.index, end: sm.index + sm[0].length, attrs: sm[1], body: sm[2] });
  }
  for (let i = styleMatches.length - 1; i >= 0; i--) {
    const hit = styleMatches[i];
    const nextBody = await rewriteCssUrls(hit.body, opts.entryFile);
    if (nextBody === hit.body) continue;
    const safeBody = nextBody.replace(/<\/style/gi, () => '<\\/style');
    const replacement = `<style${hit.attrs}>${safeBody}</style>`;
    html = html.slice(0, hit.start) + replacement + html.slice(hit.end);
  }

  // 3. Rewrite inline style="...url(...)..." attributes
  const inlineStyleRe = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  const inlineStyleHits: Array<{ start: number; end: number; quote: string; body: string }> = [];
  let ism: RegExpExecArray | null;
  while ((ism = inlineStyleRe.exec(html))) {
    if (ism.index === undefined) continue;
    const body = ism[1] ?? ism[2] ?? '';
    if (!/url\(/i.test(body)) continue;
    inlineStyleHits.push({
      start: ism.index,
      end: ism.index + ism[0].length,
      quote: ism[1] !== undefined ? '"' : "'",
      body,
    });
  }
  for (let i = inlineStyleHits.length - 1; i >= 0; i--) {
    const hit = inlineStyleHits[i];
    const nextBody = await rewriteCssUrls(hit.body, opts.entryFile);
    if (nextBody === hit.body) continue;
    const replacement = `style=${hit.quote}${nextBody}${hit.quote}`;
    html = html.slice(0, hit.start) + replacement + html.slice(hit.end);
  }

  // 4. Inline local <img src="..."> as data: URIs
  const imgRe = /<img\b[^>]*>/gi;
  const imgMatches: Array<{ start: number; end: number; tag: string }> = [];
  let im: RegExpExecArray | null;
  while ((im = imgRe.exec(html))) {
    if (im.index === undefined) continue;
    imgMatches.push({ start: im.index, end: im.index + im[0].length, tag: im[0] });
  }
  for (let i = imgMatches.length - 1; i >= 0; i--) {
    const hit = imgMatches[i];
    const src = getHtmlAttr(hit.tag, 'src');
    if (!src) continue;
    const dataUrl = await resolveAssetPayload(src.value, opts.entryFile);
    if (!dataUrl) continue;
    const q = src.quote || '"';
    const nextTag = hit.tag.slice(0, src.start) + `src=${q}${dataUrl}${q}` + hit.tag.slice(src.end);
    html = html.slice(0, hit.start) + nextTag + html.slice(hit.end);
  }

  return {
    html,
    inlinedCss: inlinedCss.reverse(),
    inlinedAssets,
    skipped,
    totalBytes,
    capped,
  };
}
