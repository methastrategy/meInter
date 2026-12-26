/**
 * Surgical Range-Based AST Patcher for TSX/JSX and HTML files.
 * Uses @babel/parser + @babel/traverse ONLY to locate exact UTF-16 [start, end] offsets,
 * then splices raw text directly so untouched formatting, quotes, and comments stay byte-identical.
 */

import { parse, type ParserPlugin } from '@babel/parser';
import traverseImport from '@babel/traverse';
import { mergeClasses } from './tailwind-patch.js';
import type { EditableClassMode, PatchResult, TextRangeEdit } from './types.js';

type TraverseFn = typeof traverseImport;
const traverse: TraverseFn =
  typeof traverseImport === 'function'
    ? traverseImport
    : (traverseImport as unknown as { default: TraverseFn }).default;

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

function makeResult(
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

function parseJsx(source: string, file: string) {
  const plugins: ParserPlugin[] = ['jsx'];
  if (!file.toLowerCase().endsWith('.jsx')) plugins.push('typescript');
  return parse(source, {
    sourceType: 'module',
    plugins,
    ranges: true,
    errorRecovery: false,
  });
}

function isSimpleCnCall(node: unknown): node is {
  type: 'CallExpression';
  callee: { type: 'Identifier'; name: string };
  arguments: Array<{ type: 'StringLiteral'; value: string; start: number; end: number }>;
  start: number;
  end: number;
} {
  if (!node || typeof node !== 'object') return false;
  const call = node as { type?: string; callee?: { type?: string; name?: string }; arguments?: unknown[] };
  if (call.type !== 'CallExpression') return false;
  if (call.callee?.type !== 'Identifier' || !['cn', 'clsx', 'twMerge'].includes(call.callee.name ?? '')) {
    return false;
  }
  if (!Array.isArray(call.arguments) || call.arguments.length === 0) return false;
  return call.arguments.every(
    (arg) =>
      Boolean(arg) &&
      typeof arg === 'object' &&
      (arg as { type?: string }).type === 'StringLiteral',
  );
}

interface JsxClassAnalysis {
  mode: EditableClassMode;
  value: string;
  editRange?: { start: number; end: number };
  attrName: string;
  isNewAttr?: boolean;
  insertOffset?: number;
  quote?: '"' | "'";
}

function analyzeJsxClassAttr(
  openingEl: {
    name: { end?: number | null };
    attributes: Array<{
      type: string;
      name?: { name?: string };
      value?: unknown;
      start?: number | null;
      end?: number | null;
    }>;
  },
): JsxClassAnalysis {
  const attr = openingEl.attributes.find(
    (a) => a.type === 'JSXAttribute' && (a.name?.name === 'className' || a.name?.name === 'class'),
  );
  if (!attr) {
    return {
      mode: 'static',
      value: '',
      attrName: 'className',
      isNewAttr: true,
      insertOffset: openingEl.name.end ?? undefined,
      quote: '"',
    };
  }

  const attrName = attr.name?.name ?? 'className';
  const val = attr.value as
    | { type: 'StringLiteral'; value: string; start: number; end: number; extra?: { raw?: string } }
    | { type: 'JSXExpressionContainer'; expression: unknown }
    | null
    | undefined;

  if (!val) {
    return { mode: 'dynamic-readonly', value: '', attrName };
  }

  if (val.type === 'StringLiteral') {
    const raw = val.extra?.raw ?? `"${val.value}"`;
    const quote: '"' | "'" = raw.startsWith("'") ? "'" : '"';
    return {
      mode: 'static',
      value: val.value,
      editRange: { start: val.start + 1, end: val.end - 1 },
      attrName,
      quote,
    };
  }

  if (val.type === 'JSXExpressionContainer') {
    const expr = val.expression as
      | { type: 'StringLiteral'; value: string; start: number; end: number; extra?: { raw?: string } }
      | { type: 'TemplateLiteral'; expressions: unknown[]; quasis: Array<{ value: { cooked?: string } }>; start: number; end: number }
      | unknown;
    if (
      expr &&
      typeof expr === 'object' &&
      (expr as { type?: string }).type === 'StringLiteral'
    ) {
      const sl = expr as { value: string; start: number; end: number; extra?: { raw?: string } };
      const raw = sl.extra?.raw ?? `"${sl.value}"`;
      const quote: '"' | "'" = raw.startsWith("'") ? "'" : '"';
      return {
        mode: 'static',
        value: sl.value,
        editRange: { start: sl.start + 1, end: sl.end - 1 },
        attrName,
        quote,
      };
    }
    if (
      expr &&
      typeof expr === 'object' &&
      (expr as { type?: string }).type === 'TemplateLiteral' &&
      (expr as { expressions: unknown[] }).expressions.length === 0
    ) {
      const tl = expr as { quasis: Array<{ value: { cooked?: string } }>; start: number; end: number };
      return {
        mode: 'static',
        value: tl.quasis[0]?.value.cooked ?? '',
        editRange: { start: tl.start + 1, end: tl.end - 1 },
        attrName,
      };
    }
    if (isSimpleCnCall(expr)) {
      const first = expr.arguments[0];
      const last = expr.arguments[expr.arguments.length - 1];
      const combined = expr.arguments.map((a) => a.value).join(' ');
      return {
        mode: 'cn-literal',
        value: combined,
        editRange: { start: first.start, end: last.end },
        attrName,
        quote: '"',
      };
    }
  }

  return { mode: 'dynamic-readonly', value: '', attrName };
}

export function patchJsxClasses(
  source: string,
  file: string,
  line: number,
  col: number,
  additions: readonly string[],
  removals: readonly (string | RegExp)[] = [],
): PatchResult {
  const ast = parseJsx(source, file);
  let targetAnalysis: JsxClassAnalysis | null = null;

  traverse(ast, {
    JSXOpeningElement(path) {
      const loc = path.node.loc?.start;
      if (!loc) return;
      // Babel columns are 0-based; our source IDs store 1-based columns.
      if (loc.line === line && loc.column + 1 === col) {
        targetAnalysis = analyzeJsxClassAttr(path.node as never);
        path.stop();
      }
    },
  });

  if (!targetAnalysis) return makeResult(file, source, source, 'not-found');
  const analysis: JsxClassAnalysis = targetAnalysis;
  if (analysis.mode === 'dynamic-readonly') {
    return makeResult(file, source, source, 'dynamic-expression');
  }

  const merged = mergeClasses(analysis.value, additions, removals);
  if (merged === analysis.value && !analysis.isNewAttr) {
    return makeResult(file, source, source, 'no-op');
  }

  let after = source;
  if (analysis.isNewAttr && analysis.insertOffset !== undefined) {
    if (!merged) return makeResult(file, source, source, 'no-op');
    after = applyRanges(source, [
      { start: analysis.insertOffset, end: analysis.insertOffset, text: ` className="${merged}"` },
    ]);
  } else if (analysis.editRange) {
    const text = analysis.mode === 'cn-literal' ? `"${merged}"` : merged;
    after = applyRanges(source, [
      { start: analysis.editRange.start, end: analysis.editRange.end, text },
    ]);
  }

  return makeResult(file, source, after);
}

export function patchJsxText(
  source: string,
  file: string,
  line: number,
  col: number,
  nextText: string,
): PatchResult {
  const ast = parseJsx(source, file);
  let edit: TextRangeEdit | null = null;
  let skipped: PatchResult['skippedReason'] = 'not-found';

  traverse(ast, {
    JSXElement(path) {
      const loc = path.node.openingElement.loc?.start;
      if (!loc || loc.line !== line || loc.column + 1 !== col) return;
      const children = path.node.children.filter(
        (c) => !(c.type === 'JSXText' && c.value.trim() === ''),
      );
      if (children.length === 1 && children[0].type === 'JSXText') {
        const node = children[0];
        if (node.start != null && node.end != null) {
          const leading = node.value.match(/^\s*/)?.[0] ?? '';
          const trailing = node.value.match(/\s*$/)?.[0] ?? '';
          edit = { start: node.start, end: node.end, text: `${leading}${nextText}${trailing}` };
          skipped = undefined;
        }
      } else if (children.length === 0 && path.node.openingElement.end != null && path.node.closingElement?.start != null) {
        edit = {
          start: path.node.openingElement.end,
          end: path.node.closingElement.start,
          text: nextText,
        };
        skipped = undefined;
      } else {
        skipped = 'dynamic-expression';
      }
      path.stop();
    },
  });

  if (skipped || !edit) return makeResult(file, source, source, skipped ?? 'not-found');
  return makeResult(file, source, applyRanges(source, [edit]));
}

export function insertJsxBlock(
  source: string,
  file: string,
  parentLine: number,
  parentCol: number,
  snippet: string,
): PatchResult {
  const ast = parseJsx(source, file);
  let edit: TextRangeEdit | null = null;

  traverse(ast, {
    JSXElement(path) {
      const loc = path.node.openingElement.loc?.start;
      if (!loc || loc.line !== parentLine || loc.column + 1 !== parentCol) return;
      const closing = path.node.closingElement;
      if (closing && closing.start != null) {
        const lineStart = source.lastIndexOf('\n', closing.start - 1) + 1;
        const closingIndent = source.slice(lineStart, closing.start).match(/^[ \t]*/)?.[0] ?? '';
        const innerIndent = `${closingIndent}  `;
        const indented = snippet
          .split('\n')
          .map((l) => `${innerIndent}${l}`)
          .join('\n');
        const beforeClose = source.slice(0, closing.start);
        const prefix = beforeClose.endsWith('\n') ? '' : '\n';
        edit = { start: closing.start, end: closing.start, text: `${prefix}${indented}\n${closingIndent}` };
      } else if (path.node.openingElement.selfClosing && path.node.openingElement.end != null) {
        const openEnd = path.node.openingElement.end;
        const name = source.slice(
          path.node.openingElement.name.start ?? 0,
          path.node.openingElement.name.end ?? 0,
        );
        const slashIdx = source.lastIndexOf('/>', openEnd);
        if (slashIdx >= 0) {
          edit = { start: slashIdx, end: openEnd, text: `>\n  ${snippet}\n</${name}>` };
        }
      }
      path.stop();
    },
  });

  if (!edit) return makeResult(file, source, source, 'not-found');
  return makeResult(file, source, applyRanges(source, [edit]));
}

// --- HTML Range Scanner & Patcher ---

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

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
  if (!match) return makeResult(file, source, source, 'not-found');

  const existing = match.classAttr?.value ?? '';
  const merged = mergeClasses(existing, additions, removals);
  if (merged === existing && match.classAttr) {
    return makeResult(file, source, source, 'no-op');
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
  return makeResult(file, source, after);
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
    return makeResult(file, source, source, 'not-found');
  }
  const inner = source.slice(match.openEnd, match.closeStart);
  if (inner.includes('<')) {
    return makeResult(file, source, source, 'dynamic-expression');
  }
  const leading = inner.match(/^\s*/)?.[0] ?? '';
  const trailing = inner.match(/\s*$/)?.[0] ?? '';
  const after = applyRanges(source, [
    { start: match.openEnd, end: match.closeStart, text: `${leading}${nextText}${trailing}` },
  ]);
  return makeResult(file, source, after);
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
    return makeResult(file, source, source, 'not-found');
  }
  const lineStart = source.lastIndexOf('\n', match.closeStart - 1) + 1;
  const indent = source.slice(lineStart, match.closeStart).match(/^[ \t]*/)?.[0] ?? '';
  const before = source.slice(0, match.closeStart);
  const prefix = before.endsWith('\n') ? '' : '\n';
  const after = applyRanges(source, [
    { start: match.closeStart, end: match.closeStart, text: `${prefix}${indent}  ${snippet}\n${indent}` },
  ]);
  return makeResult(file, source, after);
}

export function inspectJsxClassMode(source: string, file: string, line: number, col: number): EditableClassMode {
  try {
    const ast = parseJsx(source, file);
    let mode: EditableClassMode = 'static';
    traverse(ast, {
      JSXOpeningElement(path) {
        const loc = path.node.loc?.start;
        if (loc && loc.line === line && loc.column + 1 === col) {
          mode = analyzeJsxClassAttr(path.node as never).mode;
          path.stop();
        }
      },
    });
    return mode;
  } catch {
    return 'dynamic-readonly';
  }
}
