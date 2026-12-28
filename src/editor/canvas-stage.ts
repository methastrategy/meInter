/**
 * Isolated Center Stage hosting target preview iframe + transparent Selection Gizmo Overlay
 * synced via typed nonce-verified PostMessage bridge.
 */

import type {
  AuditReport,
  AuditSnapshot,
  BridgeFrameToHost,
  BridgeHostToFrame,
  DOMRectLike,
  DomTreeNode,
  EditorToolMode,
  SelectedNodeInfo,
  StatePinConfig,
  ViewportPresetId,
  WaapiAction,
  WaapiState,
} from '../code-engine/types.js';
import { createDeviceFrame, getDeviceSpec, type DeviceFrameHandle, type DeviceId } from '../ui/device-frame.js';

export const VIEWPORT_WIDTHS: Record<ViewportPresetId, number | null> = {
  mobile: 390,
  tablet: 768,
  desktop: 1280,
  full: null,
};

export interface CanvasStageCallbacks {
  onTree: (tree: DomTreeNode[]) => void;
  onSelect: (node: SelectedNodeInfo | null) => void;
  onInsertTarget: (node: SelectedNodeInfo) => void;
  onInlineCommit: (id: string, text: string) => void;
  onWaapiState?: (state: WaapiState) => void;
  onAuditData?: (snapshot: AuditSnapshot) => void;
  onOpenAuditTab?: () => void;
  onStatePinChange?: (config: StatePinConfig) => void;
  onSplitChange?: (enabled: boolean) => void;
  onKeyDown?: (ev: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }) => void;
}

export interface RedlineGuide {
  axis: 'x' | 'y';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
}

/**
 * Pure geometric spacing calculator between a selected box and a hovered target box.
 * Computes crisp horizontal & vertical pixel gaps (or edge offsets when nested/overlapping).
 */
export function computeRedlineGuides(from: DOMRectLike, to: DOMRectLike): RedlineGuide[] {
  const guides: RedlineGuide[] = [];
  const fRight = from.x + from.width;
  const fBottom = from.y + from.height;
  const tRight = to.x + to.width;
  const tBottom = to.y + to.height;
  const fMidX = from.x + from.width / 2;
  const fMidY = from.y + from.height / 2;
  const tMidX = to.x + to.width / 2;
  const tMidY = to.y + to.height / 2;

  const isInside =
    from.x >= to.x && fRight <= tRight && from.y >= to.y && fBottom <= tBottom;
  const contains =
    to.x >= from.x && tRight <= fRight && to.y >= from.y && tBottom <= fBottom;

  if (isInside || contains) {
    const inner = isInside ? from : to;
    const outer = isInside ? to : from;
    const iMidX = inner.x + inner.width / 2;
    const iMidY = inner.y + inner.height / 2;
    const topD = Math.round(inner.y - outer.y);
    const botD = Math.round(outer.y + outer.height - (inner.y + inner.height));
    const leftD = Math.round(inner.x - outer.x);
    const rightD = Math.round(outer.x + outer.width - (inner.x + inner.width));
    if (topD > 0) guides.push({ axis: 'y', x1: iMidX, y1: outer.y, x2: iMidX, y2: inner.y, distance: topD });
    if (botD > 0) guides.push({ axis: 'y', x1: iMidX, y1: inner.y + inner.height, x2: iMidX, y2: outer.y + outer.height, distance: botD });
    if (leftD > 0) guides.push({ axis: 'x', x1: outer.x, y1: iMidY, x2: inner.x, y2: iMidY, distance: leftD });
    if (rightD > 0) guides.push({ axis: 'x', x1: inner.x + inner.width, y1: iMidY, x2: outer.x + outer.width, y2: iMidY, distance: rightD });
    return guides;
  }

  // Horizontal gap between disjoint boxes
  if (fRight < to.x) {
    const d = Math.round(to.x - fRight);
    const y = Math.round((Math.max(from.y, to.y) + Math.min(fBottom, tBottom)) / 2 || fMidY);
    if (d > 0) guides.push({ axis: 'x', x1: fRight, y1: y, x2: to.x, y2: y, distance: d });
  } else if (tRight < from.x) {
    const d = Math.round(from.x - tRight);
    const y = Math.round((Math.max(from.y, to.y) + Math.min(fBottom, tBottom)) / 2 || fMidY);
    if (d > 0) guides.push({ axis: 'x', x1: tRight, y1: y, x2: from.x, y2: y, distance: d });
  }

  // Vertical gap between disjoint boxes
  if (fBottom < to.y) {
    const d = Math.round(to.y - fBottom);
    const x = Math.round((Math.max(from.x, to.x) + Math.min(fRight, tRight)) / 2 || (fMidX + tMidX) / 2);
    if (d > 0) guides.push({ axis: 'y', x1: x, y1: fBottom, x2: x, y2: to.y, distance: d });
  } else if (tBottom < from.y) {
    const d = Math.round(from.y - tBottom);
    const x = Math.round((Math.max(from.x, to.x) + Math.min(fRight, tRight)) / 2 || (fMidX + tMidX) / 2);
    if (d > 0) guides.push({ axis: 'y', x1: x, y1: tBottom, x2: x, y2: from.y, distance: d });
  }

  // If overlapping slightly without containment, still show top/left delta
  if (guides.length === 0) {
    const dx = Math.round(Math.abs(to.x - from.x));
    const dy = Math.round(Math.abs(to.y - from.y));
    if (dx > 0) guides.push({ axis: 'x', x1: Math.min(from.x, to.x), y1: Math.min(from.y, to.y), x2: Math.max(from.x, to.x), y2: Math.min(from.y, to.y), distance: dx });
    if (dy > 0) guides.push({ axis: 'y', x1: Math.min(from.x, to.x), y1: Math.min(from.y, to.y), x2: Math.min(from.x, to.x), y2: Math.max(from.y, to.y), distance: dy });
  }
  return guides;
}

