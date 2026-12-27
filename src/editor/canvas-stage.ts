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

export class CanvasStage {
  readonly element = document.createElement('section');
  readonly #viewportBar = document.createElement('div');
  readonly #vpLabel = document.createElement('strong');
  readonly #frameScaler = document.createElement('div');
  readonly #frameWrap = document.createElement('div');
  readonly #iframe = document.createElement('iframe');
  readonly #gizmoLayer = document.createElement('div');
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

    this.#gizmoLayer.append(this.#hoverBox, this.#selectBox);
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
        } else {
          this.#renderBox(this.#hoverBox, this.#hoverBadge, data.rect, `<${data.tag ?? 'el'}>`);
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
