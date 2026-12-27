/**
 * Surgical Range-Based AST Patcher for TSX/JSX files (plus re-exports of zero-dep HTML patchers).
 * Uses @babel/parser + @babel/traverse ONLY to locate exact UTF-16 [start, end] offsets,
 * then splices raw text directly so untouched formatting, quotes, and comments stay byte-identical.
 */

import { parse, type ParserPlugin } from '@babel/parser';
import traverseImport from '@babel/traverse';
import {
  applyRanges,
  createUnifiedDiff,
  deleteHtmlNode,
  duplicateHtmlNode,
  expandStandaloneDeleteRange,
  insertHtmlBlock,
  lineIndentAt,
  makePatchResult,
  patchHtmlClasses,
  patchHtmlText,
  reorderHtmlNode,
  scanHtmlOpenTags,
  type HtmlTagMatch,
} from './html-patcher.js';
import { mergeClasses } from './tailwind-patch.js';
import type { EditableClassMode, PatchResult, TextRangeEdit } from './types.js';

export {
  applyRanges,
  createUnifiedDiff,
  deleteHtmlNode,
  duplicateHtmlNode,
  insertHtmlBlock,
  patchHtmlClasses,
  patchHtmlText,
  reorderHtmlNode,
  scanHtmlOpenTags,
  type HtmlTagMatch,
};

type TraverseFn = typeof traverseImport;
const traverse: TraverseFn =
  typeof traverseImport === 'function'
    ? traverseImport
    : (traverseImport as unknown as { default: TraverseFn }).default;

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

  if (!targetAnalysis) return makePatchResult(file, source, source, 'not-found');
  const analysis: JsxClassAnalysis = targetAnalysis;
  if (analysis.mode === 'dynamic-readonly') {
    return makePatchResult(file, source, source, 'dynamic-expression');
  }

  const merged = mergeClasses(analysis.value, additions, removals);
  if (merged === analysis.value && !analysis.isNewAttr) {
    return makePatchResult(file, source, source, 'no-op');
  }

  let after = source;
  if (analysis.isNewAttr && analysis.insertOffset !== undefined) {
    if (!merged) return makePatchResult(file, source, source, 'no-op');
    after = applyRanges(source, [
      { start: analysis.insertOffset, end: analysis.insertOffset, text: ` className="${merged}"` },
    ]);
  } else if (analysis.editRange) {
    const text = analysis.mode === 'cn-literal' ? `"${merged}"` : merged;
    after = applyRanges(source, [
      { start: analysis.editRange.start, end: analysis.editRange.end, text },
    ]);
  }

  return makePatchResult(file, source, after);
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

  if (skipped || !edit) return makePatchResult(file, source, source, skipped ?? 'not-found');
  return makePatchResult(file, source, applyRanges(source, [edit]));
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
        const closingIndent = lineIndentAt(source, closing.start);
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

  if (!edit) return makePatchResult(file, source, source, 'not-found');
  return makePatchResult(file, source, applyRanges(source, [edit]));
}

export function deleteJsxNode(
  source: string,
  file: string,
  line: number,
  col: number,
): PatchResult {
  const ast = parseJsx(source, file);
  let edit: TextRangeEdit | null = null;
  let skipped: PatchResult['skippedReason'] = 'not-found';

  traverse(ast, {
    JSXElement(path) {
      const loc = path.node.openingElement.loc?.start;
      if (!loc || loc.line !== line || loc.column + 1 !== col) return;
      const parentType = path.parent?.type;
      if (parentType !== 'JSXElement' && parentType !== 'JSXFragment') {
        skipped = 'root-element';
        path.stop();
        return;
      }
      if (path.node.start != null && path.node.end != null) {
        const range = expandStandaloneDeleteRange(source, path.node.start, path.node.end);
        edit = { start: range.start, end: range.end, text: '' };
        skipped = undefined;
      }
      path.stop();
    },
  });

  if (skipped || !edit) return makePatchResult(file, source, source, skipped ?? 'not-found');
  return makePatchResult(file, source, applyRanges(source, [edit]));
}