export class CanvasStage {
  readonly element = document.createElement('section');
  readonly #viewportBar = document.createElement('div');
  readonly #vpLabel = document.createElement('strong');
  readonly #splitBtn = document.createElement('button');
  readonly #swapBtn = document.createElement('button');
  readonly #frameToggleBtn = document.createElement('button');
  readonly #auditBadge = document.createElement('button');
  readonly #pinBtns = new Map<string, HTMLButtonElement>();
  readonly #canvasRow = document.createElement('div');
  readonly #frameScaler = document.createElement('div');
  readonly #deviceFrame: DeviceFrameHandle;
  readonly #frameWrap = document.createElement('div');
  readonly #iframe = document.createElement('iframe');
  readonly #splitScaler = document.createElement('div');
  readonly #splitWrap = document.createElement('div');
  readonly #splitIframe = document.createElement('iframe');
  readonly #splitLabel = document.createElement('div');
  readonly #gizmoLayer = document.createElement('div');
  readonly #redlineLayer = document.createElement('div');
  readonly #hoverBox = document.createElement('div');
  readonly #hoverBadge = document.createElement('div');
  readonly #selectBox = document.createElement('div');
  readonly #selectBadge = document.createElement('div');
  readonly #banner = document.createElement('div');
  readonly #nonce = createNonce();
  readonly #callbacks: CanvasStageCallbacks;

  #mode: EditorToolMode = 'select';
  #viewport: ViewportPresetId = 'desktop';
  #zoom = 1;
  #autoFit = true;
  #frameEnabled = false;
  #splitMode = false;
  #splitSwapped = false;
  #statePin: StatePinConfig = { hover: false, focus: false, reducedMotion: false, theme: 'auto', textZoom: 100 };
  #lastTarget: { srcdoc?: string; src?: string } | null = null;
  #selectedNode: SelectedNodeInfo | null = null;
  #expectedFrameOrigin = 'null';
  #framePostTargetOrigin = '*';
  #resizeObserver: ResizeObserver | null = null;
  #resizeRaf = 0;
  #auditTimer: ReturnType<typeof setTimeout> | null = null;
  #messageListener: (e: MessageEvent) => void;

  constructor(callbacks: CanvasStageCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-editor-stage';
    this.element.setAttribute('aria-label', 'Interactive Preview Stage');

    this.#viewportBar.className = 'mi-viewport-bar';
    this.#vpLabel.textContent = '1280px · 100%';

    const makeBarBtn = (label: string, title: string, onClick: () => void) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-vp-tool-btn';
      btn.textContent = label;
      btn.title = title;
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', onClick);
      return btn;
    };

    const makeBarSep = () => {
      const s = document.createElement('span');
      s.className = 'mi-vp-sep';
      return s;
    };

