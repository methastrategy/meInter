/**
 * Zero-dependency HTML range scanner & surgical patcher.
 * Split from `ast-patcher.ts` so browser HTML editing and Home view load with zero Babel weight.
 */

import { mergeClasses } from './tailwind-patch.js';
import type { PatchResult, TextRangeEdit } from './types.js';

export interface HtmlTagMatch {
  tag: string;
  line: number;
  col: number;
  openStart: number;
  openEnd: number;
  selfClosing: boolean;
  closeStart?: number;
  closeEnd?: number;
  classAttr?: {
    start: number;
    end: number;
    valueStart: number;
    valueEnd: number;
    quote: string;
    value: string;
  };
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const PROTECTED_HTML_TAGS = new Set(['html', 'head', 'body']);

export function applyRanges(source: string, edits: readonly TextRangeEdit[]): string {
  if (edits.length === 0) return source;
  const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].end > sorted[i - 1].start) {
      throw new Error(`Overlapping range edits at offset ${sorted[i].start}..${sorted[i].end}`);
    }
  }
  let out = source;
  for (const edit of sorted) {
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  }
  return out;
}

export function createUnifiedDiff(file: string, before: string, after: string, context = 2): string {
  if (before === after) return '';
  const a = before.split('\n');
  const b = after.split('\n');

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const startCtx = Math.max(0, prefix - context);
  const aEnd = a.length - suffix;
  const bEnd = b.length - suffix;
  const endCtxA = Math.min(a.length, aEnd + context);
  const endCtxB = Math.min(b.length, bEnd + context);

  const lines = [
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -${startCtx + 1},${endCtxA - startCtx} +${startCtx + 1},${endCtxB - startCtx} @@`,
  ];

  for (let i = startCtx; i < prefix; i++) lines.push(` ${a[i]}`);
  for (let i = prefix; i < aEnd; i++) lines.push(`-${a[i]}`);
  for (let i = prefix; i < bEnd; i++) lines.push(`+${b[i]}`);
  for (let i = aEnd; i < endCtxA; i++) lines.push(` ${a[i]}`);
  return lines.join('\n');
}

export function makePatchResult(
  file: string,
  before: string,
  after: string,
  skippedReason?: PatchResult['skippedReason'],
): PatchResult {
  const changed = !skippedReason && before !== after;
  return {
    file,
    before,
    after: changed ? after : before,
    diff: changed ? createUnifiedDiff(file, before, after) : '',
    changed,
    skippedReason: changed ? undefined : skippedReason ?? 'no-op',
  };
}

function offsetToLineCol(source: string, offset: number): { line: number; col: number } {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < offset; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, col: offset - lastNl };
}

function findTagEnd(source: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '>') return i;
  }
  return -1;
}

function parseClassAttribute(tagSource: string, tagStart: number): HtmlTagMatch['classAttr'] {
  const re = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const m = re.exec(tagSource);
  if (!m || m.index === undefined) return undefined;
  const fullStart = tagStart + m.index;
  const quote = m[1] !== undefined ? '"' : "'";
  const val = m[1] ?? m[2] ?? '';
  const eqIdx = m[0].indexOf(quote);
  const valueStart = fullStart + eqIdx + 1;
  return {
    start: fullStart,
    end: fullStart + m[0].length,
    valueStart,
    valueEnd: valueStart + val.length,
    quote,
    value: val,
  };
}

/**
 * Expands a [start, end] deletion range to remove its full line when it only has surrounding whitespace.
 */
export function expandStandaloneDeleteRange(
  source: string,
  start: number,
  end: number,
): { start: number; end: number } {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const before = source.slice(lineStart, start);
  const afterNl = source.indexOf('\n', end);
  const lineEnd = afterNl === -1 ? source.length : afterNl;
  const after = source.slice(end, lineEnd);

  if (/^[ \t]*$/.test(before) && /^[ \t]*$/.test(after)) {
    return {
      start: lineStart,
      end: afterNl === -1 ? lineEnd : afterNl + 1,
    };
  }
  return { start, end };
}

export function lineIndentAt(source: string, offset: number): string {
  const lineStart = source.lastIndexOf('\n', offset - 1) + 1;
  return source.slice(lineStart, offset).match(/^[ \t]*/)?.[0] ?? '';
}

export function scanHtmlOpenTags(source: string): HtmlTagMatch[] {
  const tags: HtmlTagMatch[] = [];
  const stack: HtmlTagMatch[] = [];
  let i = 0;

  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;

    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith('<!', lt) || source.startsWith('<?', lt)) {
      const end = source.indexOf('>', lt + 2);
      i = end === -1 ? source.length : end + 1;
      continue;
    }

    if (source[lt + 1] === '/') {
      const gt = source.indexOf('>', lt + 2);
      if (gt === -1) break;
      const closeName = source.slice(lt + 2, gt).trim().toLowerCase();
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].tag === closeName) {
          stack[s].closeStart = lt;
          stack[s].closeEnd = gt + 1;
          stack.splice(s);
          break;
        }
      }
      i = gt + 1;
      continue;
    }

    const nameMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(source.slice(lt, lt + 40));
    if (!nameMatch) {
      i = lt + 1;
      continue;
    }

    const tag = nameMatch[1].toLowerCase();
    const gt = findTagEnd(source, lt + nameMatch[0].length);
    if (gt === -1) break;

    const tagText = source.slice(lt, gt + 1);
    const selfClosing = tagText.endsWith('/>') || VOID_TAGS.has(tag);
    const { line, col } = offsetToLineCol(source, lt);
    const match: HtmlTagMatch = {
      tag,
      line,
      col,
      openStart: lt,
      openEnd: gt + 1,
      selfClosing,
      classAttr: parseClassAttribute(tagText, lt),
    };
    tags.push(match);

    if (tag === 'script' || tag === 'style') {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
      const rest = source.slice(gt + 1);
      const cm = closeRe.exec(rest);
      i = cm ? gt + 1 + cm.index + cm[0].length : source.length;
      continue;
    }

    if (!selfClosing) stack.push(match);
    i = gt + 1;
  }

  return tags;
}

export function patchHtmlClasses(
  source: string,
  file: string,
  line: number,
  col: number,
  additions: readonly string[],
  removals: readonly (string | RegExp)[] = [],
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match) return makePatchResult(file, source, source, 'not-found');

  const existing = match.classAttr?.value ?? '';
  const merged = mergeClasses(existing, additions, removals);
  if (merged === existing && match.classAttr) {
    return makePatchResult(file, source, source, 'no-op');
  }

  let after = source;
  if (match.classAttr) {
    after = applyRanges(source, [
      { start: match.classAttr.valueStart, end: match.classAttr.valueEnd, text: merged },
    ]);
  } else if (merged) {
    const insertAt = match.selfClosing && source.slice(match.openEnd - 2, match.openEnd) === '/>'
      ? match.openEnd - 2
      : match.openEnd - 1;
    after = applyRanges(source, [
      { start: insertAt, end: insertAt, text: ` class="${merged}"` },
    ]);
  }
  return makePatchResult(file, source, after);
}

export function patchHtmlText(
  source: string,
  file: string,
  line: number,
  col: number,
  nextText: string,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match || match.selfClosing || match.closeStart === undefined) {
    return makePatchResult(file, source, source, 'not-found');
  }
  const inner = source.slice(match.openEnd, match.closeStart);
  if (inner.includes('<')) {
    return makePatchResult(file, source, source, 'dynamic-expression');
  }
  const leading = inner.match(/^\s*/)?.[0] ?? '';
  const trailing = inner.match(/\s*$/)?.[0] ?? '';
  const after = applyRanges(source, [
    { start: match.openEnd, end: match.closeStart, text: `${leading}${nextText}${trailing}` },
  ]);
  return makePatchResult(file, source, after);
}

export function insertHtmlBlock(
  source: string,
  file: string,
  parentLine: number,
  parentCol: number,
  snippet: string,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === parentLine && t.col === parentCol);
  if (!match || match.selfClosing || match.closeStart === undefined) {
    return makePatchResult(file, source, source, 'not-found');
  }
  const indent = lineIndentAt(source, match.closeStart);
  const before = source.slice(0, match.closeStart);
  const prefix = before.endsWith('\n') ? '' : '\n';
  const after = applyRanges(source, [
    { start: match.closeStart, end: match.closeStart, text: `${prefix}${indent}  ${snippet}\n${indent}` },
  ]);
  return makePatchResult(file, source, after);
}

export function deleteHtmlNode(
  source: string,
  file: string,
  line: number,
  col: number,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match) return makePatchResult(file, source, source, 'not-found');
  if (PROTECTED_HTML_TAGS.has(match.tag)) {
    return makePatchResult(file, source, source, 'root-element');
  }
  const end = match.selfClosing ? match.openEnd : match.closeEnd;
  if (end === undefined) return makePatchResult(file, source, source, 'not-found');
  const range = expandStandaloneDeleteRange(source, match.openStart, end);
  return makePatchResult(file, source, applyRanges(source, [{ start: range.start, end: range.end, text: '' }]));
}

export function duplicateHtmlNode(
  source: string,
  file: string,
  line: number,
  col: number,
): PatchResult {
  const match = scanHtmlOpenTags(source).find((t) => t.line === line && t.col === col);
  if (!match) return makePatchResult(file, source, source, 'not-found');
  if (PROTECTED_HTML_TAGS.has(match.tag)) {
    return makePatchResult(file, source, source, 'root-element');
  }
  const end = match.selfClosing ? match.openEnd : match.closeEnd;
  if (end === undefined) return makePatchResult(file, source, source, 'not-found');
  const snippet = source.slice(match.openStart, end);
  const indent = lineIndentAt(source, match.openStart);
  const after = applyRanges(source, [
    { start: end, end, text: `\n${indent}${snippet}` },
  ]);
  return makePatchResult(file, source, after);
}

export function reorderHtmlNode(
  source: string,
  file: string,
  dragLine: number,
  dragCol: number,
  targetLine: number,
  targetCol: number,
  position: 'before' | 'after',
): PatchResult {
  if (dragLine === targetLine && dragCol === targetCol) {
    return makePatchResult(file, source, source, 'no-op');
  }
  const tags = scanHtmlOpenTags(source);
  const drag = tags.find((t) => t.line === dragLine && t.col === dragCol);
  const target = tags.find((t) => t.line === targetLine && t.col === targetCol);
  if (!drag || !target) return makePatchResult(file, source, source, 'not-found');
  if (PROTECTED_HTML_TAGS.has(drag.tag) || PROTECTED_HTML_TAGS.has(target.tag)) {
    return makePatchResult(file, source, source, 'root-element');
  }
  const dragEnd = drag.selfClosing ? drag.openEnd : drag.closeEnd;
  const targetEnd = target.selfClosing ? target.openEnd : target.closeEnd;
  if (dragEnd === undefined || targetEnd === undefined) {
    return makePatchResult(file, source, source, 'not-found');
  }
  // Prevent dragging an ancestor into one of its own descendants
  if (target.openStart >= drag.openStart && targetEnd <= dragEnd) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const snippet = source.slice(drag.openStart, dragEnd);
  const targetIndent = lineIndentAt(source, target.openStart);
  const delRange = expandStandaloneDeleteRange(source, drag.openStart, dragEnd);
  const insertAt = position === 'before' ? target.openStart : targetEnd;
  const insertText = position === 'before'
    ? `${snippet}\n${targetIndent}`
    : `\n${targetIndent}${snippet}`;

  if (insertAt > delRange.start && insertAt < delRange.end) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const after = applyRanges(source, [
    { start: delRange.start, end: delRange.end, text: '' },
    { start: insertAt, end: insertAt, text: insertText },
  ]);
  return makePatchResult(file, source, after);
}
