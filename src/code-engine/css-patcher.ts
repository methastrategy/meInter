/**
 * Zero-dependency surgical CSS range patcher for `@theme`, `:root` custom properties,
 * and `@keyframes` blocks. Keeps comments, indentation, and unrelated rules byte-identical.
 */

import { applyRanges, makePatchResult } from './html-patcher.js';
import type { PatchResult } from './types.js';

export interface CssVariableEntry {
  scope: string;
  name: string;
  value: string;
  line: number;
  col: number;
  valueStart: number;
  valueEnd: number;
  declStart: number;
  declEnd: number;
}

interface CssBlockRange {
  selector: string;
  openBrace: number;
  closeBrace: number;
  headerStart: number;
}

const VALID_VAR_NAME_RE = /^--[a-zA-Z0-9_-]+$/;
const VALID_KEYFRAME_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const NON_COMPOSITED_PROP_RE = /\b(width|height|top|left|right|bottom|margin|padding)\s*:/i;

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

function findMatchingBrace(source: string, openIdx: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) return -1;
      i = end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function scanTopLevelBlocks(source: string): CssBlockRange[] {
  const blocks: CssBlockRange[] = [];
  let i = 0;
  let headerStart = 0;
  let quote: string | null = null;

  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
      if (i > headerStart) headerStart = i;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === '{') {
      const closeBrace = findMatchingBrace(source, i);
      if (closeBrace === -1) break;
      const selector = source.slice(headerStart, i).trim().replace(/\s+/g, ' ');
      blocks.push({ selector, openBrace: i, closeBrace, headerStart });
      i = closeBrace + 1;
      headerStart = i;
      continue;
    }
    if (ch === ';') headerStart = i + 1;
    i++;
  }
  return blocks;
}

function isSafeCssValue(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 400) return false;
  return !/[;{}<>]/.test(trimmed);
}

/**
 * Lists CSS custom properties declared in top-level blocks (`@theme`, `:root`, selectors).
 */
export function listCssVariables(source: string): CssVariableEntry[] {
  const out: CssVariableEntry[] = [];
  const blocks = scanTopLevelBlocks(source);
  const varRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+);/g;

  for (const block of blocks) {
    if (block.selector.startsWith('@keyframes')) continue;
    const body = source.slice(block.openBrace + 1, block.closeBrace);
    varRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = varRe.exec(body))) {
      const declStart = block.openBrace + 1 + m.index;
      const declEnd = declStart + m[0].length;
      const colonRel = m[0].indexOf(':');
      const afterColon = m[0].slice(colonRel + 1, -1); // strip trailing ';'
      const leadingWs = afterColon.length - afterColon.trimStart().length;
      const valueStart = declStart + colonRel + 1 + leadingWs;
      const value = afterColon.trim();
      const valueEnd = valueStart + value.length;
      const { line, col } = offsetToLineCol(source, declStart);
      out.push({
        scope: block.selector || ':root',
        name: m[1],
        value,
        line,
        col,
        valueStart,
        valueEnd,
        declStart,
        declEnd,
      });
    }
  }
  return out;
}

/**
 * Updates an existing CSS custom property in place or inserts it into the target scope block.
 */
export function patchCssVariable(
  source: string,
  file: string,
  name: string,
  nextValue: string,
  opts: { scope?: string; createBlock?: boolean } = {},
): PatchResult {
  const trimmedName = name.trim();
  const trimmedValue = nextValue.trim();
  if (!VALID_VAR_NAME_RE.test(trimmedName) || !isSafeCssValue(trimmedValue)) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const desiredScope = opts.scope?.trim();
  if (desiredScope !== undefined && (!desiredScope || desiredScope.length > 80 || /[;{}<>]/.test(desiredScope))) {
    return makePatchResult(file, source, source, 'invalid-target');
  }
  const vars = listCssVariables(source);
  const existing = vars.find(
    (v) => v.name === trimmedName && (!desiredScope || v.scope === desiredScope),
  );
  if (existing) {
    if (existing.value === trimmedValue) {
      return makePatchResult(file, source, source, 'no-op');
    }
    const after = applyRanges(source, [
      { start: existing.valueStart, end: existing.valueEnd, text: trimmedValue },
    ]);
    return makePatchResult(file, source, after);
  }

  const blocks = scanTopLevelBlocks(source);
  const targetScope = desiredScope ?? ':root';
  const block = blocks.find((b) => b.selector === targetScope);
  if (block) {
    const beforeClose = source.slice(0, block.closeBrace);
    const prefix = beforeClose.endsWith('\n') ? '' : '\n';
    const after = applyRanges(source, [
      { start: block.closeBrace, end: block.closeBrace, text: `${prefix}  ${trimmedName}: ${trimmedValue};\n` },
    ]);
    return makePatchResult(file, source, after);
  }

  if (opts.createBlock) {
    const sep = source.length === 0 ? '' : source.endsWith('\n\n') ? '' : source.endsWith('\n') ? '\n' : '\n\n';
    const after = `${source}${sep}${targetScope} {\n  ${trimmedName}: ${trimmedValue};\n}\n`;
    return makePatchResult(file, source, after);
  }

  return makePatchResult(file, source, source, 'not-found');
}

/**
 * Upserts a `@keyframes <name> { <body> }` block in a stylesheet.
 * Optionally enforces compositor-only animation properties.
 */
export function upsertCssKeyframes(
  source: string,
  file: string,
  name: string,
  body: string,
  opts: { compositorOnly?: boolean } = {},
): PatchResult {
  const cleanName = name.trim();
  const cleanBody = body.trim();
  if (!VALID_KEYFRAME_NAME_RE.test(cleanName) || !cleanBody || /[<>]/.test(cleanBody)) {
    return makePatchResult(file, source, source, 'invalid-target');
  }
  if (opts.compositorOnly && NON_COMPOSITED_PROP_RE.test(cleanBody)) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const formatted = `@keyframes ${cleanName} {\n  ${cleanBody}\n}`;
  const blocks = scanTopLevelBlocks(source);
  const existing = blocks.find((b) => b.selector === `@keyframes ${cleanName}`);

  if (existing) {
    const start = source.lastIndexOf('@keyframes', existing.openBrace);
    const current = source.slice(start, existing.closeBrace + 1);
    if (current === formatted) return makePatchResult(file, source, source, 'no-op');
    const after = applyRanges(source, [{ start, end: existing.closeBrace + 1, text: formatted }]);
    return makePatchResult(file, source, after);
  }

  const sep = source.length === 0 ? '' : source.endsWith('\n\n') ? '' : source.endsWith('\n') ? '\n' : '\n\n';
  return makePatchResult(file, source, `${source}${sep}${formatted}\n`);
}

/**
 * Removes a named `@keyframes <name>` block cleanly.
 */
export function removeCssKeyframes(source: string, file: string, name: string): PatchResult {
  const cleanName = name.trim();
  if (!VALID_KEYFRAME_NAME_RE.test(cleanName)) {
    return makePatchResult(file, source, source, 'invalid-target');
  }
  const blocks = scanTopLevelBlocks(source);
  const existing = blocks.find((b) => b.selector === `@keyframes ${cleanName}`);
  if (!existing) return makePatchResult(file, source, source, 'not-found');

  let start = source.lastIndexOf('@keyframes', existing.openBrace);
  let end = existing.closeBrace + 1;
  while (start > 0 && source[start - 1] === '\n') {
    if (start >= 2 && source[start - 2] === '\n') { start--; break; }
    break;
  }
  if (source[end] === '\n') end++;
  const after = applyRanges(source, [{ start, end, text: '' }]);
  return makePatchResult(file, source, after);
}