    this.#splitBtn.type = 'button';
    this.#splitBtn.className = 'mi-vp-tool-btn';
    this.#splitBtn.textContent = 'Split';
    this.#splitBtn.title = 'Side-by-side Mobile (390px) + Desktop preview';
    this.#splitBtn.setAttribute('aria-pressed', 'false');
    this.#splitBtn.addEventListener('click', () => this.setSplitMode(!this.#splitMode));

    this.#swapBtn.type = 'button';
    this.#swapBtn.className = 'mi-vp-tool-btn';
    this.#swapBtn.textContent = 'Swap';
    this.#swapBtn.title = 'Swap Primary (editable) ↔ Secondary preview';
    this.#swapBtn.hidden = true;
    this.#swapBtn.addEventListener('click', () => this.swapSplitPrimary());

    this.#frameToggleBtn.type = 'button';
    this.#frameToggleBtn.className = 'mi-vp-tool-btn';
    this.#frameToggleBtn.textContent = 'Frame';
    this.#frameToggleBtn.title = 'Toggle Desktop / iPad / iPhone hardware bezel frame';
    this.#frameToggleBtn.setAttribute('aria-pressed', 'false');
    this.#frameToggleBtn.addEventListener('click', () => this.setDeviceFrameEnabled(!this.#frameEnabled));

