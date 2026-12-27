/**
 * Right Dock Panel: Code-First Property Inspector (`Design` | `Code & Diff`) + `Copy AI Context`.
 */

import { classUpdateForControl, extractClassTokens } from '../code-engine/tailwind-patch.js';
import type { SelectedNodeInfo } from '../code-engine/types.js';

export type InspectorTab = 'design' | 'code';

export interface InspectorCallbacks {
  onClassPatch: (add: string[], remove: (string | RegExp)[], label: string) => void;
  onReplaceClasses: (rawClasses: string) => void;
  onTextChange: (nextText: string) => void;
  onCopyAiContext: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreviewStyle: (styles: Record<string, string>) => void;
  onClearPreview: () => void;
}

const SPACING_STEPS = ['0', '2', '4', '6', '8', '10', '12'];
const RADIUS_CHIPS = ['rounded-none', 'rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-2xl', 'rounded-full'];
const FONT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl', 'text-4xl'];
const FONT_WEIGHTS = [
  { label: '400', cls: 'font-normal' },
  { label: '500', cls: 'font-medium' },
  { label: '600', cls: 'font-semibold' },
  { label: '700', cls: 'font-bold' },
];
const BG_SWATCHES = [
  { cls: 'bg-transparent', hex: 'transparent' },
  { cls: 'bg-zinc-950', hex: '#09090b' },
  { cls: 'bg-zinc-900', hex: '#18181b' },
  { cls: 'bg-zinc-800', hex: '#27272a' },
  { cls: 'bg-zinc-100', hex: '#f4f4f5' },
  { cls: 'bg-lime-400', hex: '#a3e635' },
  { cls: 'bg-emerald-500', hex: '#10b981' },
  { cls: 'bg-sky-500', hex: '#0ea5e9' },
  { cls: 'bg-rose-500', hex: '#f43f5e' },
];
const TEXT_SWATCHES = [
  { cls: 'text-white', hex: '#ffffff' },
  { cls: 'text-zinc-100', hex: '#f4f4f5' },
  { cls: 'text-zinc-400', hex: '#a1a1aa' },
  { cls: 'text-zinc-950', hex: '#09090b' },
  { cls: 'text-lime-400', hex: '#a3e635' },
  { cls: 'text-sky-400', hex: '#38bdf8' },
  { cls: 'text-amber-400', hex: '#fbbf24' },
  { cls: 'text-rose-400', hex: '#fb7185' },
];

export class CodeInspectorPanel {
  readonly element = document.createElement('div');
  readonly #tabsEl = document.createElement('div');
  readonly #bodyEl = document.createElement('div');
  readonly #callbacks: InspectorCallbacks;

  #tab: InspectorTab = 'design';
  #node: SelectedNodeInfo | null = null;
  #latestDiff = '';

