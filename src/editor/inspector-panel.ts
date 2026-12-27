/**
 * Right Dock Panel: Code-First Property Inspector (`Design` | `Code & Diff`) + `Copy AI Context`.
 */

import { classifyContrast, contrastRatio } from '../code-engine/craft-auditor.js';
import {
  compileMotion,
  compileSpringLinear,
  DEFAULT_MOTION_SPEC,
  sanitizeCssIdent,
  SCROLL_RANGE_PRESETS,
  SPRING_PRESETS,
} from '../code-engine/motion-compiler.js';
import type { DesignSuggestion } from '../code-engine/audit-autofix.js';
import type { CssVariableEntry } from '../code-engine/css-patcher.js';
import type { JsxPropEntry } from '../code-engine/ast-patcher.js';
import {
  BREAKPOINT_PREFIXES,
  classUpdateForControl,
  extractClassTokens,
  type BreakpointPrefix,
} from '../code-engine/tailwind-patch.js';
import type {
  AuditFinding,
  AuditReport,
  MotionEffectKind,
  MotionEasingMode,
  MotionScrollTimeline,
  MotionSpec,
  SelectedNodeInfo,
  SurfaceEffectKind,
  WaapiAction,
  WaapiState,
} from '../code-engine/types.js';

export type InspectorTab = 'design' | 'motion' | 'audit' | 'code';

export interface InspectorCallbacks {
  onClassPatch: (add: string[], remove: (string | RegExp)[], label: string) => void;
  onReplaceClasses: (rawClasses: string) => void;
  onTextChange: (nextText: string) => void;
  onCopyAiContext: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onPreviewStyle: (styles: Record<string, string>) => void;
  onClearPreview: () => void;
  onPreviewMotion?: (spec: MotionSpec) => void;
  onClearMotionPreview?: () => void;
  onApplyMotion?: (spec: MotionSpec) => void;
  onRemoveMotion?: () => void;
  onCopyMotionCss?: (spec: MotionSpec) => void;
  onWaapiControl?: (action: WaapiAction, opts?: { rate?: number; progress?: number }) => void;
  onRequestAudit?: () => void;
  onSelectAuditTarget?: (id: string) => void;
  onAutoFixFinding?: (finding: AuditFinding) => void;
  onApplySuggestion?: (suggestion: DesignSuggestion) => void;
  onPatchCssVar?: (file: string, name: string, value: string, scope?: string) => void;
  onPatchJsxProp?: (name: string, kind: 'string' | 'number' | 'boolean' | 'remove', value: string | number | boolean) => void;
}