export function duplicateJsxNode(
  source: string,
  file: string,
  line: number,
  col: number,
): PatchResult {
  const ast = parseJsx(source, file);
  let edit: TextRangeEdit | null = null;
  let skipped: PatchResult['skippedReason'] = 'not-found';

  traverse(ast, {
    JSXElement(path) {
      const loc = path.node.openingElement.loc?.start;
      if (!loc || loc.line !== line || loc.column + 1 !== col) return;
      const parentType = path.parent?.type;
      if (parentType !== 'JSXElement' && parentType !== 'JSXFragment') {
        skipped = 'root-element';
        path.stop();
        return;
      }
      if (path.node.start != null && path.node.end != null) {
        const snippet = source.slice(path.node.start, path.node.end);
        const indent = lineIndentAt(source, path.node.start);
        edit = { start: path.node.end, end: path.node.end, text: `\n${indent}${snippet}` };
        skipped = undefined;
      }
      path.stop();
    },
  });

  if (skipped || !edit) return makePatchResult(file, source, source, skipped ?? 'not-found');
  return makePatchResult(file, source, applyRanges(source, [edit]));
}

export function reorderJsxNode(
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
  const ast = parseJsx(source, file);
  let dragNode: { start: number; end: number; isRoot: boolean } | null = null;
  let targetNode: { start: number; end: number; isRoot: boolean } | null = null;

  traverse(ast, {
    JSXElement(path) {
      const loc = path.node.openingElement.loc?.start;
      if (!loc || path.node.start == null || path.node.end == null) return;
      const parentType = path.parent?.type;
      const isRoot = parentType !== 'JSXElement' && parentType !== 'JSXFragment';
      if (loc.line === dragLine && loc.column + 1 === dragCol) {
        dragNode = { start: path.node.start, end: path.node.end, isRoot };
      }
      if (loc.line === targetLine && loc.column + 1 === targetCol) {
        targetNode = { start: path.node.start, end: path.node.end, isRoot };
      }
    },
  });

  if (!dragNode || !targetNode) return makePatchResult(file, source, source, 'not-found');
  const d: { start: number; end: number; isRoot: boolean } = dragNode;
  const t: { start: number; end: number; isRoot: boolean } = targetNode;
  if (d.isRoot || t.isRoot) return makePatchResult(file, source, source, 'root-element');
  if (t.start >= d.start && t.end <= d.end) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const snippet = source.slice(d.start, d.end);
  const targetIndent = lineIndentAt(source, t.start);
  const delRange = expandStandaloneDeleteRange(source, d.start, d.end);
  const insertAt = position === 'before' ? t.start : t.end;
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

export interface JsxPropEntry {
  name: string;
  kind: 'string' | 'number' | 'boolean' | 'expression' | 'spread';
  value: string;
  editable: boolean;
}

export type JsxPropPatchSpec =
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'remove' };

const VALID_JSX_PROP_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
const BLOCKED_JSX_PROPS = new Set(['dangerouslySetInnerHTML', '__proto__', 'constructor', 'prototype']);

export function inspectJsxProps(source: string, file: string, line: number, col: number): JsxPropEntry[] {
  const ast = parseJsx(source, file);
  const out: JsxPropEntry[] = [];

  traverse(ast, {
    JSXOpeningElement(path) {
      const loc = path.node.loc?.start;
      if (!loc || loc.line !== line || loc.column + 1 !== col) return;
      for (const attr of path.node.attributes) {
        if (attr.type === 'JSXSpreadAttribute') {
          const raw = attr.start != null && attr.end != null ? source.slice(attr.start, attr.end) : '{...}';
          out.push({ name: raw, kind: 'spread', value: raw, editable: false });
          continue;
        }
        const name = attr.name.type === 'JSXIdentifier'
          ? attr.name.name
          : `${attr.name.namespace.name}:${attr.name.name.name}`;
        const val = attr.value;
        if (!val) {
          out.push({ name, kind: 'boolean', value: 'true', editable: !BLOCKED_JSX_PROPS.has(name) });
        } else if (val.type === 'StringLiteral') {
          out.push({ name, kind: 'string', value: val.value, editable: !BLOCKED_JSX_PROPS.has(name) });
        } else if (val.type === 'JSXExpressionContainer') {
          const expr = val.expression;
          if (expr.type === 'NumericLiteral') {
            out.push({ name, kind: 'number', value: String(expr.value), editable: !BLOCKED_JSX_PROPS.has(name) });
          } else if (expr.type === 'BooleanLiteral') {
            out.push({ name, kind: 'boolean', value: String(expr.value), editable: !BLOCKED_JSX_PROPS.has(name) });
          } else if (expr.type === 'StringLiteral') {
            out.push({ name, kind: 'string', value: expr.value, editable: !BLOCKED_JSX_PROPS.has(name) });
          } else {
            const raw = expr.start != null && expr.end != null ? source.slice(expr.start, expr.end) : '';
            out.push({ name, kind: 'expression', value: raw, editable: false });
          }
        }
      }
      path.stop();
    },
  });

  return out;
}

