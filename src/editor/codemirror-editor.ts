/**
 * Lazy-loaded CodeMirror 6 Editor wrapper (Darkroom Precision theme).
 * Loaded strictly via dynamic `import()` when the Code Drawer opens so initial
 * eager bundle stays <= 250 kB raw / <= 75 kB gzip.
 */

import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';

export type CodeLanguageId = 'html' | 'css' | 'js' | 'ts' | 'jsx' | 'tsx' | 'plain';

export function detectCodeLanguage(filePath: string): CodeLanguageId {
  const lower = (filePath || '').toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts')) return 'ts';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'js';
  return 'plain';
}

export interface SyntaxCheckResult {
  ok: boolean;
  error?: string;
}

/**
 * Lightweight syntax guard before committing edits to live preview so half-typed
 * unclosed tags or broken JSON never wipe the canvas stage.
 */
export function checkBasicSyntax(source: string, filePath: string): SyntaxCheckResult {
  const lower = (filePath || '').toLowerCase();
  if (lower.endsWith('.json')) {
    try {
      JSON.parse(source);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax' };
    }
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const voidTags = new Set([
      'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
    ]);
    const cleaned = source
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

    // Strip quoted attribute values before counting raw < / > so `title="a < b"` never triggers false positives.
    const stack: string[] = [];
    let i = 0;
    while (i < cleaned.length) {
      const ch = cleaned[i];
      if (ch === '<') {
        if (cleaned[i + 1] === '!' || cleaned[i + 1] === '?') {
          const endDecl = cleaned.indexOf('>', i + 2);
          if (endDecl === -1) return { ok: false, error: 'Unclosed declaration in HTML' };
          i = endDecl + 1;
          continue;
        }
        let j = i + 1;
        let quote: string | null = null;
        while (j < cleaned.length) {
          const c = cleaned[j];
          if (quote) {
            if (c === quote) quote = null;
          } else if (c === '"' || c === "'") {
            quote = c;
          } else if (c === '>') {
            break;
          } else if (c === '<') {
            return { ok: false, error: 'Unclosed tag (<) before next tag in HTML' };
          }
          j++;
        }
        if (j >= cleaned.length || cleaned[j] !== '>') {
          return { ok: false, error: 'Unclosed angle bracket (< or >) in HTML' };
        }
        const inner = cleaned.slice(i + 1, j).trim();
        const tagMatch = /^(\/)?([a-zA-Z][a-zA-Z0-9-]*)/.exec(inner);
        if (tagMatch) {
          const isClose = Boolean(tagMatch[1]);
          const tag = tagMatch[2].toLowerCase();
          const selfClose = inner.endsWith('/') || voidTags.has(tag);
          if (!selfClose) {
            if (!isClose) {
              stack.push(tag);
            } else {
              const top = stack.pop();
              if (top !== tag) {
                return { ok: false, error: `Mismatched closing tag </${tag}>` };
              }
            }
          }
        }
        i = j + 1;
        continue;
      }
      i++;
    }
    if (stack.length > 0) {
      return { ok: false, error: `Unclosed tag <${stack[stack.length - 1]}> in HTML` };
    }
    return { ok: true };
  }
  if (lower.endsWith('.css')) {
    let depth = 0;
    let quote: string | null = null;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (quote) {
        if (ch === '\\') { i++; continue; }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2);
        if (end === -1) return { ok: false, error: 'Unclosed CSS comment' };
        i = end + 1;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth < 0) return { ok: false, error: 'Unexpected closing brace } in CSS' };
      }
    }
    if (depth !== 0) return { ok: false, error: 'Unbalanced braces { } in CSS' };
    return { ok: true };
  }
  return { ok: true };
}

function languageExtensionFor(lang: CodeLanguageId): Extension {
  switch (lang) {
    case 'html':
      return html();
    case 'css':
      return css();
    case 'js':
      return javascript();
    case 'ts':
      return javascript({ typescript: true });
    case 'jsx':
      return javascript({ jsx: true });
    case 'tsx':
      return javascript({ jsx: true, typescript: true });
    default:
      return [];
  }
}

const darkroomTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#0d0e11',
      color: '#e4e4e7',
      height: '100%',
      fontSize: '12px',
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    },
    '.cm-scroller': {
      overflow: 'auto',
      lineHeight: '1.55',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      caretColor: '#a3e635',
      padding: '6px 0',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#a3e635',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(163, 230, 53, 0.2)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(228, 228, 231, 0.04)',
    },
    '.cm-gutters': {
      backgroundColor: '#0d0e11',
      color: '#71717a',
      borderRight: '1px solid #22242a',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(228, 228, 231, 0.06)',
      color: '#e4e4e7',
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(163, 230, 53, 0.16)',
      outline: '1px solid rgba(163, 230, 53, 0.35)',
    },
    '.mi-cm-synced-line': {
      backgroundColor: 'rgba(163, 230, 53, 0.12)',
      boxShadow: 'inset 2px 0 0 #a3e635',
    },
    '.cm-panels': {
      backgroundColor: '#14151a',
      color: '#e4e4e7',
      borderTop: '1px solid #27272a',
      borderBottom: '1px solid #27272a',
    },
    '.cm-textfield': {
      backgroundColor: '#0d0e11',
      color: '#e4e4e7',
      border: '1px solid #3f3f46',
      borderRadius: '4px',
      padding: '2px 6px',
    },
    '.cm-button': {
      backgroundColor: '#27272a',
      backgroundImage: 'none',
      color: '#e4e4e7',
      border: '1px solid #3f3f46',
      borderRadius: '4px',
      padding: '2px 8px',
      cursor: 'pointer',
    },
  },
  { dark: true },
);

const darkroomHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#a3e635' },
  { tag: [tags.tagName, tags.typeName, tags.className], color: '#38bdf8' },
  { tag: [tags.attributeName, tags.propertyName], color: '#fbbf24' },
  { tag: [tags.string, tags.attributeValue], color: '#bef264' },
  { tag: [tags.number, tags.bool, tags.atom], color: '#fb923c' },
  { tag: [tags.comment, tags.meta], color: '#71717a', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.bracket], color: '#a1a1aa' },
  { tag: [tags.function(tags.variableName), tags.variableName], color: '#e4e4e7' },
]);

const setSyncedLineEffect = StateEffect.define<number | null>();
const syncedLineDeco = Decoration.line({ class: 'mi-cm-synced-line' });

const syncedLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setSyncedLineEffect)) {
        const lineNo = eff.value;
        if (!lineNo || lineNo < 1 || lineNo > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const builder = new RangeSetBuilder<Decoration>();
          const line = tr.state.doc.line(lineNo);
          builder.add(line.from, line.from, syncedLineDeco);
          next = builder.finish();
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export interface CodeMirrorEditorOptions {
  container: HTMLElement;
  file: string;
  doc: string;
  selectedLine?: number | null;
  debounceMs?: number;
  onSave: (file: string, content: string) => void;
  onSyntaxError?: (error: string | null) => void;
}

export class CodeMirrorEditorController {
  readonly #view: EditorView;
  readonly #langCompartment = new Compartment();
  readonly #onSave: (file: string, content: string) => void;
  readonly #onSyntaxError?: (error: string | null) => void;
  readonly #debounceMs: number;
  #file: string;
  #lastSavedDoc: string;
  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #suppressDocEvent = false;
  #disposed = false;

  constructor(opts: CodeMirrorEditorOptions) {
    this.#file = opts.file;
    this.#lastSavedDoc = opts.doc;
    this.#onSave = opts.onSave;
    this.#onSyntaxError = opts.onSyntaxError;
    this.#debounceMs = opts.debounceMs ?? 400;

    const saveKeymap = keymap.of([
      {
        key: 'Mod-s',
        run: () => {
          this.flushSave();
          return true;
        },
      },
      {
        key: 'Mod-f',
        run: (view) => {
          openSearchPanel(view);
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: opts.doc,
      extensions: [
        saveKeymap,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        search({ top: true }),
        highlightSelectionMatches(),
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
        this.#langCompartment.of(languageExtensionFor(detectCodeLanguage(opts.file))),
        syntaxHighlighting(darkroomHighlight),
        darkroomTheme,
        syncedLineField,
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !this.#suppressDocEvent && !this.#disposed) {
            this.#scheduleSave();
          }
        }),
      ],
    });

    this.#view = new EditorView({ state, parent: opts.container });
    if (opts.selectedLine) this.highlightLine(opts.selectedLine);
  }

  getValue(): string {
    return this.#view.state.doc.toString();
  }

  get file(): string {
    return this.#file;
  }

  setDocument(file: string, doc: string, selectedLine?: number | null): void {
    const fileChanged = file !== this.#file;
    this.#file = file;
    const current = this.getValue();
    if (fileChanged) {
      this.#view.dispatch({
        effects: this.#langCompartment.reconfigure(languageExtensionFor(detectCodeLanguage(file))),
      });
    }
    if (doc !== current) {
      this.#suppressDocEvent = true;
      this.#view.dispatch({
        changes: { from: 0, to: current.length, insert: doc },
      });
      this.#suppressDocEvent = false;
      this.#lastSavedDoc = doc;
      this.#onSyntaxError?.(null);
    }
    if (selectedLine !== undefined) {
      this.highlightLine(selectedLine);
    }
  }

  highlightLine(lineNo: number | null): void {
    const maxLines = this.#view.state.doc.lines;
    const valid = lineNo && lineNo >= 1 && lineNo <= maxLines ? lineNo : null;
    this.#view.dispatch({
      effects: setSyncedLineEffect.of(valid),
    });
    if (valid) {
      const line = this.#view.state.doc.line(valid);
      this.#view.dispatch({
        effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
      });
    }
  }

  flushSave(): boolean {
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#saveTimer = null;
    }
    if (this.#disposed) return false;
    const value = this.getValue();
    if (value === this.#lastSavedDoc) return false;
    const check = checkBasicSyntax(value, this.#file);
    if (!check.ok) {
      this.#onSyntaxError?.(check.error ?? 'Syntax error');
      return false;
    }
    this.#onSyntaxError?.(null);
    this.#lastSavedDoc = value;
    this.#onSave(this.#file, value);
    return true;
  }

  #scheduleSave(): void {
    if (this.#saveTimer) clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = null;
      this.flushSave();
    }, this.#debounceMs);
  }

  openSearch(): void {
    openSearchPanel(this.#view);
  }

  dispose(): void {
    this.#disposed = true;
    if (this.#saveTimer) {
      clearTimeout(this.#saveTimer);
      this.#saveTimer = null;
    }
    this.#view.destroy();
  }
}