const FIXABLE_RULES = new Set(['TOUCH', 'THAI', 'WCAG', 'ALT', 'MD306', 'OVERFLOW', 'MD002']);
const THAI_RE = /[\u0E00-\u0E7F]/;
const BORDER_WIDTHS = [
  { label: '0', cls: 'border-0' },
  { label: '1px', cls: 'border' },
  { label: '2px', cls: 'border-2' },
];
const SHADOW_STEPS = ['shadow-none', 'shadow-sm', 'shadow-md', 'shadow-lg'];
const LEADING_STEPS = ['leading-tight', 'leading-snug', 'leading-normal', 'leading-relaxed'];
const TRACKING_STEPS = ['tracking-tight', 'tracking-normal', 'tracking-wide'];
const FONT_PAIRINGS = [
  { label: 'Default', cls: '' },
  { label: 'IBM Plex Sans Thai + Jakarta', cls: 'font-sans' },
  { label: 'Editorial Serif', cls: 'font-serif' },
  { label: 'JetBrains Mono', cls: 'font-mono' },
];
const OPACITY_STEPS = ['opacity-100', 'opacity-80', 'opacity-60', 'opacity-40'];
const SPACING_STEPS = ['0', '2', '4', '6', '8', '10', '12'];
const RADIUS_CHIPS = ['rounded-none', 'rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-2xl', 'rounded-full'];
const FONT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl', 'text-4xl', 'text-5xl'];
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
  #breakpoint: BreakpointPrefix = '';
  #node: SelectedNodeInfo | null = null;
  #latestDiff = '';
  #motionSpec: MotionSpec = { ...DEFAULT_MOTION_SPEC, spring: { ...DEFAULT_MOTION_SPEC.spring }, surface: [] };
  #waapi: WaapiState = { count: 0, playing: false, rate: 1, progress: 0, durationMs: 400 };
  #auditReport: AuditReport | null = null;
  #auditFilter: 'all' | 'error' | 'warn' = 'all';
  #cssVars: Array<CssVariableEntry & { file: string }> = [];
  #jsxProps: JsxPropEntry[] = [];
  #suggestions: DesignSuggestion[] = [];

  constructor(callbacks: InspectorCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-ed-panel';

    this.#tabsEl.className = 'mi-ed-tabs';
    const tabDefs: ReadonlyArray<{ key: InspectorTab; label: string }> = [
      { key: 'design', label: 'Design' },
      { key: 'motion', label: 'Motion' },
      { key: 'audit', label: 'Audit' },
      { key: 'code', label: 'Code' },
    ];
    for (const def of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-ed-tab';
      btn.dataset.tab = def.key;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        this.#tab = def.key;
        if (def.key === 'audit') this.#callbacks.onRequestAudit?.();
        this.#render();
      });
      this.#tabsEl.append(btn);
    }

    this.#bodyEl.className = 'mi-ed-body';
    this.element.append(this.#tabsEl, this.#bodyEl);
    this.#render();
  }

  setNode(node: SelectedNodeInfo | null): void {
    const prevId = this.#node?.id ?? null;
    this.#node = node;
    if (node && node.id !== prevId) {
      const defaultKey = node.motionKey || sanitizeCssIdent(`${node.tag}-${node.loc.line}-${node.loc.col}`) || 'fx-node';
      this.#motionSpec = {
        ...this.#motionSpec,
        key: defaultKey,
      };
    }
    this.#render();
  }

  setDiff(diff: string): void {
    this.#latestDiff = diff;
    if (this.#tab === 'code') this.#render();
  }

  setWaapiState(state: WaapiState): void {
    this.#waapi = state;
    if (this.#tab === 'motion') this.#render();
  }

  setAuditReport(report: AuditReport | null): void {
    this.#auditReport = report;
    if (this.#tab === 'audit') this.#render();
  }

  setCssVariables(vars: Array<CssVariableEntry & { file: string }>): void {
    this.#cssVars = vars;
    if (this.#tab === 'design') this.#render();
  }

  setJsxProps(props: JsxPropEntry[]): void {
    this.#jsxProps = props;
    if (this.#tab === 'design') this.#render();
  }

  setSuggestions(suggestions: DesignSuggestion[]): void {
    this.#suggestions = suggestions;
    if (this.#tab === 'design') this.#render();
  }

  setTab(tab: InspectorTab): void {
    this.#tab = tab;
    if (tab === 'audit') this.#callbacks.onRequestAudit?.();
    this.#render();
  }

  #apply(controlKey: string, value: string, label: string): void {
    const { add, remove } = classUpdateForControl(controlKey, value, this.#breakpoint);
    const bpLabel = this.#breakpoint ? `${this.#breakpoint} ` : '';
    this.#callbacks.onClassPatch(add, remove, `${bpLabel}${label}`);
  }

  #render(): void {
    for (const btn of this.#tabsEl.querySelectorAll('.mi-ed-tab')) {
      btn.classList.toggle('is-active', (btn as HTMLElement).dataset.tab === this.#tab);
    }
    this.#bodyEl.innerHTML = '';

    if (this.#tab === 'audit') {
      this.#renderAuditTab();
      return;
    }

    if (this.#tab === 'motion') {
      this.#renderMotionTab();
      return;
    }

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

    const parsed = extractClassTokens(node.className, this.#breakpoint);
    const hasThai = THAI_RE.test(node.text || '');

    // Responsive Breakpoint Switcher
    const bpSec = makeSection('Breakpoint Scope');
    const bpGroup = document.createElement('div');
    bpGroup.className = 'mi-chip-group';
    for (const bp of BREAKPOINT_PREFIXES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-chip${this.#breakpoint === bp.id ? ' is-active' : ''}`;
      btn.textContent = bp.label;
      btn.title = bp.id ? `Edit ${bp.id} responsive classes without overwriting mobile base` : 'Edit mobile base classes';
      btn.setAttribute('aria-pressed', String(this.#breakpoint === bp.id));
      btn.addEventListener('click', () => {
        this.#breakpoint = bp.id;
        this.#render();
      });
      bpGroup.append(btn);
    }
    bpSec.append(bpGroup);
    this.#bodyEl.append(bpSec);

    // Offline Design Advisor chips
    if (this.#suggestions.length > 0 && this.#callbacks.onApplySuggestion) {
      const advSec = makeSection('Design Advisor');
      const advGroup = document.createElement('div');
      advGroup.className = 'mi-advisor-list';
      for (const s of this.#suggestions.slice(0, 3)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `mi-advisor-chip${s.severity === 'warn' ? ' is-warn' : ''}`;
        chip.textContent = s.label;
        chip.title = s.reason;
        chip.addEventListener('click', () => this.#callbacks.onApplySuggestion?.(s));
        advGroup.append(chip);
      }
      advSec.append(advGroup);
      this.#bodyEl.append(advSec);
    }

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

    // Margin Box Model
    const marginSec = makeSection('Margin (Tailwind scale)');
    const mBox = document.createElement('div');
    mBox.className = 'mi-box-model';
    const makeMarginInput = (cls: string, side: 'mt' | 'mr' | 'mb' | 'ml', val: string) => {
      const inp = document.createElement('input');
      inp.className = cls;
      inp.type = 'text';
      inp.value = val;
      inp.placeholder = side;
      inp.title = `${side}-*`;
      inp.addEventListener('change', () => this.#apply(side, inp.value.trim(), `${side}-${inp.value.trim()}`));
      return inp;
    };
    const mCenter = document.createElement('span');
    mCenter.className = 'mi-box-center';
    mCenter.textContent = 'MAR';
    mBox.append(
      makeMarginInput('mi-box-top', 'mt', parsed.margin.top),
      makeMarginInput('mi-box-left', 'ml', parsed.margin.left),
      mCenter,
      makeMarginInput('mi-box-right', 'mr', parsed.margin.right),
      makeMarginInput('mi-box-bottom', 'mb', parsed.margin.bottom),
    );
    marginSec.append(mBox);
    this.#bodyEl.append(marginSec);

    // Typography
    const typeSec = makeSection('Typography');
    const fontSel = document.createElement('select');
    fontSel.className = 'mi-insp-select';
    fontSel.setAttribute('aria-label', 'Font pairing');
    for (const fp of FONT_PAIRINGS) {
      const opt = document.createElement('option');
      opt.value = fp.cls;
      opt.textContent = fp.label;
      opt.selected = parsed.fontFamily === fp.cls;
      fontSel.append(opt);
    }
    fontSel.addEventListener('change', () => {
      if (hasThai && fontSel.value) {
        const update = classUpdateForControl('fontFamily', fontSel.value, this.#breakpoint);
        this.#callbacks.onClassPatch([...update.add, 'tracking-normal'], [...update.remove, /^tracking-/], `Font ${fontSel.value} (Thai lock)`);
      } else {
        this.#apply('fontFamily', fontSel.value, `Font ${fontSel.value}`);
      }
    });
    typeSec.append(labeledRow('Font', fontSel));

    const sizeSelect = document.createElement('select');
    sizeSelect.className = 'mi-insp-select';
    sizeSelect.setAttribute('aria-label', 'Font size');
    const defaultSizeOpt = document.createElement('option');
    defaultSizeOpt.value = '';
    defaultSizeOpt.textContent = 'default';
    sizeSelect.append(defaultSizeOpt);
    for (const s of FONT_SIZES) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      opt.selected = parsed.fontSize === s;
      sizeSelect.append(opt);
    }
    sizeSelect.addEventListener('change', () => this.#apply('fontSize', sizeSelect.value, `Font size ${sizeSelect.value}`));
    typeSec.append(labeledRow('Size', sizeSelect));
    typeSec.append(
      this.#chipRow('Weight', FONT_WEIGHTS.map((w) => w.cls), parsed.fontWeight, (v) => this.#apply('fontWeight', v, v), (v) => FONT_WEIGHTS.find((w) => w.cls === v)?.label ?? v),
      this.#chipRow('Align', ['text-left', 'text-center', 'text-right'], parsed.textAlign, (v) => this.#apply('textAlign', v, v), (v) => v.replace('text-', '')),
      this.#chipRow('Lead', LEADING_STEPS, parsed.leading, (v) => this.#apply('leading', v, v), (v) => v.replace('leading-', '')),
      this.#chipRow('Track', hasThai ? ['tracking-normal'] : TRACKING_STEPS, hasThai ? 'tracking-normal' : parsed.tracking, (v) => this.#apply('tracking', v, v), (v) => v.replace('tracking-', '')),
      this.#swatchRow('Ink', TEXT_SWATCHES, parsed.textColor, (v) => this.#apply('textColor', v, v)),
      this.#customColorRow('Ink Hex', 'text', parsed.textColor),
    );
    if (hasThai) {
      const thaiNote = document.createElement('div');
      thaiNote.className = 'mi-motion-note';
      thaiNote.textContent = 'Thai text detected: tracking-normal (letter-spacing: 0) locked automatically.';
      typeSec.append(thaiNote);
    }
    const tabLabel = document.createElement('label');
    tabLabel.className = 'mi-check-row';
    const tabCheck = document.createElement('input');
    tabCheck.type = 'checkbox';
    tabCheck.checked = parsed.tabularNums;
    tabCheck.addEventListener('change', () => this.#apply('tabularNums', tabCheck.checked ? 'on' : 'off', 'tabular-nums'));
    tabLabel.append(tabCheck, document.createTextNode('tabular-nums (aligned digits)'));
    typeSec.append(tabLabel);
    this.#bodyEl.append(typeSec);

    // Surface, Color Picker, Border, Shadow, Opacity & Radius
    const surfSec = makeSection('Surface, Border & Shadow');
    surfSec.append(
      this.#swatchRow('Fill', BG_SWATCHES, parsed.bgColor, (v) => this.#apply('bgColor', v, v)),
      this.#customColorRow('Fill Hex', 'bg', parsed.bgColor),
      this.#chipRow('Opacity', OPACITY_STEPS, parsed.opacity, (v) => this.#apply('opacity', v, v), (v) => `${v.replace('opacity-', '')}%`),
      this.#chipRow('Border', BORDER_WIDTHS.map((b) => b.cls), parsed.borderWidth, (v) => this.#apply('borderWidth', v, v), (v) => BORDER_WIDTHS.find((b) => b.cls === v)?.label ?? v),
      this.#customColorRow('Border C', 'border', parsed.borderColor),
      this.#chipRow('Shadow', SHADOW_STEPS, parsed.shadow, (v) => this.#apply('shadow', v, v), (v) => v.replace('shadow-', '')),
      this.#chipRow('Radius', RADIUS_CHIPS, parsed.radius, (v) => this.#apply('radius', v, v), (v) => v.replace('rounded-', '')),
    );
    this.#bodyEl.append(surfSec);

    // React JSX Props Section (auto-shown on .tsx/.jsx)
    const isJsx = node.loc.file.endsWith('.tsx') || node.loc.file.endsWith('.jsx');
    if (isJsx && this.#callbacks.onPatchJsxProp) {
      const propSec = makeSection('React Props');
      if (this.#jsxProps.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'mi-motion-note';
        empty.textContent = 'No static JSX props on this element.';
        propSec.append(empty);
      } else {
        for (const p of this.#jsxProps) {
          if (p.name === 'className' || p.name === 'class') continue;
          if (!p.editable) {
            const lockedRow = document.createElement('div');
            lockedRow.className = 'mi-insp-row';
            const lbl = document.createElement('span');
            lbl.className = 'mi-insp-label';
            lbl.textContent = p.name;
            const badge = document.createElement('span');
            badge.className = 'mi-tree-lock';
            badge.textContent = `${p.kind} (locked)`;
            badge.title = p.value;
            lockedRow.append(lbl, badge);
            propSec.append(lockedRow);
            continue;
          }
          const inp = document.createElement('input');
          inp.className = 'mi-insp-input';
          if (p.kind === 'boolean') {
            inp.type = 'checkbox';
            inp.checked = p.value === 'true';
            inp.style.width = 'auto';
            inp.addEventListener('change', () => this.#callbacks.onPatchJsxProp?.(p.name, 'boolean', inp.checked));
          } else {
            inp.type = p.kind === 'number' ? 'number' : 'text';
            inp.value = p.value;
            inp.addEventListener('change', () => {
              const val = p.kind === 'number' ? Number(inp.value) : inp.value;
              this.#callbacks.onPatchJsxProp?.(p.name, p.kind === 'number' ? 'number' : 'string', val);
            });
          }
          propSec.append(labeledRow(p.name, inp));
        }
      }
      this.#bodyEl.append(propSec);
    }

    // CSS Tokens (`@theme` / `:root`)
    if (this.#cssVars.length > 0 && this.#callbacks.onPatchCssVar) {
      const tokSec = makeSection('Design Tokens (@theme / :root)');
      for (const v of this.#cssVars.slice(0, 12)) {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'mi-insp-input';
        inp.value = v.value;
        inp.title = `${v.file} (${v.scope})`;
        inp.setAttribute('aria-label', v.name);
        inp.addEventListener('change', () => {
          const nextVal = inp.value.trim();
          if (nextVal && nextVal !== v.value) {
            this.#callbacks.onPatchCssVar?.(v.file, v.name, nextVal, v.scope);
          }
        });
        tokSec.append(labeledRow(v.name.replace(/^--/, ''), inp));
      }
      this.#bodyEl.append(tokSec);
    }
  }

  #renderMotionTab(): void {
    // 1. WAAPI Slow-Motion Playhead (always visible even without selection)
    const playSec = makeSection('WAAPI Playhead');
    const playRow = document.createElement('div');
    playRow.className = 'mi-playhead-row';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'mi-btn mi-btn-sm mi-btn-secondary';
    playBtn.textContent = this.#waapi.playing ? 'Pause' : 'Play';
    playBtn.addEventListener('click', () => {
      this.#callbacks.onWaapiControl?.(this.#waapi.playing ? 'pause' : 'play');
    });
    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'mi-btn mi-btn-sm';
    replayBtn.textContent = 'Replay';
    replayBtn.addEventListener('click', () => this.#callbacks.onWaapiControl?.('replay'));
    playRow.append(playBtn, replayBtn);
    playSec.append(playRow);

    const rateGroup = document.createElement('div');
    rateGroup.className = 'mi-chip-group';
    for (const rate of [0.25, 0.5, 1] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-chip${Math.abs(this.#waapi.rate - rate) < 0.01 ? ' is-active' : ''}`;
      btn.textContent = `${rate}x`;
      btn.addEventListener('click', () => {
        this.#waapi = { ...this.#waapi, rate };
        this.#callbacks.onWaapiControl?.('rate', { rate });
        this.#render();
      });
      rateGroup.append(btn);
    }
    playSec.append(labeledRow('Speed', rateGroup));

    const scrubRow = document.createElement('div');
    scrubRow.className = 'mi-range-row';
    const scrubLbl = document.createElement('span');
    scrubLbl.className = 'mi-insp-label';
    scrubLbl.textContent = 'Scrub';
    const scrubInput = document.createElement('input');
    scrubInput.type = 'range';
    scrubInput.min = '0';
    scrubInput.max = '100';
    scrubInput.value = String(Math.round(this.#waapi.progress * 100));
    scrubInput.setAttribute('aria-label', 'Animation timeline scrub percentage');
    const scrubVal = document.createElement('span');
    scrubVal.className = 'mi-range-val';
    scrubVal.textContent = `${Math.round(this.#waapi.progress * 100)}%`;
    scrubInput.addEventListener('input', () => {
      const pct = Number(scrubInput.value);
      scrubVal.textContent = `${pct}%`;
      this.#callbacks.onWaapiControl?.('seek', { progress: pct / 100 });
    });
    scrubRow.append(scrubLbl, scrubInput, scrubVal);
    playSec.append(scrubRow);

    const waapiMeta = document.createElement('div');
    waapiMeta.className = 'mi-motion-note';
    waapiMeta.style.fontVariantNumeric = 'tabular-nums';
    waapiMeta.textContent = this.#waapi.reducedMotion
      ? `${this.#waapi.count} active anim · OS Reduced Motion ON`
      : `${this.#waapi.count} active anim · ${this.#waapi.durationMs}ms window`;
    playSec.append(waapiMeta);
    this.#bodyEl.append(playSec);

    if (!this.#node) {
      const empty = document.createElement('p');
      empty.className = 'mi-empty-hint';
      empty.textContent = 'Select any element on the canvas to author compositor-only CSS motion (0 kB JS exported).';
      this.#bodyEl.append(empty);
      return;
    }

    const node = this.#node;
    const spec = this.#motionSpec;
    const compiled = compileMotion(spec);

    // Header badge + 0 kB JS guarantee
    const hdr = document.createElement('div');
    hdr.className = 'mi-insp-section';
    const hdrTop = document.createElement('div');
    hdrTop.style.display = 'flex';
    hdrTop.style.alignItems = 'center';
    hdrTop.style.justifyContent = 'space-between';
    hdrTop.style.gap = '6px';
    const tagPill = document.createElement('span');
    tagPill.className = 'mi-code-pill';
    tagPill.textContent = `<${node.tag}>`;
    const zeroJs = document.createElement('span');
    zeroJs.className = 'mi-zero-js-pill';
    zeroJs.textContent = '0 kB JS';
    hdrTop.append(tagPill, zeroJs);
    hdr.append(hdrTop);
    if (node.motionKey) {
      const note = document.createElement('div');
      note.className = 'mi-motion-note';
      note.textContent = `Applied: data-mi-fx="${node.motionKey}"`;
      hdr.append(note);
    }
    this.#bodyEl.append(hdr);

    // Effect Preset
    const fxSec = makeSection('Entrance Effect');
    const fxOptions: ReadonlyArray<{ id: MotionEffectKind; label: string }> = [
      { id: 'none', label: 'None' },
      { id: 'fade-in', label: 'Fade' },
      { id: 'slide-up', label: 'Slide ↑' },
      { id: 'slide-down', label: 'Slide ↓' },
      { id: 'scale-in', label: 'Scale' },
      { id: 'clip-wipe', label: 'Wipe' },
    ];
    fxSec.append(
      this.#chipRow(
        'Effect',
        fxOptions.map((o) => o.id),
        spec.effect,
        (v) => {
          this.#motionSpec = { ...spec, effect: v as MotionEffectKind };
          this.#callbacks.onPreviewMotion?.(this.#motionSpec);
          this.#render();
        },
        (v) => fxOptions.find((o) => o.id === v)?.label ?? v,
      ),
    );
    this.#bodyEl.append(fxSec);

    // Easing & Spring (`linear()`)
    const easeSec = makeSection('Easing & Spring linear()');
    const easeOptions: ReadonlyArray<{ id: MotionEasingMode; label: string }> = [
      { id: 'ease-out', label: 'Ease Out' },
      { id: 'spring', label: 'Spring' },
      { id: 'exit-fast', label: 'Exit' },
    ];
    easeSec.append(
      this.#chipRow(
        'Curve',
        easeOptions.map((o) => o.id),
        spec.easingMode,
        (v) => {
          this.#motionSpec = { ...spec, easingMode: v as MotionEasingMode };
          this.#render();
        },
        (v) => easeOptions.find((o) => o.id === v)?.label ?? v,
      ),
    );

    if (spec.easingMode === 'spring') {
      const springOut = compileSpringLinear(spec.spring, 20);
      easeSec.append(createSpringCurveSvg(springOut.samples));
      const presetsRow = document.createElement('div');
      presetsRow.className = 'mi-chip-group';
      for (const p of SPRING_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mi-chip';
        btn.textContent = p.label;
        btn.addEventListener('click', () => {
          this.#motionSpec = { ...spec, spring: { ...p.config } };
          this.#callbacks.onPreviewMotion?.(this.#motionSpec);
          this.#render();
        });
        presetsRow.append(btn);
      }
      easeSec.append(labeledRow('Preset', presetsRow));
      easeSec.append(
        this.#rangeRow('Stiff', spec.spring.stiffness, 60, 600, 10, (v) => `${v}`, (v) => {
          this.#motionSpec = { ...this.#motionSpec, spring: { ...this.#motionSpec.spring, stiffness: v } };
          this.#render();
        }),
        this.#rangeRow('Damp', spec.spring.damping, 8, 60, 1, (v) => `${v}`, (v) => {
          this.#motionSpec = { ...this.#motionSpec, spring: { ...this.#motionSpec.spring, damping: v } };
          this.#render();
        }),
        this.#rangeRow('Mass', spec.spring.mass, 0.5, 3, 0.1, (v) => v.toFixed(1), (v) => {
          this.#motionSpec = { ...this.#motionSpec, spring: { ...this.#motionSpec.spring, mass: v } };
          this.#render();
        }),
      );
      const settleNote = document.createElement('div');
      settleNote.className = 'mi-motion-note';
      settleNote.textContent = `Auto settle: ${springOut.durationMs}ms · CSS linear()`;
      easeSec.append(settleNote);
    } else {
      easeSec.append(
        this.#rangeRow('Duration', spec.durationMs, 80, 1200, 20, (v) => `${v}ms`, (v) => {
          this.#motionSpec = { ...this.#motionSpec, durationMs: v };
        }),
      );
    }
    easeSec.append(
      this.#rangeRow('Delay', spec.delayMs, 0, 800, 20, (v) => `${v}ms`, (v) => {
        this.#motionSpec = { ...this.#motionSpec, delayMs: v };
      }),
    );
    this.#bodyEl.append(easeSec);

    // Scroll-Driven Animations
    const scrollSec = makeSection('Scroll-Driven (CSS)');
    const tlOpts: ReadonlyArray<{ id: MotionScrollTimeline; label: string }> = [
      { id: 'none', label: 'Off' },
      { id: 'scroll', label: 'scroll()' },
      { id: 'view', label: 'view()' },
    ];
    scrollSec.append(
      this.#chipRow(
        'Timeline',
        tlOpts.map((o) => o.id),
        spec.scrollTimeline,
        (v) => {
          this.#motionSpec = { ...spec, scrollTimeline: v as MotionScrollTimeline };
          this.#render();
        },
        (v) => tlOpts.find((o) => o.id === v)?.label ?? v,
      ),
    );
    if (spec.scrollTimeline !== 'none') {
      const rangeSel = document.createElement('select');
      rangeSel.className = 'mi-insp-select';
      rangeSel.setAttribute('aria-label', 'Scroll animation range');
      for (const r of SCROLL_RANGE_PRESETS) {
        const opt = document.createElement('option');
        opt.value = r;
        opt.textContent = r;
        opt.selected = spec.scrollRange === r;
        rangeSel.append(opt);
      }
      rangeSel.addEventListener('change', () => {
        this.#motionSpec = { ...this.#motionSpec, scrollRange: rangeSel.value };
      });
      scrollSec.append(labeledRow('Range', rangeSel));
      const guardNote = document.createElement('p');
      guardNote.className = 'mi-motion-note';
      guardNote.textContent = 'Anti-Slop (MD313): Use sparingly for hero/showcase reveals, not every card.';
      scrollSec.append(guardNote);
    }
    this.#bodyEl.append(scrollSec);

    // View Transitions API
    const vtSec = makeSection('View Transitions API');
    const vtInput = document.createElement('input');
    vtInput.type = 'text';
    vtInput.className = 'mi-insp-input';
    vtInput.placeholder = 'e.g. hero-title';
    vtInput.value = spec.viewTransitionName;
    vtInput.setAttribute('aria-label', 'view-transition-name');
    vtInput.addEventListener('input', () => {
      this.#motionSpec = { ...this.#motionSpec, viewTransitionName: vtInput.value };
    });
    vtSec.append(labeledRow('Name', vtInput));
    const mpaLabel = document.createElement('label');
    mpaLabel.className = 'mi-check-row';
    const mpaCheck = document.createElement('input');
    mpaCheck.type = 'checkbox';
    mpaCheck.checked = spec.mpaViewTransition;
    mpaCheck.addEventListener('change', () => {
      this.#motionSpec = { ...this.#motionSpec, mpaViewTransition: mpaCheck.checked };
    });
    mpaLabel.append(mpaCheck, document.createTextNode('Enable @view-transition navigation: auto'));
    vtSec.append(mpaLabel);
    this.#bodyEl.append(vtSec);

    // Surface Polish
    const surfSec = makeSection('Surface Polish');
    const surfGroup = document.createElement('div');
    surfGroup.className = 'mi-chip-group';
    const surfDefs: ReadonlyArray<{ id: SurfaceEffectKind; label: string }> = [
      { id: 'hairline', label: 'Hairline' },
      { id: 'grain', label: 'Grain ≤3%' },
      { id: 'spotlight', label: 'Spotlight' },
    ];
    for (const sf of surfDefs) {
      const active = spec.surface.includes(sf.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-chip${active ? ' is-active' : ''}`;
      btn.textContent = sf.label;
      btn.addEventListener('click', () => {
        const next = active ? spec.surface.filter((x) => x !== sf.id) : [...spec.surface, sf.id];
        this.#motionSpec = { ...spec, surface: next };
        this.#callbacks.onPreviewMotion?.(this.#motionSpec);
        this.#render();
      });
      surfGroup.append(btn);
    }
    surfSec.append(labeledRow('FX', surfGroup));
    this.#bodyEl.append(surfSec);

    // Action Bar
    const actSec = makeSection('Apply (Pure CSS · Reduced-Motion Safe)');
    const actRow1 = document.createElement('div');
    actRow1.className = 'mi-insp-actions';
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'mi-btn mi-btn-sm mi-btn-secondary';
    prevBtn.textContent = 'Preview';
    prevBtn.addEventListener('click', () => this.#callbacks.onPreviewMotion?.(this.#motionSpec));
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'mi-btn mi-btn-sm mi-btn-primary';
    applyBtn.textContent = 'Apply CSS';
    applyBtn.addEventListener('click', () => this.#callbacks.onApplyMotion?.(this.#motionSpec));
    actRow1.append(prevBtn, applyBtn);

    const actRow2 = document.createElement('div');
    actRow2.className = 'mi-insp-actions';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mi-btn mi-btn-sm';
    copyBtn.textContent = 'Copy CSS';
    copyBtn.addEventListener('click', () => this.#callbacks.onCopyMotionCss?.(this.#motionSpec));
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'mi-btn mi-btn-sm mi-btn-danger';
    clearBtn.textContent = node.motionKey ? 'Remove' : 'Clear Preview';
    clearBtn.addEventListener('click', () => {
      if (node.motionKey) this.#callbacks.onRemoveMotion?.();
      else this.#callbacks.onClearMotionPreview?.();
    });
    actRow2.append(copyBtn, clearBtn);

    const cssPreview = document.createElement('pre');
    cssPreview.className = 'mi-diff-pre';
    cssPreview.style.marginTop = '8px';
    cssPreview.style.maxHeight = '120px';
    cssPreview.textContent = compiled.css;

    actSec.append(actRow1, actRow2, cssPreview);
    this.#bodyEl.append(actSec);
  }

  #renderAuditTab(): void {
    const topSec = makeSection('Live Craft & WCAG Audit');
    const hdrRow = document.createElement('div');
    hdrRow.className = 'mi-insp-actions';
    hdrRow.style.marginTop = '0';
    hdrRow.style.marginBottom = '8px';
    const scanBtn = document.createElement('button');
    scanBtn.type = 'button';
    scanBtn.className = 'mi-btn mi-btn-sm mi-btn-primary';
    scanBtn.textContent = 'Re-scan Canvas';
    scanBtn.addEventListener('click', () => this.#callbacks.onRequestAudit?.());
    hdrRow.append(scanBtn);
    topSec.append(hdrRow);

    if (this.#auditReport) {
      const rep = this.#auditReport;
      const summary = document.createElement('div');
      summary.className = 'mi-audit-summary';
      const mkStat = (val: string, lbl: string, tone: string) => {
        const box = document.createElement('div');
        box.className = `mi-audit-stat ${tone}`;
        const num = document.createElement('strong');
        num.textContent = val;
        const caption = document.createElement('span');
        caption.textContent = lbl;
        box.append(num, caption);
        return box;
      };
      summary.append(
        mkStat(String(rep.score), 'Score', rep.errorCount > 0 ? 'is-error' : rep.warnCount > 0 ? 'is-warn' : 'is-ok'),
        mkStat(String(rep.errorCount), 'Errors', rep.errorCount > 0 ? 'is-error' : 'is-ok'),
        mkStat(String(rep.warnCount), 'Warnings', rep.warnCount > 0 ? 'is-warn' : 'is-ok'),
      );
      topSec.append(summary);
      const meta = document.createElement('div');
      meta.className = 'mi-motion-note';
      meta.style.fontVariantNumeric = 'tabular-nums';
      meta.textContent = `${rep.domNodes} DOM nodes · Overflow: ${rep.overflowPx > 0 ? `+${rep.overflowPx}px` : '0px'}`;
      topSec.append(meta);
    } else {
      const hint = document.createElement('div');
      hint.className = 'mi-motion-note';
      hint.textContent = 'Waiting for preview telemetry… Click Re-scan Canvas to run audit.';
      topSec.append(hint);
    }
    this.#bodyEl.append(topSec);

    // Selected Node WCAG Contrast Card
    if (this.#node) {
      const cSec = makeSection('Selected Contrast');
      const fg = this.#node.computedStyles.color || 'rgb(244, 244, 245)';
      const bg = this.#node.effectiveBg || this.#node.computedStyles.backgroundColor || 'rgb(9, 9, 11)';
      const fs = Number.parseFloat(this.#node.computedStyles.fontSize || '14') || 14;
      const fw = Number.parseInt(this.#node.computedStyles.fontWeight || '400', 10) || 400;
      const ratio = contrastRatio(fg, bg);
      const level = classifyContrast(ratio, fs, fw);

      const card = document.createElement('div');
      card.className = 'mi-contrast-card';
      const pair = document.createElement('div');
      pair.className = 'mi-contrast-pair';
      const chip = document.createElement('div');
      chip.className = 'mi-contrast-chip';
      chip.textContent = 'Aa';
      chip.style.color = fg;
      chip.style.background = bg;
      const ratioEl = document.createElement('span');
      ratioEl.className = 'mi-contrast-ratio';
      ratioEl.textContent = `${ratio.toFixed(2)}:1`;
      pair.append(chip, ratioEl);

      const badge = document.createElement('span');
      badge.className = `mi-level-badge is-${level.toLowerCase()}`;
      badge.textContent = level;
      card.append(pair, badge);
      cSec.append(card);
      const note = document.createElement('div');
      note.className = 'mi-motion-note';
      note.textContent = `<${this.#node.tag}> · ${Math.round(fs)}px / w${fw}`;
      cSec.append(note);
      this.#bodyEl.append(cSec);
    }

    // Findings List
    const fSec = makeSection('Findings');
    fSec.append(
      this.#chipRow(
        'Filter',
        ['all', 'error', 'warn'],
        this.#auditFilter,
        (v) => {
          this.#auditFilter = v as 'all' | 'error' | 'warn';
          this.#render();
        },
        (v) => (v === 'all' ? 'All' : v === 'error' ? 'Error' : 'Warn'),
      ),
    );

    const list = document.createElement('div');
    list.className = 'mi-finding-list';
    const items = (this.#auditReport?.findings ?? []).filter(
      (f) => this.#auditFilter === 'all' || f.severity === this.#auditFilter,
    );
    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'mi-empty-hint';
      empty.textContent = this.#auditReport ? 'No matching issues. Surface looks crisp.' : 'Run a scan to view findings.';
      list.append(empty);
    } else {
      for (const f of items) {
        const el = document.createElement('div');
        el.className = `mi-finding-item${f.severity === 'error' ? ' is-error' : ''}${f.targetId ? ' is-clickable' : ''}`;
        const head = document.createElement('div');
        head.className = 'mi-finding-head';
        const rule = document.createElement('span');
        rule.className = 'mi-finding-rule';
        rule.textContent = f.rule;
        const metric = document.createElement('span');
        metric.className = 'mi-finding-metric';
        metric.textContent = f.metric;
        head.append(rule, metric);

        const msg = document.createElement('div');
        msg.className = 'mi-finding-msg';
        msg.textContent = f.message;
        const fix = document.createElement('div');
        fix.className = 'mi-finding-fix';
        fix.textContent = f.fixHint;

        el.append(head, msg, fix);

        const rowActs = document.createElement('div');
        rowActs.className = 'mi-finding-actions';
        if (f.targetId) {
          const targetId = f.targetId;
          const selBtn = document.createElement('button');
          selBtn.type = 'button';
          selBtn.className = 'mi-mini-btn';
          selBtn.textContent = 'Select';
          selBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.#callbacks.onSelectAuditTarget?.(targetId);
          });
          rowActs.append(selBtn);
        }
        if (FIXABLE_RULES.has(f.rule) && this.#callbacks.onAutoFixFinding) {
          const fixBtn = document.createElement('button');
          fixBtn.type = 'button';
          fixBtn.className = 'mi-mini-btn is-lime';
          fixBtn.textContent = 'Fix';
          fixBtn.title = `1-Click Auto-Fix (${f.rule})`;
          fixBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.#callbacks.onAutoFixFinding?.(f);
          });
          rowActs.append(fixBtn);
        }
        if (rowActs.childElementCount > 0) el.append(rowActs);
        list.append(el);
      }
    }
    fSec.append(list);
    this.#bodyEl.append(fSec);
  }

  #rangeRow(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onChange: (v: number) => void,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'mi-range-row';
    const lbl = document.createElement('span');
    lbl.className = 'mi-insp-label';
    lbl.textContent = label;
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(value);
    inp.setAttribute('aria-label', label);
    const val = document.createElement('span');
    val.className = 'mi-range-val';
    val.textContent = format(value);
    inp.addEventListener('input', () => {
      const n = Number(inp.value);
      val.textContent = format(n);
      onChange(n);
    });
    row.append(lbl, inp, val);
    return row;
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
      for (const line of this.#latestDiff.split('\n')) {
        const row = document.createElement('div');
        row.textContent = line || ' ';
        if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
          row.className = 'mi-diff-hdr';
        } else if (line.startsWith('+')) {
          row.className = 'mi-diff-add';
        } else if (line.startsWith('-')) {
          row.className = 'mi-diff-del';
        }
        pre.append(row);
      }
    }
    diffSec.append(pre);
    this.#bodyEl.append(diffSec);
  }

  #customColorRow(label: string, kind: 'text' | 'bg' | 'border', currentToken: string): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'mi-color-custom';

    const extracted = /\[([#a-zA-Z0-9(),.%\s-]+)\]/.exec(currentToken)?.[1] ?? '';
    const colorInp = document.createElement('input');
    colorInp.type = 'color';
    colorInp.className = 'mi-color-picker';
    colorInp.value = /^#[0-9a-fA-F]{6}$/.test(extracted) ? extracted : (kind === 'text' ? '#f4f4f5' : '#18181b');
    colorInp.setAttribute('aria-label', `${label} picker`);

    const textInp = document.createElement('input');
    textInp.type = 'text';
    textInp.className = 'mi-insp-input';
    textInp.placeholder = '#a3e635 or oklch(...)';
    textInp.value = extracted;
    textInp.setAttribute('aria-label', `${label} hex or oklch value`);

    const controlKey = kind === 'text' ? 'textColor' : kind === 'bg' ? 'bgColor' : 'borderColor';
    const commit = (raw: string) => {
      const val = raw.trim().replace(/\s+/g, '_');
      if (!val) return;
      if (!/^(?:#[0-9a-fA-F]{3,8}|oklch\([0-9.%/_-]+\)|rgb\([0-9,./%_-]+\))$/i.test(val)) return;
      this.#apply(controlKey, `${kind}-[${val}]`, `${kind}-[${val}]`);
    };

    colorInp.addEventListener('change', () => {
      textInp.value = colorInp.value;
      commit(colorInp.value);
    });
    textInp.addEventListener('change', () => commit(textInp.value));

    wrap.append(colorInp, textInp);
    return labeledRow(label, wrap);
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

function createSpringCurveSvg(samples: readonly number[]): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 240 72');
  svg.setAttribute('class', 'mi-spring-preview');
  svg.setAttribute('aria-label', 'Spring easing curve preview');

  // Target y=1 dashed line
  const guide = document.createElementNS(ns, 'line');
  guide.setAttribute('x1', '8');
  guide.setAttribute('x2', '232');
  guide.setAttribute('y1', '18');
  guide.setAttribute('y2', '18');
  guide.setAttribute('stroke', '#383a42');
  guide.setAttribute('stroke-dasharray', '3 3');
  guide.setAttribute('stroke-width', '1');
  svg.append(guide);

  // Curve polyline mapping value 0 -> y=60, value 1 -> y=18 (allows slight overshoot headroom)
  const pts = samples.map((v, idx) => {
    const x = 8 + (idx / Math.max(1, samples.length - 1)) * 224;
    const y = Math.max(4, Math.min(68, 60 - v * 42));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', '#a3e635');
  line.setAttribute('stroke-width', '2');
  line.setAttribute('stroke-linejoin', 'round');
  line.setAttribute('points', pts.join(' '));
  svg.append(line);
  return svg;
}