    const hoverPin = makeBarBtn(':hover', 'Simulate :hover styles', () => this.setStatePin({ hover: !this.#statePin.hover }));
    const focusPin = makeBarBtn(':focus', 'Simulate :focus-visible outline', () => this.setStatePin({ focus: !this.#statePin.focus }));
    const rmPin = makeBarBtn('RM', 'Simulate prefers-reduced-motion: reduce', () => this.setStatePin({ reducedMotion: !this.#statePin.reducedMotion }));
    const themePin = makeBarBtn('Theme', 'Cycle preview color scheme (Auto / Dark / Light)', () => {
      const next = this.#statePin.theme === 'auto' ? 'light' : this.#statePin.theme === 'light' ? 'dark' : 'auto';
      this.setStatePin({ theme: next });
    });
    const zoomPin = makeBarBtn('200%', 'Simulate 200% root text zoom', () => {
      this.setStatePin({ textZoom: this.#statePin.textZoom === 200 ? 100 : 200 });
    });
    this.#pinBtns.set('hover', hoverPin);
    this.#pinBtns.set('focus', focusPin);
    this.#pinBtns.set('rm', rmPin);
    this.#pinBtns.set('theme', themePin);
    this.#pinBtns.set('zoom', zoomPin);

    this.#auditBadge.type = 'button';
    this.#auditBadge.className = 'mi-audit-badge';
    this.#auditBadge.textContent = 'Audit --';
    this.#auditBadge.title = 'Open Live Audit HUD';
    this.#auditBadge.addEventListener('click', () => this.#callbacks.onOpenAuditTab?.());

    this.#viewportBar.append(
      this.#vpLabel,
      makeBarSep(),
      this.#frameToggleBtn,
      this.#splitBtn,
      this.#swapBtn,
      makeBarSep(),
      hoverPin,
      focusPin,
      rmPin,
      themePin,
      zoomPin,
      makeBarSep(),
      this.#auditBadge,
    );

    this.#frameWrap.className = 'mi-viewport-frame';
    this.#frameWrap.style.width = '1280px';
    this.#frameWrap.style.height = '720px';

    this.#iframe.title = 'meInter Live Preview';
    this.#iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
    this.#iframe.setAttribute('referrerpolicy', 'no-referrer');

    this.#splitLabel.className = 'mi-split-label';
    this.#splitLabel.textContent = 'Mobile 390px';
    this.#splitIframe.title = 'meInter Mobile Split Preview (390px)';
    this.#splitIframe.setAttribute('sandbox', 'allow-scripts allow-forms');
    this.#splitIframe.setAttribute('referrerpolicy', 'no-referrer');
    this.#splitWrap.className = 'mi-viewport-frame mi-split-frame';
    this.#splitWrap.style.width = '390px';
    this.#splitWrap.style.height = '700px';
    this.#splitWrap.append(this.#splitIframe);
    this.#splitScaler.className = 'mi-split-col';
    const splitBox = document.createElement('div');
    splitBox.className = 'mi-viewport-scaler';
    splitBox.append(this.#splitWrap);
    this.#splitScaler.append(this.#splitLabel, splitBox);
    this.#splitScaler.hidden = true;

    this.#gizmoLayer.className = 'mi-gizmo-layer';
    this.#hoverBox.className = 'mi-gizmo-hover';
    this.#hoverBox.hidden = true;
    this.#hoverBadge.className = 'mi-gizmo-badge';
    this.#hoverBox.append(this.#hoverBadge);

    this.#selectBox.className = 'mi-gizmo-select';
    this.#selectBox.hidden = true;
    this.#selectBadge.className = 'mi-gizmo-badge';
    this.#selectBox.append(this.#selectBadge);

    this.#redlineLayer.className = 'mi-redline-layer';
    this.#gizmoLayer.append(this.#redlineLayer, this.#hoverBox, this.#selectBox);
    this.#frameWrap.append(this.#iframe, this.#gizmoLayer);

    this.#frameScaler.className = 'mi-viewport-scaler';
    this.#frameScaler.append(this.#frameWrap);

    this.#deviceFrame = createDeviceFrame({
      content: this.#frameScaler,
      initialDevice: 'desktop',
      theme: 'dark',
      bezelEnabled: false,
      showDesktopChrome: false,
    });

    this.#canvasRow.className = 'mi-canvas-row';
    this.#canvasRow.append(this.#splitScaler, this.#deviceFrame.element);

    this.#banner.className = 'mi-gizmo-banner';
    this.#banner.hidden = true;

    this.element.append(this.#viewportBar, this.#canvasRow, this.#banner);
    this.applyViewport();

    if (typeof ResizeObserver !== 'undefined') {
      this.#resizeObserver = new ResizeObserver(() => {
        if (!this.#autoFit || this.#resizeRaf) return;
        this.#resizeRaf = requestAnimationFrame(() => {
          this.#resizeRaf = 0;
          this.applyViewport();
        });
      });
      this.#resizeObserver.observe(this.element);
    }

    this.#messageListener = (event: MessageEvent) => this.#handleMessage(event);
    window.addEventListener('message', this.#messageListener);
  }

  get nonce(): string {
    return this.#nonce;
  }

  get mode(): EditorToolMode {
    return this.#mode;
  }

  get viewport(): ViewportPresetId {
    return this.#viewport;
  }

  get zoom(): number {
    return this.#zoom;
  }

  get selectedNode(): SelectedNodeInfo | null {
    return this.#selectedNode;
  }

  get splitMode(): boolean {
    return this.#splitMode;
  }

  get deviceFrameEnabled(): boolean {
    return this.#frameEnabled;
  }

  setDeviceFrameEnabled(enabled: boolean): void {
    this.#frameEnabled = enabled;
    this.#frameToggleBtn.classList.toggle('is-active', enabled);
    this.#frameToggleBtn.setAttribute('aria-pressed', String(enabled));
    this.applyViewport();
  }

  get statePin(): StatePinConfig {
    return { ...this.#statePin };
  }

  setSplitMode(enabled: boolean): void {
    this.#splitMode = enabled;
    this.#splitBtn.classList.toggle('is-active', enabled);
    this.#splitBtn.setAttribute('aria-pressed', String(enabled));
    this.#swapBtn.hidden = !enabled;
    this.#splitScaler.hidden = !enabled;
    this.#canvasRow.classList.toggle('is-split', enabled);
    if (!enabled) this.#splitSwapped = false;
    if (enabled && this.#lastTarget) {
      this.#loadIntoFrame(this.#splitIframe, this.#lastTarget, true);
    }
    this.applyViewport();
    this.#callbacks.onSplitChange?.(enabled);
  }

  swapSplitPrimary(): void {
    if (!this.#splitMode) return;
    this.#splitSwapped = !this.#splitSwapped;
    this.#swapBtn.classList.toggle('is-active', this.#splitSwapped);
    this.#swapBtn.setAttribute('aria-pressed', String(this.#splitSwapped));
    this.#splitLabel.textContent = this.#splitSwapped ? 'Desktop 1280px (Preview)' : 'Mobile 390px (Preview)';
    this.applyViewport();
  }

  setStatePin(partial: Partial<StatePinConfig>): void {
    this.#statePin = { ...this.#statePin, ...partial };
    this.#syncPinButtons();
    if (this.#statePin.theme === 'light' || this.#statePin.theme === 'dark') {
      this.#deviceFrame.setTheme(this.#statePin.theme);
    }
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:state-pin', config: this.#statePin }, true);
    this.#scheduleAudit(180);
    this.#callbacks.onStatePinChange?.(this.statePin);
  }

  previewMotion(css: string, targetId?: string, key?: string): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:preview-motion', css, targetId, key }, true);
    this.#scheduleAudit(250);
  }

  clearMotionPreview(): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:clear-motion-preview' }, true);
  }

  controlWaapi(action: WaapiAction, opts: { rate?: number; progress?: number } = {}): void {
    this.#post({
      channel: 'meinter-bridge',
      nonce: this.#nonce,
      type: 'mi:waapi-control',
      action,
      rate: opts.rate,
      progress: opts.progress,
    }, true);
  }

  requestAudit(): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:request-audit' });
  }

  setAuditSummary(report: AuditReport | null): void {
    this.#auditBadge.classList.remove('is-ok', 'is-warn', 'is-error');
    if (!report) {
      this.#auditBadge.textContent = 'Audit --';
      return;
    }
    if (report.errorCount > 0) {
      this.#auditBadge.classList.add('is-error');
      this.#auditBadge.textContent = `Audit ${report.score} · ${report.errorCount} err`;
    } else if (report.warnCount > 0) {
      this.#auditBadge.classList.add('is-warn');
      this.#auditBadge.textContent = `Audit ${report.score} · ${report.warnCount} warn`;
    } else {
      this.#auditBadge.classList.add('is-ok');
      this.#auditBadge.textContent = `Audit ${report.score} · Pass`;
    }
  }

  #syncPinButtons(): void {
    const hover = this.#pinBtns.get('hover');
    const focus = this.#pinBtns.get('focus');
    const rm = this.#pinBtns.get('rm');
    const theme = this.#pinBtns.get('theme');
    const zoom = this.#pinBtns.get('zoom');
    if (hover) {
      hover.classList.toggle('is-active', this.#statePin.hover);
      hover.setAttribute('aria-pressed', String(this.#statePin.hover));
    }
    if (focus) {
      focus.classList.toggle('is-active', this.#statePin.focus);
      focus.setAttribute('aria-pressed', String(this.#statePin.focus));
    }
    if (rm) {
      rm.classList.toggle('is-active', this.#statePin.reducedMotion);
      rm.setAttribute('aria-pressed', String(this.#statePin.reducedMotion));
    }
    if (theme) {
      const label = this.#statePin.theme === 'auto' ? 'Theme' : this.#statePin.theme === 'light' ? 'Light' : 'Dark';
      theme.textContent = label;
      theme.classList.toggle('is-active', this.#statePin.theme !== 'auto');
      theme.setAttribute('aria-pressed', String(this.#statePin.theme !== 'auto'));
    }
    if (zoom) {
      const zoomed = this.#statePin.textZoom === 200;
      zoom.classList.toggle('is-active', zoomed);
      zoom.setAttribute('aria-pressed', String(zoomed));
    }
  }

  #scheduleAudit(delayMs = 260): void {
    if (this.#auditTimer) clearTimeout(this.#auditTimer);
    this.#auditTimer = setTimeout(() => {
      this.#auditTimer = null;
      this.requestAudit();
    }, delayMs);
  }

  clearSelection(): void {
    this.#selectedNode = null;
    this.#hoverBox.hidden = true;
    this.#selectBox.hidden = true;
    this.#redlineLayer.replaceChildren();
  }

  remapSelectedId(nextId: string): void {
    if (this.#selectedNode) {
      this.#selectedNode = { ...this.#selectedNode, id: nextId };
    }
  }

  loadPreview(target: { srcdoc?: string; src?: string }, opts: { preserveSelection?: boolean } = {}): void {
    this.#lastTarget = target;
    this.#hoverBox.hidden = true;
    if (!opts.preserveSelection) {
      this.#selectedNode = null;
      this.#selectBox.hidden = true;
    }
    this.#loadIntoFrame(this.#iframe, target, false);
    if (this.#splitMode) {
      this.#loadIntoFrame(this.#splitIframe, target, true);
    }
  }

  #loadIntoFrame(frame: HTMLIFrameElement, target: { srcdoc?: string; src?: string }, isSecondary: boolean): void {
    if (target.srcdoc !== undefined) {
      if (!isSecondary) {
        this.#expectedFrameOrigin = 'null';
        this.#framePostTargetOrigin = '*';
      }
      frame.setAttribute('sandbox', 'allow-scripts allow-forms');
      frame.removeAttribute('src');
      // Ensure iframe has a laid-out box before srcdoc initializes its subframe viewport.
      void frame.getBoundingClientRect();
      frame.srcdoc = target.srcdoc;
    } else if (target.src !== undefined) {
      let isCrossOrigin = false;
      let targetOrigin = 'null';
      try {
        const parsed = new URL(target.src, window.location.href);
        isCrossOrigin = parsed.origin !== window.location.origin;
        targetOrigin = parsed.origin;
      } catch {
        isCrossOrigin = false;
      }
      // Never grant allow-same-origin to a same-origin iframe (blocks access to parent storage/DOM).
      frame.setAttribute(
        'sandbox',
        isCrossOrigin ? 'allow-scripts allow-same-origin allow-forms' : 'allow-scripts allow-forms',
      );
      if (!isSecondary) {
        this.#expectedFrameOrigin = isCrossOrigin ? targetOrigin : 'null';
        this.#framePostTargetOrigin = isCrossOrigin ? targetOrigin : '*';
      }
      frame.removeAttribute('srcdoc');
      frame.src = target.src;
    }
  }

  setMode(mode: EditorToolMode): void {
    this.#mode = mode;
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:mode', mode });
    if (mode === 'preview') {
      this.#hoverBox.hidden = true;
      this.#selectBox.hidden = true;
      this.#redlineLayer.replaceChildren();
      this.#banner.textContent = 'Preview Mode — interactions live (Press V to edit)';
      this.#banner.hidden = false;
    } else if (mode === 'insert') {
      this.#banner.textContent = 'Insert Mode — click a container to place the selected block';
      this.#banner.hidden = false;
    } else {
      this.#banner.hidden = true;
      if (this.#selectedNode) this.#renderBox(this.#selectBox, this.#selectBadge, this.#selectedNode.rect, this.#formatBadge(this.#selectedNode));
    }
  }

  setViewport(preset: ViewportPresetId): void {
    this.#viewport = preset;
    this.#autoFit = true;
    this.applyViewport();
  }

  setZoom(zoom: number): void {
    this.#autoFit = false;
    this.#zoom = Math.max(0.35, Math.min(1.5, Math.round(zoom * 100) / 100));
    this.applyViewport();
  }

  applyViewport(): void {
    const px = VIEWPORT_WIDTHS[this.#viewport];
    const stageWidth = this.element.clientWidth > 80 ? this.element.clientWidth - 40 : (px ?? 1280);
    if (this.#splitMode) {
      this.#canvasRow.classList.remove('is-full');
      this.#deviceFrame.setBezelEnabled(false);
      this.#deviceFrame.setContentSize(0);
      this.#frameToggleBtn.disabled = true;
      this.#frameToggleBtn.setAttribute('aria-pressed', 'false');
      this.#frameToggleBtn.classList.remove('is-active');
      const primaryW = this.#splitSwapped ? 390 : (px ?? 1280);
      const secondaryW = this.#splitSwapped ? 1280 : 390;
      const baseH = 700;
      const gap = 16;
      const scale = Math.max(0.28, Math.min(1, Math.floor(((stageWidth - gap) / (primaryW + secondaryW)) * 100) / 100));
      const splitBox = this.#splitScaler.querySelector('.mi-viewport-scaler') as HTMLElement | null;
      if (splitBox) {
        splitBox.style.width = `${Math.round(secondaryW * scale)}px`;
        splitBox.style.height = `${Math.round(baseH * scale)}px`;
      }
      this.#splitWrap.style.width = `${secondaryW}px`;
      this.#splitWrap.style.height = `${baseH}px`;
      this.#splitWrap.style.transform = scale === 1 ? '' : `scale(${scale})`;

      this.#frameWrap.style.width = `${primaryW}px`;
      this.#frameWrap.style.height = `${baseH}px`;
      this.#frameWrap.style.minHeight = '';
      this.#frameWrap.style.transform = scale === 1 ? '' : `scale(${scale})`;
      this.#frameScaler.style.width = `${Math.round(primaryW * scale)}px`;
      this.#frameScaler.style.height = `${Math.round(baseH * scale)}px`;
      this.#zoom = scale;
      this.#vpLabel.textContent = `Split ${primaryW}* + ${secondaryW} · ${Math.round(scale * 100)}%`;
      return;
    }

    if (px === null) {
      this.#canvasRow.classList.add('is-full');
      this.#deviceFrame.setBezelEnabled(false);
      this.#deviceFrame.setContentSize(0);
      this.#frameToggleBtn.disabled = true;
      this.#frameToggleBtn.setAttribute('aria-pressed', 'false');
      this.#frameToggleBtn.classList.remove('is-active');
      this.#zoom = 1;
      this.#frameScaler.style.width = '100%';
      this.#frameScaler.style.height = '100%';
      this.#frameScaler.style.minHeight = '540px';
      this.#frameWrap.style.width = '100%';
      this.#frameWrap.style.height = '100%';
      this.#frameWrap.style.minHeight = '540px';
      this.#frameWrap.style.transform = '';
      this.#vpLabel.textContent = 'Full · 100%';
      return;
    }

    this.#canvasRow.classList.remove('is-full');
    this.#frameToggleBtn.disabled = false;
    this.#frameToggleBtn.setAttribute('aria-pressed', String(this.#frameEnabled));
    this.#frameToggleBtn.classList.toggle('is-active', this.#frameEnabled);
    this.#frameScaler.style.minHeight = '';
    const deviceId: DeviceId = this.#viewport === 'mobile' ? 'mobile' : this.#viewport === 'tablet' ? 'tablet' : 'desktop';
    const spec = getDeviceSpec(deviceId);
    const useBezel = this.#frameEnabled;
    this.#deviceFrame.setDevice(deviceId);
    this.#deviceFrame.setBezelEnabled(useBezel);

    const baseHeight = useBezel ? spec.height : 700;
    const padX = useBezel ? spec.bezelX + 8 : 0;
    const padY = useBezel ? spec.bezelY + 56 : 0;
    let effectiveZoom = this.#zoom;
    let isFit = false;
    if (this.#autoFit) {
      const availW = Math.max(180, stageWidth - padX);
      const scaleW = availW / px;
      const availH = this.element.clientHeight > 220 ? Math.max(200, this.element.clientHeight - 40 - padY) : 9999;
      const scaleH = useBezel ? availH / baseHeight : 1;
      effectiveZoom = Math.max(0.3, Math.min(1, Math.floor(Math.min(scaleW, scaleH) * 100) / 100));
      isFit = effectiveZoom < 0.99;
      this.#zoom = effectiveZoom;
    }

    const dispW = Math.round(px * effectiveZoom);
    const dispH = Math.round(baseHeight * effectiveZoom);
    this.#frameWrap.style.width = `${px}px`;
    this.#frameWrap.style.height = `${baseHeight}px`;
    this.#frameWrap.style.minHeight = '';
    this.#frameWrap.style.transform = effectiveZoom === 1 ? '' : `scale(${effectiveZoom})`;
    this.#frameScaler.style.width = `${dispW}px`;
    this.#frameScaler.style.height = `${dispH}px`;
    this.#deviceFrame.setContentSize(useBezel ? dispW : 0);
    this.#vpLabel.textContent = `${px} · ${Math.round(effectiveZoom * 100)}%`;
    this.#vpLabel.title = `${useBezel ? `${spec.label} · ` : ''}${px}×${baseHeight} · ${Math.round(effectiveZoom * 100)}%${isFit ? ' Fit' : ''}`;
  }

  selectById(id: string | null): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:select-id', id });
  }

  requestTree(): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:request-tree' });
  }

  previewStyle(id: string, styles: Record<string, string>): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:preview-style', id, styles });
  }

  clearPreview(id?: string): void {
    this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:clear-preview', id });
  }

  dispose(): void {
    if (this.#resizeRaf) {
      cancelAnimationFrame(this.#resizeRaf);
      this.#resizeRaf = 0;
    }
    if (this.#auditTimer) {
      clearTimeout(this.#auditTimer);
      this.#auditTimer = null;
    }
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    window.removeEventListener('message', this.#messageListener);
  }

  #post(msg: BridgeHostToFrame, mirrorToSplit = false): void {
    try {
      this.#iframe.contentWindow?.postMessage(msg, this.#framePostTargetOrigin);
      if (mirrorToSplit && this.#splitMode) {
        this.#splitIframe.contentWindow?.postMessage(msg, this.#framePostTargetOrigin);
      }
    } catch {
      /* iframe not ready */
    }
  }

  #handleMessage(event: MessageEvent): void {
    if (event.source !== this.#iframe.contentWindow) return;
    if (event.origin !== this.#expectedFrameOrigin) return;
    const data = event.data as BridgeFrameToHost | undefined;
    if (!data || data.channel !== 'meinter-bridge' || data.nonce !== this.#nonce) return;

    switch (data.type) {
      case 'mi:ready':
        this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:mode', mode: this.#mode });
        if (this.#splitMode) {
          try {
            this.#splitIframe.contentWindow?.postMessage(
              { channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:mode', mode: 'preview' },
              this.#framePostTargetOrigin,
            );
          } catch { /* ignore */ }
        }
        this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:state-pin', config: this.#statePin }, true);
        if (this.#selectedNode) {
          this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:select-id', id: this.#selectedNode.id });
        }
        this.#scheduleAudit(300);
        break;
      case 'mi:waapi-state':
        this.#callbacks.onWaapiState?.(data.state);
        break;
      case 'mi:audit-data':
        this.#callbacks.onAuditData?.(data.snapshot);
        break;
      case 'mi:tree':
        this.#callbacks.onTree(data.tree);
        break;
      case 'mi:hover':
        if (this.#mode === 'preview' || !data.id || !data.rect || data.id === this.#selectedNode?.id) {
          this.#hoverBox.hidden = true;
          this.#redlineLayer.replaceChildren();
        } else {
          this.#renderBox(this.#hoverBox, this.#hoverBadge, data.rect, `<${data.tag ?? 'el'}>`);
          if (data.altKey && this.#selectedNode) {
            this.#renderRedlines(this.#selectedNode.rect, data.rect);
          } else {
            this.#redlineLayer.replaceChildren();
          }
        }
        break;
      case 'mi:select':
        this.#selectedNode = data.node;
        if (!data.node || this.#mode === 'preview') {
          this.#selectBox.hidden = true;
        } else {
          this.#renderBox(this.#selectBox, this.#selectBadge, data.node.rect, this.#formatBadge(data.node));
        }
        this.#callbacks.onSelect(data.node);
        break;
      case 'mi:insert-target':
        this.#callbacks.onInsertTarget(data.node);
        break;
      case 'mi:rect-update':
        if (this.#selectedNode && this.#selectedNode.id === data.id && this.#mode !== 'preview') {
          this.#selectedNode = { ...this.#selectedNode, rect: data.rect };
          this.#renderBox(this.#selectBox, this.#selectBadge, data.rect, this.#formatBadge(this.#selectedNode));
        }
        break;
      case 'mi:inline-commit':
        this.#callbacks.onInlineCommit(data.id, data.text);
        break;
      case 'mi:keydown':
        if (typeof data.key === 'string') {
          this.#callbacks.onKeyDown?.({
            key: data.key,
            ctrlKey: Boolean(data.ctrlKey),
            metaKey: Boolean(data.metaKey),
            shiftKey: Boolean(data.shiftKey),
            altKey: Boolean(data.altKey),
          });
        }
        break;
    }
  }

  #formatBadge(node: SelectedNodeInfo): string {
    const shortFile = node.loc.file.split('/').pop() ?? node.loc.file;
    return `<${node.tag}> · ${shortFile}:${node.loc.line}:${node.loc.col}`;
  }

  #renderRedlines(from: DOMRectLike, to: DOMRectLike): void {
    this.#redlineLayer.replaceChildren();
    const guides = computeRedlineGuides(from, to);
    for (const g of guides) {
      const line = document.createElement('div');
      line.className = `mi-redline-line is-${g.axis}`;
      const label = document.createElement('span');
      label.className = 'mi-redline-label';
      label.textContent = `${g.distance}px`;
      if (g.axis === 'x') {
        line.style.left = `${g.x1}px`;
        line.style.top = `${g.y1}px`;
        line.style.width = `${Math.max(1, g.x2 - g.x1)}px`;
        label.style.left = `${(g.x1 + g.x2) / 2}px`;
        label.style.top = `${g.y1 - 16}px`;
      } else {
        line.style.left = `${g.x1}px`;
        line.style.top = `${g.y1}px`;
        line.style.height = `${Math.max(1, g.y2 - g.y1)}px`;
        label.style.left = `${g.x1 + 6}px`;
        label.style.top = `${(g.y1 + g.y2) / 2 - 8}px`;
      }
      this.#redlineLayer.append(line, label);
    }
  }

  #renderBox(box: HTMLElement, badge: HTMLElement, rect: DOMRectLike, label: string): void {
    box.style.left = `${rect.x}px`;
    box.style.top = `${rect.y}px`;
    box.style.width = `${Math.max(2, rect.width)}px`;
    box.style.height = `${Math.max(2, rect.height)}px`;
    badge.textContent = label;
    badge.style.top = rect.y < 22 ? '0px' : '-20px';
    box.hidden = false;
  }
}

function createNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return `mi-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return `mi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