export function patchJsxProp(
  source: string,
  file: string,
  line: number,
  col: number,
  propName: string,
  spec: JsxPropPatchSpec,
): PatchResult {
  const cleanName = propName.trim();
  if (!VALID_JSX_PROP_NAME_RE.test(cleanName) || BLOCKED_JSX_PROPS.has(cleanName)) {
    return makePatchResult(file, source, source, 'invalid-target');
  }

  const ast = parseJsx(source, file);
  let edit: TextRangeEdit | null = null;
  let skipped: PatchResult['skippedReason'] = 'not-found';

  traverse(ast, {
    JSXOpeningElement(path) {
      const loc = path.node.loc?.start;
      if (!loc || loc.line !== line || loc.column + 1 !== col) return;
      const attr = path.node.attributes.find(
        (a) => a.type === 'JSXAttribute' && (
          a.name.type === 'JSXIdentifier'
            ? a.name.name === cleanName
            : `${a.name.namespace.name}:${a.name.name.name}` === cleanName
        ),
      );

      if (spec.kind === 'remove') {
        if (!attr || attr.start == null || attr.end == null) {
          skipped = 'no-op';
          path.stop();
          return;
        }
        let start = attr.start;
        while (start > 0 && (source[start - 1] === ' ' || source[start - 1] === '\t')) start--;
        edit = { start, end: attr.end, text: '' };
        skipped = undefined;
        path.stop();
        return;
      }

      const formatVal = (quote: '"' | "'"): string => {
        if (spec.kind === 'string') {
          if (quote === "'" && !spec.value.includes("'")) return `'${spec.value}'`;
          return JSON.stringify(spec.value);
        }
        if (spec.kind === 'number') {
          if (!Number.isFinite(spec.value)) return '{0}';
          return `{${spec.value}}`;
        }
        return `{${spec.value ? 'true' : 'false'}}`;
      };

      if (!attr) {
        const insertAt = path.node.name.end;
        if (insertAt == null) {
          skipped = 'not-found';
          path.stop();
          return;
        }
        edit = { start: insertAt, end: insertAt, text: ` ${cleanName}=${formatVal('"')}` };
        skipped = undefined;
        path.stop();
        return;
      }

      if (attr.type !== 'JSXAttribute' || attr.start == null || attr.end == null) {
        skipped = 'dynamic-expression';
        path.stop();
        return;
      }

      let quote: '"' | "'" = '"';
      if (attr.value) {
        if (attr.value.type === 'StringLiteral') {
          quote = (attr.value.extra?.raw as string | undefined)?.startsWith("'") ? "'" : '"';
        } else if (attr.value.type === 'JSXExpressionContainer') {
          const expr = attr.value.expression;
          const isStaticExpr =
            expr.type === 'NumericLiteral' ||
            expr.type === 'BooleanLiteral' ||
            expr.type === 'StringLiteral';
          if (!isStaticExpr) {
            skipped = 'dynamic-expression';
            path.stop();
            return;
          }
          if (expr.type === 'StringLiteral') {
            quote = (expr.extra?.raw as string | undefined)?.startsWith("'") ? "'" : '"';
          }
        }
      }

      const nextAttr = `${cleanName}=${formatVal(quote)}`;
      if (source.slice(attr.start, attr.end) === nextAttr) {
        skipped = 'no-op';
        path.stop();
        return;
      }
      edit = { start: attr.start, end: attr.end, text: nextAttr };
      skipped = undefined;
      path.stop();
    },
  });

  if (skipped || !edit) return makePatchResult(file, source, source, skipped ?? 'not-found');
  return makePatchResult(file, source, applyRanges(source, [edit]));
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
