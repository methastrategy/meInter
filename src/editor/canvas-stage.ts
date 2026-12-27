/**
 * Isolated Center Stage hosting target preview iframe + transparent Selection Gizmo Overlay
 * synced via typed nonce-verified PostMessage bridge.
 */

import type {
  BridgeFrameToHost,
  BridgeHostToFrame,
  DOMRectLike,
  DomTreeNode,
  EditorToolMode,
  SelectedNodeInfo,
  ViewportPresetId,
} from '../code-engine/types.js';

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
  readonly #frameScaler = document.createElement('div');
  readonly #frameWrap = document.createElement('div');
  readonly #iframe = document.createElement('iframe');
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
  #selectedNode: SelectedNodeInfo | null = null;
  #expectedFrameOrigin = 'null';
  #framePostTargetOrigin = '*';
  #resizeObserver: ResizeObserver | null = null;
  #resizeRaf = 0;
  #messageListener: (e: MessageEvent) => void;

  constructor(callbacks: CanvasStageCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-editor-stage';
    this.element.setAttribute('aria-label', 'Interactive Preview Stage');

    this.#viewportBar.className = 'mi-viewport-bar';
    this.#vpLabel.textContent = '1280px · 100%';
    this.#viewportBar.append('Viewport ', this.#vpLabel);

    this.#frameWrap.className = 'mi-viewport-frame';
    this.#frameWrap.style.width = '1280px';
    this.#frameWrap.style.height = '720px';

    this.#iframe.title = 'meInter Live Preview';
    this.#iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
    this.#iframe.setAttribute('referrerpolicy', 'no-referrer');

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

    this.#banner.className = 'mi-gizmo-banner';
    this.#banner.hidden = true;

    this.element.append(this.#viewportBar, this.#frameScaler, this.#banner);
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

  clearSelection(): void {
    this.#selectedNode = null;
    this.#hoverBox.hidden = true;
    this.#selectBox.hidden = true;
    this.#redlineLayer.replaceChildren();
  }

  loadPreview(target: { srcdoc?: string; src?: string }, opts: { preserveSelection?: boolean } = {}): void {
    this.#hoverBox.hidden = true;
    if (!opts.preserveSelection) {
      this.#selectedNode = null;
      this.#selectBox.hidden = true;
    }
    if (target.srcdoc !== undefined) {
      this.#expectedFrameOrigin = 'null';
      this.#framePostTargetOrigin = '*';
      this.#iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
      this.#iframe.removeAttribute('src');
      // Ensure iframe has a laid-out box before srcdoc initializes its subframe viewport.
      void this.#iframe.getBoundingClientRect();
      this.#iframe.srcdoc = target.srcdoc;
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
      this.#iframe.setAttribute(
        'sandbox',
        isCrossOrigin ? 'allow-scripts allow-same-origin allow-forms' : 'allow-scripts allow-forms',
      );
      this.#expectedFrameOrigin = isCrossOrigin ? targetOrigin : 'null';
      this.#framePostTargetOrigin = isCrossOrigin ? targetOrigin : '*';
      this.#iframe.removeAttribute('srcdoc');
      this.#iframe.src = target.src;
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
    if (px === null) {
      this.#zoom = 1;
      this.#frameScaler.style.width = '100%';
      this.#frameScaler.style.height = '100%';
      this.#frameWrap.style.width = '100%';
      this.#frameWrap.style.height = '100%';
      this.#frameWrap.style.minHeight = '540px';
      this.#frameWrap.style.transform = '';
      this.#vpLabel.textContent = 'Full · 100%';
      return;
    }

    const baseHeight = 700;
    let effectiveZoom = this.#zoom;
    let isFit = false;
    if (this.#autoFit) {
      const avail = this.element.clientWidth > 80 ? this.element.clientWidth - 40 : px;
      effectiveZoom = Math.max(0.35, Math.min(1, Math.floor((avail / px) * 100) / 100));
      isFit = effectiveZoom < 0.99;
      this.#zoom = effectiveZoom;
    }

    this.#frameWrap.style.width = `${px}px`;
    this.#frameWrap.style.height = `${baseHeight}px`;
    this.#frameWrap.style.minHeight = '';
    this.#frameWrap.style.transform = effectiveZoom === 1 ? '' : `scale(${effectiveZoom})`;
    this.#frameScaler.style.width = `${Math.round(px * effectiveZoom)}px`;
    this.#frameScaler.style.height = `${Math.round(baseHeight * effectiveZoom)}px`;
    this.#vpLabel.textContent = `${px}px · ${Math.round(effectiveZoom * 100)}%${isFit ? ' Fit' : ''}`;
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
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    window.removeEventListener('message', this.#messageListener);
  }

  #post(msg: BridgeHostToFrame): void {
    try {
      this.#iframe.contentWindow?.postMessage(msg, this.#framePostTargetOrigin);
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
        if (this.#selectedNode) {
          this.#post({ channel: 'meinter-bridge', nonce: this.#nonce, type: 'mi:select-id', id: this.#selectedNode.id });
        }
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