  constructor(callbacks: InspectorCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-ed-panel';

    this.#tabsEl.className = 'mi-ed-tabs';
    for (const key of ['design', 'code'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-ed-tab';
      btn.dataset.tab = key;
      btn.textContent = key === 'design' ? 'Design' : 'Code & Diff';
      btn.addEventListener('click', () => {
        this.#tab = key;
        this.#render();
      });
      this.#tabsEl.append(btn);
    }

    this.#bodyEl.className = 'mi-ed-body';
    this.element.append(this.#tabsEl, this.#bodyEl);
    this.#render();
  }

  setNode(node: SelectedNodeInfo | null): void {
    this.#node = node;
    this.#render();
  }

  setDiff(diff: string): void {
    this.#latestDiff = diff;
    if (this.#tab === 'code') this.#render();
  }

  setTab(tab: InspectorTab): void {
    this.#tab = tab;
    this.#render();
  }

  #apply(controlKey: string, value: string, label: string): void {
    const { add, remove } = classUpdateForControl(controlKey, value);
    this.#callbacks.onClassPatch(add, remove, label);
  }

  #render(): void {
    for (const btn of this.#tabsEl.querySelectorAll('.mi-ed-tab')) {
      btn.classList.toggle('is-active', (btn as HTMLElement).dataset.tab === this.#tab);
    }
    this.#bodyEl.innerHTML = '';

    if (!this.#node) {
      this.#bodyEl.innerHTML = `
        <p class="mi-empty-hint">
          Select any element on the canvas to inspect Tailwind classes, layout, spacing, and live source diffs.
        </p>`;
      return;
    }

    const node = this.#node;
    const isReadonly = node.classMode === 'dynamic-readonly';

    // Header badge + actions (safe DOM construction)
    const header = document.createElement('div');
    header.className = 'mi-insp-section';

    const topRow = document.createElement('div');
    topRow.style.display = 'flex';
    topRow.style.alignItems = 'center';
    topRow.style.justifyContent = 'space-between';
    topRow.style.gap = '6px';
    topRow.style.marginBottom = '6px';

    const pill = document.createElement('span');
    pill.className = 'mi-code-pill';
    pill.textContent = `<${node.tag}>`;

    const aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = 'mi-btn mi-btn-sm mi-btn-primary';
    aiBtn.textContent = 'Copy AI Context';
    aiBtn.addEventListener('click', () => this.#callbacks.onCopyAiContext());
    topRow.append(pill, aiBtn);

    const locLine = document.createElement('div');
    locLine.style.fontFamily = 'var(--font-mono)';
    locLine.style.fontSize = '10.5px';
    locLine.style.color = 'var(--ink-muted)';
    locLine.style.wordBreak = 'break-all';
    locLine.textContent = `${node.loc.file}:${node.loc.line}:${node.loc.col}`;

    const isProtectedHtmlRoot = node.tag === 'html' || node.tag === 'head' || node.tag === 'body';
    const actionRow = document.createElement('div');
    actionRow.className = 'mi-insp-actions';

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'mi-btn mi-btn-sm';
    dupBtn.textContent = 'Duplicate';
    dupBtn.title = 'Duplicate element (Ctrl+D)';
    dupBtn.disabled = isProtectedHtmlRoot;
    dupBtn.addEventListener('click', () => this.#callbacks.onDuplicate());

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mi-btn mi-btn-sm mi-btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.title = 'Delete element (Del)';
    delBtn.disabled = isProtectedHtmlRoot;
    delBtn.addEventListener('click', () => this.#callbacks.onDelete());

    actionRow.append(dupBtn, delBtn);
    header.append(topRow, locLine, actionRow);
    this.#bodyEl.append(header);

    if (this.#tab === 'code') {
      this.#renderCodeTab(node, isReadonly);
      return;
    }

    if (isReadonly) {
      const banner = document.createElement('div');
      banner.className = 'mi-readonly-banner';
      banner.textContent = 'Dynamic class expression detected. Visual editing is locked to protect JSX logic — use Copy AI Context to delegate.';
      this.#bodyEl.append(banner);
      return;
    }

    const parsed = extractClassTokens(node.className);

    // Inline Text quick input
    if (node.hasTextOnly) {
      const textSec = makeSection('Content');
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'mi-insp-input';
      input.value = node.text;
      input.setAttribute('aria-label', 'Element text content');
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.#callbacks.onTextChange(input.value);
        }
      });
      input.addEventListener('blur', () => {
        if (input.value !== node.text) this.#callbacks.onTextChange(input.value);
      });
      textSec.append(input);
      this.#bodyEl.append(textSec);
    }

    // Layout
    const layoutSec = makeSection('Layout');
    layoutSec.append(
      this.#chipRow('Display', ['block', 'flex', 'grid'], parsed.display, (v) => this.#apply('display', v, `Display ${v}`)),
      this.#chipRow('Dir', ['row', 'col'], parsed.flexDirection, (v) => this.#apply('flexDirection', v, `Flex ${v}`)),
      this.#chipRow('Align', ['items-start', 'items-center', 'items-end', 'items-stretch'], parsed.alignItems, (v) => this.#apply('alignItems', v, v), (v) => v.replace('items-', '')),
      this.#chipRow('Justify', ['justify-start', 'justify-center', 'justify-end', 'justify-between'], parsed.justifyContent, (v) => this.#apply('justifyContent', v, v), (v) => v.replace('justify-', '')),
      this.#chipRow('Gap', SPACING_STEPS.slice(0, 5), parsed.gap.replace('gap-', ''), (v) => this.#apply('gap', v, `Gap ${v}`)),
    );
    this.#bodyEl.append(layoutSec);

    // Sizing
    const sizeSec = makeSection('Sizing');
    sizeSec.append(
      this.#chipRow('Width', ['fixed', 'hug', 'fill'], parsed.widthMode, (v) => this.#apply('widthMode', v, `Width ${v}`)),
      this.#chipRow('Height', ['fixed', 'hug', 'fill'], parsed.heightMode, (v) => this.#apply('heightMode', v, `Height ${v}`)),
    );
    this.#bodyEl.append(sizeSec);

    // Spacing (Padding Box Model)
    const spaceSec = makeSection('Padding (Tailwind scale)');
    const box = document.createElement('div');
    box.className = 'mi-box-model';
    const makePadInput = (cls: string, side: 'pt' | 'pr' | 'pb' | 'pl', val: string) => {
      const inp = document.createElement('input');
      inp.className = cls;
      inp.type = 'text';
      inp.value = val;
      inp.placeholder = side;
      inp.title = `${side}-*`;
      inp.addEventListener('change', () => this.#apply(side, inp.value.trim(), `${side}-${inp.value.trim()}`));
      return inp;
    };
    const centerLabel = document.createElement('span');
    centerLabel.className = 'mi-box-center';
    centerLabel.textContent = 'PAD';
    box.append(
      makePadInput('mi-box-top', 'pt', parsed.padding.top),
      makePadInput('mi-box-left', 'pl', parsed.padding.left),
      centerLabel,
      makePadInput('mi-box-right', 'pr', parsed.padding.right),
      makePadInput('mi-box-bottom', 'pb', parsed.padding.bottom),
    );
    spaceSec.append(box);
    const padQuick = document.createElement('div');
    padQuick.style.marginTop = '6px';
    padQuick.append(
      this.#chipRow('All p-*', SPACING_STEPS, parsed.padding.top === parsed.padding.left && parsed.padding.top === parsed.padding.right && parsed.padding.top === parsed.padding.bottom ? parsed.padding.top : '', (v) => this.#apply('p', v, `Padding p-${v}`)),
    );
    spaceSec.append(padQuick);
    this.#bodyEl.append(spaceSec);

    // Typography
    const typeSec = makeSection('Typography');
    const sizeSelect = document.createElement('select');
    sizeSelect.className = 'mi-insp-select';
    sizeSelect.innerHTML = `<option value="">default</option>` + FONT_SIZES.map((s) => `<option value="${s}"${parsed.fontSize === s ? ' selected' : ''}>${s}</option>`).join('');
    sizeSelect.addEventListener('change', () => this.#apply('fontSize', sizeSelect.value, `Font size ${sizeSelect.value}`));
    typeSec.append(labeledRow('Size', sizeSelect));
    typeSec.append(
      this.#chipRow('Weight', FONT_WEIGHTS.map((w) => w.cls), parsed.fontWeight, (v) => this.#apply('fontWeight', v, v), (v) => FONT_WEIGHTS.find((w) => w.cls === v)?.label ?? v),
      this.#chipRow('Align', ['text-left', 'text-center', 'text-right'], parsed.textAlign, (v) => this.#apply('textAlign', v, v), (v) => v.replace('text-', '')),
      this.#swatchRow('Ink', TEXT_SWATCHES, parsed.textColor, (v) => this.#apply('textColor', v, v)),
    );
    this.#bodyEl.append(typeSec);

    // Surface & Borders
    const surfSec = makeSection('Surface & Radius');
    surfSec.append(
      this.#swatchRow('Fill', BG_SWATCHES, parsed.bgColor, (v) => this.#apply('bgColor', v, v)),
      this.#chipRow('Radius', RADIUS_CHIPS, parsed.radius, (v) => this.#apply('radius', v, v), (v) => v.replace('rounded-', '')),
    );
    this.#bodyEl.append(surfSec);
  }

  #renderCodeTab(node: SelectedNodeInfo, isReadonly: boolean): void {
    const clsSec = makeSection('Classes');
    const ta = document.createElement('textarea');
    ta.className = 'mi-insp-textarea';
    ta.value = node.className;
    ta.disabled = isReadonly;
    ta.setAttribute('aria-label', 'Tailwind class list');
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'mi-btn mi-btn-sm mi-btn-secondary';
    applyBtn.style.marginTop = '6px';
    applyBtn.textContent = 'Apply Classes';
    applyBtn.disabled = isReadonly;
    applyBtn.addEventListener('click', () => this.#callbacks.onReplaceClasses(ta.value));
    clsSec.append(ta, applyBtn);
    this.#bodyEl.append(clsSec);

    const diffSec = makeSection('Latest Diff');
    const pre = document.createElement('pre');
    pre.className = 'mi-diff-pre';
    if (!this.#latestDiff) {
      pre.textContent = 'No edits yet.';
    } else {
      pre.innerHTML = this.#latestDiff
        .split('\n')
        .map((line) => {
          const esc = escapeHtml(line);
          if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
            return `<span class="mi-diff-hdr">${esc}</span>`;
          }
          if (line.startsWith('+')) return `<span class="mi-diff-add">${esc}</span>`;
          if (line.startsWith('-')) return `<span class="mi-diff-del">${esc}</span>`;
          return esc;
        })
        .join('\n');
    }
    diffSec.append(pre);
    this.#bodyEl.append(diffSec);
  }

  #chipRow(
    label: string,
    options: readonly string[],
    active: string,
    onPick: (val: string) => void,
    format: (val: string) => string = (v) => v,
  ): HTMLElement {
    const group = document.createElement('div');
    group.className = 'mi-chip-group';
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-chip${active === opt ? ' is-active' : ''}`;
      btn.textContent = format(opt);
      btn.addEventListener('click', () => onPick(opt));
      btn.addEventListener('mouseenter', () => {
        if (label === 'All p-*' && this.#node) {
          this.#callbacks.onPreviewStyle({ padding: `${Number(opt) * 4}px` });
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (label === 'All p-*') this.#callbacks.onClearPreview();
      });
      group.append(btn);
    }
    return labeledRow(label, group);
  }

  #swatchRow(
    label: string,
    swatches: ReadonlyArray<{ cls: string; hex: string }>,
    active: string,
    onPick: (cls: string) => void,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'mi-swatch-row';
    for (const sw of swatches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-swatch${active === sw.cls ? ' is-active' : ''}`;
      btn.style.background = sw.hex === 'transparent' ? 'repeating-conic-gradient(#3f3f46 0% 25%, #18181b 0% 50%) 50%/8px 8px' : sw.hex;
      btn.title = sw.cls;
      btn.setAttribute('aria-label', sw.cls);
      btn.addEventListener('click', () => onPick(sw.cls));
      row.append(btn);
    }
    return labeledRow(label, row);
  }
}

function makeSection(title: string): HTMLElement {
  const sec = document.createElement('div');
  sec.className = 'mi-insp-section';
  const h = document.createElement('h3');
  h.className = 'mi-insp-title';
  h.textContent = title;
  sec.append(h);
  return sec;
}

function labeledRow(label: string, control: HTMLElement): HTMLElement {
  const row = document.createElement('div');
  row.className = 'mi-insp-row';
  const lbl = document.createElement('span');
  lbl.className = 'mi-insp-label';
  lbl.textContent = label;
  row.append(lbl, control);
  return row;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}
