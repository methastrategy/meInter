import {
  MeInterCamera,
  MeInterWasmBridge,
  type MeInterRenderer,
} from '../engine/wasm-bridge.js';
import type {
  CanvasTheme,
  Command,
  ComputedLayout,
  ComputedRect,
  Document as SceneDocument,
  Node,
  NodeId,
  NodeKind,
  NodeSpec,
  Page,
  PageId,
  ResizeHandle,
  SnapGuide,
} from '../engine/meinter-types.js';
import { getStageScale } from '../ui/desktop-stage.js';
import { ImageLayer } from './image-layer.js';
import {
  ARTBOARD_PRESETS,
  buildTemplateJson,
  makeTextProps,
  type ArtboardPresetId,
  type StarterTemplateId,
} from './templates.js';
import { TextLayer } from './text-layer.js';
import './canvas.css';

export type CanvasTool = 'select' | 'frame' | 'rect' | 'ellipse' | 'text' | 'image';

export interface MeInterHostBridge {
  updateStatus(id: string, content: string): void;
  setDocumentTitle(title: string): void;
  setToolDisabled(id: string, disabled: boolean): void;
  setToolActive(id: string, active: boolean): void;
}

export interface CanvasSnapshot {
  doc: SceneDocument;
  layout: ComputedLayout;
  selection: NodeId[];
  dirty: boolean;
  fileName: string | null;
  backend: string;
  zoomPct: number;
  activePage: Page;
  pages: Page[];
}

export const EMPTY_MEINTER_DOC = buildTemplateJson('blank');

type DragInteraction =
  | { kind: 'pan'; startX: number; startY: number; lastX: number; lastY: number }
  | { kind: 'marquee'; startWorldX: number; startWorldY: number; rect: ComputedRect }
  | {
      kind: 'move';
      ids: NodeId[];
      startWorldX: number;
      startWorldY: number;
      baseRect: ComputedRect;
      dx: number;
      dy: number;
      moved: boolean;
    }
  | {
      kind: 'resize';
      id: NodeId;
      handle: ResizeHandle;
      startWorldX: number;
      startWorldY: number;
      rect: ComputedRect;
      moved: boolean;
    }
  | {
      kind: 'create';
      tool: Exclude<CanvasTool, 'select'>;
      startWorldX: number;
      startWorldY: number;
      rect: ComputedRect;
    };

const TOOL_HINTS: Record<CanvasTool, string> = {
  select: 'Click or drag to select · Space+Drag to pan · Ctrl+Wheel to zoom · Double-click text to edit',
  frame: 'Click or drag on canvas to create a Frame',
  rect: 'Click or drag on canvas to create a Rectangle',
  ellipse: 'Click or drag on canvas to create an Ellipse',
  text: 'Click on canvas to place Thai/Latin Text',
  image: 'Click or drag to place an Image frame (or drop PNG/JPG/WebP onto canvas)',
};

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  NW: 'nwse-resize',
  SE: 'nwse-resize',
  NE: 'nesw-resize',
  SW: 'nesw-resize',
  N: 'ns-resize',
  S: 'ns-resize',
  E: 'ew-resize',
  W: 'ew-resize',
};

export function computeFitCamera(
  bounds: ComputedRect,
  viewportW: number,
  viewportH: number,
  padding = 48,
): { zoom: number; panX: number; panY: number } {
  const safeW = Math.max(120, viewportW - padding * 2);
  const safeH = Math.max(120, viewportH - padding * 2);
  const rawZoom = Math.min(safeW / Math.max(1, bounds.width), safeH / Math.max(1, bounds.height));
  const zoom = Math.max(0.05, Math.min(rawZoom, 4));
  const panX = Math.round((viewportW - bounds.width * zoom) / 2 - bounds.x * zoom);
  const panY = Math.round((viewportH - bounds.height * zoom) / 2 - bounds.y * zoom);
  return { zoom, panX, panY };
}

export function getDocumentPages(doc: SceneDocument): { pages: Page[]; activePage: Page } {
  const pages: Page[] =
    doc.pages && doc.pages.length > 0
      ? doc.pages
      : [{ id: 'page-1', name: 'Page 1', rootId: doc.rootId }];
  const activePage =
    pages.find((p) => p.id === doc.activePageId) ??
    pages.find((p) => p.rootId === doc.rootId) ??
    pages[0];
  return { pages, activePage };
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export class CanvasController {
  readonly element = document.createElement('div');
  readonly #viewport = document.createElement('div');
  readonly #canvas = document.createElement('canvas');
  readonly #imageLayer = new ImageLayer();
  readonly #textLayer = new TextLayer();
  readonly #messageEl = document.createElement('p');
  readonly #hintEl = document.createElement('span');
  readonly #fitBtn = document.createElement('button');
  readonly #zoomBtn = document.createElement('button');

  #host?: MeInterHostBridge;
  #bridge?: MeInterWasmBridge;
  #camera?: MeInterCamera;
  #renderer?: MeInterRenderer;
  #doc?: SceneDocument;
  #layout?: ComputedLayout;
  #previewLayout?: ComputedLayout;

  #theme: CanvasTheme = 'dark';
  #tool: CanvasTool = 'select';
  #selection: NodeId[] = [];
  #guides: SnapGuide[] = [];
  #marquee: ComputedRect | null = null;
  #drag?: DragInteraction;
  #spaceHeld = false;
  #rafId = 0;
  #dirty = false;
  #dirtyDoc = false;
  #fileName: string | null = null;
  #listeners = new Set<(snapshot: CanvasSnapshot) => void>();
  #resizeObserver?: ResizeObserver;
  #nextIdCounter = 1;
  #isCanvasVisible = () => true;
  #onToast?: (msg: string, type?: 'info' | 'success' | 'error') => void;
  #onRequestImagePick?: (onPicked: (file: File) => void) => void;

  constructor(opts?: {
    isActive?: () => boolean;
    onToast?: (msg: string, type?: 'info' | 'success' | 'error') => void;
    onRequestImagePick?: (onPicked: (file: File) => void) => void;
  }) {
    if (opts?.isActive) this.#isCanvasVisible = opts.isActive;
    this.#onToast = opts?.onToast;
    this.#onRequestImagePick = opts?.onRequestImagePick;

    this.element.className = 'meinter-canvas';
    this.element.dataset.theme = this.#theme;

    this.#viewport.className = 'meinter-viewport';
    this.#viewport.tabIndex = 0;
    this.#viewport.append(this.#canvas, this.#imageLayer.element, this.#textLayer.element);

    this.#messageEl.className = 'meinter-canvas-message';
    this.#messageEl.hidden = true;

    const toolbar = document.createElement('div');
    toolbar.className = 'meinter-canvas-toolbar';

    this.#hintEl.className = 'meinter-tool-hint';
    this.#hintEl.textContent = TOOL_HINTS.select;

    this.#fitBtn.type = 'button';
    this.#fitBtn.textContent = 'Fit';
    this.#fitBtn.title = 'Zoom to Fit (Shift+1)';
    this.#fitBtn.setAttribute('aria-label', 'Zoom to fit page');
    this.#fitBtn.addEventListener('click', () => this.zoomToFit());

    this.#zoomBtn.type = 'button';
    this.#zoomBtn.textContent = '100%';
    this.#zoomBtn.title = 'Reset Zoom to 100% (Shift+0)';
    this.#zoomBtn.setAttribute('aria-label', 'Reset canvas zoom to 100%');
    this.#zoomBtn.addEventListener('click', () => this.resetZoom());

    toolbar.append(this.#hintEl, this.#fitBtn, this.#zoomBtn);
    this.element.append(this.#viewport, this.#messageEl, toolbar);

    this.bindEvents();
  }

  async connect(host: MeInterHostBridge, initialTemplate: StarterTemplateId = 'design-system'): Promise<void> {
    this.#host = host;
    try {
      const bridge = await MeInterWasmBridge.create();
      this.#bridge = bridge;
      bridge.loadMeInter(buildTemplateJson(initialTemplate));
      this.#doc = bridge.getState();
      this.#layout = bridge.computeLayout();
      this.#camera = bridge.createCamera();
      this.fitOnDocument();

      try {
        this.#renderer = await bridge.createRenderer(this.#canvas);
        this.element.dataset.renderer = this.#renderer.backend;
        this.#messageEl.hidden = true;
      } catch (renderError) {
        this.element.dataset.renderer = 'offline';
        const reason = renderError instanceof Error ? renderError.message : String(renderError);
        this.showMessage(`Canvas GPU renderer unavailable (${reason}). Hybrid DOM layer & engine remain active.`);
      }

      this.syncCanvasSize();
      this.#resizeObserver = new ResizeObserver(() => this.syncCanvasSize());
      this.#resizeObserver.observe(this.#viewport);

      this.updateShellState();
      this.scheduleRender();
      this.notifyListeners();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.showMessage(`Failed to initialize meInter WASM engine: ${message}`);
    }
  }

  subscribe(listener: (snapshot: CanvasSnapshot) => void): () => void {
    this.#listeners.add(listener);
    const snapshot = this.getSnapshot();
    if (snapshot) listener(snapshot);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getTheme(): CanvasTheme {
    return this.#theme;
  }

  getBackendLabel(): string {
    return this.#renderer?.backend === 'webgpu'
      ? 'WebGPU'
      : this.#renderer?.backend === 'webgl2'
        ? 'WebGL2'
        : 'Offline';
  }

  getSnapshot(): CanvasSnapshot | undefined {
    if (!this.#doc || !this.#layout) return undefined;
    const { pages, activePage } = getDocumentPages(this.#doc);
    return {
      doc: this.#doc,
      layout: this.#layout,
      selection: [...this.#selection],
      dirty: this.#dirtyDoc,
      fileName: this.#fileName,
      backend: this.getBackendLabel(),
      zoomPct: Math.round((this.#camera?.state.zoom ?? 1) * 100),
      activePage,
      pages,
    };
  }

  isReady(): boolean {
    return Boolean(this.#bridge && this.#doc && this.#layout);
  }

  dispatch(command: Command): void {
    this.commitCommand(command);
  }

  selectNodes(ids: NodeId[]): void {
    if (!this.#doc) return;
    const valid = ids.filter((id) => id !== this.#doc!.rootId && Boolean(this.#doc!.nodes[id]));
    this.#selection = valid;
    this.updateShellState();
    this.scheduleRender();
    this.notifyListeners();
  }

  exportDocumentJson(): string {
    if (!this.#bridge) throw new Error('Canvas engine is not initialized yet.');
    return this.#bridge.exportMeInter();
  }

  exportSvg(): string {
    if (!this.#bridge) throw new Error('Canvas engine is not initialized yet.');
    return this.#bridge.exportSvg();
  }

  exportHtmlCss(): string {
    if (!this.#bridge) throw new Error('Canvas engine is not initialized yet.');
    return this.#bridge.exportHtmlCss();
  }

  exportTailwind(): string {
    if (!this.#bridge) throw new Error('Canvas engine is not initialized yet.');
    return this.#bridge.exportTailwind();
  }

  loadDocumentJson(json: string, fileName?: string | null): void {
    if (!this.#bridge) throw new Error('Canvas engine is not initialized yet.');
    this.#bridge.loadMeInter(json);
    this.#bridge.clearPreview();
    this.#previewLayout = undefined;
    this.#doc = this.#bridge.getState();
    this.#layout = this.#bridge.computeLayout();
    this.#selection = [];
    this.#guides = [];
    this.#marquee = null;
    this.#dirtyDoc = false;
    this.#fileName = fileName ?? null;
    this.fitOnDocument();
    this.updateShellState();
    this.scheduleRender();
    this.notifyListeners();
  }

  loadStarterTemplate(templateId: StarterTemplateId): void {
    this.loadDocumentJson(buildTemplateJson(templateId), null);
  }

  newDocument(): void {
    this.loadStarterTemplate('blank');
  }

  markSaved(fileName?: string | null): void {
    this.#dirtyDoc = false;
    if (fileName !== undefined) this.#fileName = fileName;
    this.updateShellState();
    this.notifyListeners();
  }

  chooseTool(tool: CanvasTool): void {
    this.#tool = tool;
    this.#hintEl.textContent = TOOL_HINTS[tool];
    this.#viewport.style.cursor = tool === 'select' ? 'default' : 'crosshair';
    this.syncToolButtons();
  }

  toggleTheme(): void {
    this.#theme = this.#theme === 'dark' ? 'light' : 'dark';
    this.element.dataset.theme = this.#theme;
    this.scheduleRender();
  }

  resetZoom(): void {
    if (!this.#camera) return;
    this.#camera.reset();
    this.centerOnDocument();
    this.updateZoomLabel();
    this.scheduleRender();
  }

  resetView(): void {
    this.zoomToFit();
  }

  zoomToFit(): void {
    this.fitOnDocument();
    this.updateZoomLabel();
    this.scheduleRender();
  }

  zoomToSelection(): void {
    if (!this.#camera || this.#selection.length === 0) {
      this.zoomToFit();
      return;
    }
    const bounds = this.selectionBounds(this.#selection);
    if (!bounds) return;
    this.applyCameraFit(bounds, 64);
    this.updateZoomLabel();
    this.scheduleRender();
  }

  insertArtboardPreset(presetId: ArtboardPresetId): void {
    if (!this.#doc || !this.#layout) return;
    const preset = ARTBOARD_PRESETS[presetId];
    const root = this.#doc.nodes[this.#doc.rootId];
    let nextX = 0;
    if (root && root.children.length > 0) {
      let maxRight = -Infinity;
      for (const childId of root.children) {
        const r = this.#layout[childId];
        if (r) maxRight = Math.max(maxRight, r.x + r.width);
      }
      if (Number.isFinite(maxRight)) nextX = Math.round(maxRight + 80);
    }
    const id = `artboard-${preset.id}-${Date.now().toString(36)}-${this.#nextIdCounter++}`;
    this.commitCommand({
      type: 'CreateNode',
      node: {
        id,
        kind: 'Frame',
        name: preset.name,
        x: nextX,
        y: 0,
        width: preset.width,
        height: preset.height,
        fill: preset.fill,
        stroke: { color: preset.stroke, width: 1 },
        radius: preset.radius,
      },
    });
    this.#selection = [id];
    this.zoomToSelection();
    this.notifyListeners();
    this.#onToast?.(`Inserted ${preset.name}`, 'success');
  }

  // Multi-Page Helpers (Milestone C)
  createPage(name?: string): void {
    if (!this.#doc) return;
    const { pages } = getDocumentPages(this.#doc);
    const pageNum = pages.length + 1;
    const pageId = `page-${Date.now().toString(36)}-${this.#nextIdCounter++}`;
    this.commitCommand({
      type: 'CreatePage',
      page_id: pageId,
      name: name?.trim() || `Page ${pageNum}`,
    });
    this.#selection = [];
    this.fitOnDocument();
    this.notifyListeners();
  }

  renamePage(pageId: PageId, name: string): void {
    const clean = name.trim();
    if (!clean) return;
    this.commitCommand({ type: 'RenamePage', page_id: pageId, name: clean });
  }

  deletePage(pageId: PageId): void {
    this.commitCommand({ type: 'DeletePage', page_id: pageId });
    this.#selection = [];
    this.fitOnDocument();
    this.notifyListeners();
  }

  setActivePage(pageId: PageId): void {
    if (!this.#bridge || !this.#doc) return;
    this.commitCommand({ type: 'SetActivePage', page_id: pageId });
    this.#selection = [];
    this.fitOnDocument();
    this.notifyListeners();
  }

  // Component Master / Instance Helpers (Milestone C)
  createComponent(nodeId?: NodeId): void {
    const targetId = nodeId ?? this.#selection[0];
    if (!targetId || !this.#doc) return;
    const node = this.#doc.nodes[targetId];
    if (!node || node.kind !== 'Frame') {
      this.#onToast?.('Select a Frame to create a Component Master', 'info');
      return;
    }
    this.commitCommand({ type: 'CreateComponent', node_id: targetId });
    this.#onToast?.(`Created component "${node.name}"`, 'success');
  }

  instantiateComponent(componentId: NodeId): void {
    if (!this.#doc || !this.#layout) return;
    const master = this.#doc.nodes[componentId];
    if (!master) return;
    const masterRect = this.#layout[componentId];
    const x = masterRect ? Math.round(masterRect.x + masterRect.width + 48) : 60;
    const y = masterRect ? Math.round(masterRect.y) : 60;
    const instanceId = `inst-${Date.now().toString(36)}-${this.#nextIdCounter++}`;
    this.commitCommand({
      type: 'InstantiateComponent',
      component_id: componentId,
      parent_id: this.#doc.rootId,
      instance_id: instanceId,
      x,
      y,
    });
    this.#selection = [instanceId];
    this.zoomToSelection();
    this.notifyListeners();
    this.#onToast?.(`Inserted instance of "${master.name}"`, 'success');
  }

  detachInstance(nodeId?: NodeId): void {
    const targetId = nodeId ?? this.#selection[0];
    if (!targetId) return;
    this.commitCommand({ type: 'DetachInstance', node_id: targetId });
    this.#onToast?.('Detached instance into independent Frame', 'info');
  }

  getComponents(): Node[] {
    if (!this.#doc) return [];
    return Object.values(this.#doc.nodes).filter((n) => Boolean(n.componentId) && !n.instanceOf);
  }

  async insertImageFile(file: File, targetRect?: ComputedRect): Promise<void> {
    if (!this.#doc) return;
    if (!file.type.startsWith('image/')) {
      this.#onToast?.('Unsupported image file. Use PNG, JPG, or WebP.', 'error');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      const assetId = `img-${Date.now().toString(36)}-${this.#nextIdCounter++}`;
      const nodeId = `image-${Date.now().toString(36)}-${this.#nextIdCounter++}`;

      const rect = targetRect ?? { x: 80, y: 80, width: 320, height: 220 };
      this.commitCommand({ type: 'SetAsset', asset_id: assetId, data_url: dataUrl });
      this.commitCommand({
        type: 'CreateNode',
        node: {
          id: nodeId,
          kind: 'Image',
          name: file.name.replace(/\.[^.]+$/, '') || 'Image',
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.max(40, Math.round(rect.width)),
          height: Math.max(40, Math.round(rect.height)),
          radius: 8,
          image: {
            assetId,
            fit: 'cover',
            alt: file.name,
          },
        },
      });
      this.#selection = [nodeId];
      this.chooseTool('select');
      this.notifyListeners();
      this.#onToast?.(`Added image "${file.name}"`, 'success');
    } catch (error) {
      this.#onToast?.(
        `Failed to load image: ${error instanceof Error ? error.message : String(error)}`,
        'error',
      );
    }
  }

  toggleAutoLayout(): void {
    if (!this.#bridge || !this.#doc || this.#selection.length !== 1) return;
    const node = this.#doc.nodes[this.#selection[0]];
    if (!node || node.kind !== 'Frame') return;
    const nextMode = node.layoutMode === 'free' ? 'flex-row' : 'free';
    this.commitCommand({
      type: 'UpdateProps',
      node_id: node.id,
      patch: { layoutMode: nextMode, gap: 16 },
    });
  }

  relayout(): void {
    this.syncCanvasSize();
  }

  dispose(): void {
    if (this.#rafId) cancelAnimationFrame(this.#rafId);
    this.#resizeObserver?.disconnect();
    this.#renderer?.dispose();
    this.#bridge?.dispose();
  }

  private getPageContentBounds(): ComputedRect | undefined {
    if (!this.#layout || !this.#doc) return undefined;
    const root = this.#doc.nodes[this.#doc.rootId];
    if (!root || root.children.length === 0) return this.#layout[this.#doc.rootId];
    return this.selectionBounds(root.children) ?? this.#layout[this.#doc.rootId];
  }

  private applyCameraFit(bounds: ComputedRect, padding = 48): void {
    if (!this.#camera) return;
    const width = this.#viewport.clientWidth || 1100;
    const height = this.#viewport.clientHeight || 720;
    const fit = computeFitCamera(bounds, width, height, padding);
    this.#camera.reset();
    if (fit.zoom !== 1) {
      this.#camera.zoomAt(0, 0, fit.zoom);
    }
    this.#camera.pan(fit.panX - this.#camera.state.panX, fit.panY - this.#camera.state.panY);
  }

  private fitOnDocument(): void {
    const bounds = this.getPageContentBounds();
    if (bounds) this.applyCameraFit(bounds, 52);
    this.updateZoomLabel();
  }

  private centerOnDocument(): void {
    if (!this.#camera || !this.#layout || !this.#doc) return;
    const width = this.#viewport.clientWidth || 960;
    const height = this.#viewport.clientHeight || 640;
    const targetRect = this.getPageContentBounds();
    if (targetRect) {
      const panX = Math.round((width - targetRect.width) / 2 - targetRect.x);
      const panY = Math.round((height - targetRect.height) / 2 - targetRect.y);
      this.#camera.pan(panX - this.#camera.state.panX, panY - this.#camera.state.panY);
    }
    this.updateZoomLabel();
  }

  private syncCanvasSize(): void {
    const width = Math.floor(this.#viewport.clientWidth);
    const height = Math.floor(this.#viewport.clientHeight);
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.#canvas.width = Math.max(1, Math.floor(width * dpr));
    this.#canvas.height = Math.max(1, Math.floor(height * dpr));
    this.#renderer?.resize(width, height, dpr);
    this.scheduleRender();
  }

  private scheduleRender(): void {
    this.#dirty = true;
    if (this.#rafId) return;
    this.#rafId = requestAnimationFrame(() => {
      this.#rafId = 0;
      if (!this.#dirty) return;
      this.#dirty = false;
      this.renderFrame();
    });
  }

  private renderFrame(): void {
    if (!this.#camera || !this.#doc || !this.#layout) return;
    const activeLayout = this.#previewLayout ?? this.#layout;
    this.#renderer?.render({
      camera: this.#camera.state,
      theme: this.#theme,
      selection: this.#selection,
      showHandles: this.#selection.length === 1 && this.#drag?.kind !== 'pan' && !this.#spaceHeld,
      marquee: this.#marquee,
      guides: this.#guides,
    });
    this.#imageLayer.frame(this.#doc, activeLayout, this.#camera.state, this.#selection);
    this.#textLayer.frame(this.#doc, activeLayout, this.#camera.state);
  }

  private commitCommand(command: Command): void {
    if (!this.#bridge) return;
    try {
      this.#bridge.clearPreview();
      this.#previewLayout = undefined;
      this.#doc = this.#bridge.dispatch(command);
      this.#layout = this.#bridge.computeLayout();
      this.#selection = this.#selection.filter((id) => Boolean(this.#doc?.nodes[id]));
      this.#dirtyDoc = true;
      this.updateShellState();
      this.scheduleRender();
      this.notifyListeners();
    } catch (error) {
      this.#onToast?.(error instanceof Error ? error.message : String(error), 'error');
    }
  }

  private notifyListeners(): void {
    const snapshot = this.getSnapshot();
    if (!snapshot) return;
    for (const listener of this.#listeners) {
      listener(snapshot);
    }
  }

  private updateShellState(): void {
    if (!this.#host || !this.#doc) return;
    const backendLabel = this.getBackendLabel();
    const zoomPct = Math.round((this.#camera?.state.zoom ?? 1) * 100);
    const selCount = this.#selection.length;
    const statusText = selCount
      ? `${backendLabel} · ${zoomPct}% · ${selCount} selected`
      : `${backendLabel} · ${zoomPct}%`;
    this.#host.updateStatus('status-msg', statusText);
    const docLabel = this.#fileName ?? 'Untitled.meinter';
    this.#host.setDocumentTitle(`${docLabel}${this.#dirtyDoc ? ' *' : ''}`);
    this.updateAutoLayoutButton();
  }

  private updateZoomLabel(): void {
    if (!this.#camera) return;
    this.#zoomBtn.textContent = `${Math.round(this.#camera.state.zoom * 100)}%`;
    this.updateShellState();
  }

  private updateAutoLayoutButton(): void {
    const canToggle =
      this.#selection.length === 1 &&
      this.#doc?.nodes[this.#selection[0]]?.kind === 'Frame';
    this.#host?.setToolDisabled('autolayout', !canToggle);
  }

  private syncToolButtons(): void {
    const toolIds: CanvasTool[] = ['select', 'frame', 'rect', 'ellipse', 'text', 'image'];
    for (const id of toolIds) {
      this.#host?.setToolActive(id, this.#tool === id);
    }
  }

  private showMessage(text: string): void {
    this.#messageEl.textContent = text;
    this.#messageEl.hidden = false;
  }

  private bindEvents(): void {
    this.#viewport.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    this.#viewport.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    window.addEventListener('pointermove', (event) => this.onPointerMove(event));
    window.addEventListener('pointerup', (event) => this.onPointerUp(event));
    this.#viewport.addEventListener('dblclick', (event) => this.onDoubleClick(event));
    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.onKeyUp(event));
  }

  private localPoint(event: MouseEvent | PointerEvent | WheelEvent): [number, number] {
    const rect = this.#viewport.getBoundingClientRect();
    const scale = getStageScale(this.#viewport);
    return [(event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale];
  }

  private onWheel(event: WheelEvent): void {
    if (!this.#camera) return;
    event.preventDefault();
    const [sx, sy] = this.localPoint(event);
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.0025);
      this.#camera.zoomAt(sx, sy, factor);
      this.updateZoomLabel();
    } else {
      this.#camera.pan(-event.deltaX, -event.deltaY);
    }
    this.scheduleRender();
  }

  private onPointerDown(event: PointerEvent): void {
    if (!this.#bridge || !this.#camera || !this.#doc || !this.#layout) return;
    this.#textLayer.finish();
    this.#viewport.focus({ preventScroll: true });

    const [sx, sy] = this.localPoint(event);
    const [wx, wy] = this.#camera.screenToWorld(sx, sy);

    if (event.button === 1 || (event.button === 0 && this.#spaceHeld)) {
      this.#drag = { kind: 'pan', startX: sx, startY: sy, lastX: sx, lastY: sy };
      this.#viewport.style.cursor = 'grabbing';
      this.#viewport.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;

    if (this.#tool !== 'select') {
      this.#drag = {
        kind: 'create',
        tool: this.#tool,
        startWorldX: wx,
        startWorldY: wy,
        rect: { x: wx, y: wy, width: 0, height: 0 },
      };
      this.#marquee = { x: wx, y: wy, width: 0, height: 0 };
      this.#viewport.setPointerCapture(event.pointerId);
      this.scheduleRender();
      return;
    }

    if (this.#selection.length === 1) {
      const selectedId = this.#selection[0];
      const handle = this.#bridge.hitResizeHandle(selectedId, this.#camera, sx, sy);
      const currentRect = this.#layout[selectedId];
      if (handle && currentRect) {
        this.#drag = {
          kind: 'resize',
          id: selectedId,
          handle,
          startWorldX: wx,
          startWorldY: wy,
          rect: { ...currentRect },
          moved: false,
        };
        this.#viewport.style.cursor = HANDLE_CURSORS[handle];
        this.#viewport.setPointerCapture(event.pointerId);
        return;
      }
    }

    const hitId = this.#bridge.hitTest(wx, wy);
    if (hitId) {
      if (event.shiftKey) {
        this.#selection = this.#selection.includes(hitId)
          ? this.#selection.filter((id) => id !== hitId)
          : [...this.#selection, hitId];
      } else if (!this.#selection.includes(hitId)) {
        this.#selection = [hitId];
      }

      const baseRect = this.selectionBounds(this.#selection);
      if (baseRect) {
        this.#drag = {
          kind: 'move',
          ids: [...this.#selection],
          startWorldX: wx,
          startWorldY: wy,
          baseRect,
          dx: 0,
          dy: 0,
          moved: false,
        };
      }
      this.updateShellState();
      this.#viewport.setPointerCapture(event.pointerId);
      this.scheduleRender();
      this.notifyListeners();
      return;
    }

    if (!event.shiftKey) this.#selection = [];
    this.#drag = {
      kind: 'marquee',
      startWorldX: wx,
      startWorldY: wy,
      rect: { x: wx, y: wy, width: 0, height: 0 },
    };
    this.#marquee = { x: wx, y: wy, width: 0, height: 0 };
    this.updateShellState();
    this.#viewport.setPointerCapture(event.pointerId);
    this.scheduleRender();
    this.notifyListeners();
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.#bridge || !this.#camera) return;
    const [sx, sy] = this.localPoint(event);
    const [wx, wy] = this.#camera.screenToWorld(sx, sy);

    if (!this.#drag) {
      if (this.#tool === 'select' && !this.#spaceHeld && this.#selection.length === 1) {
        const handle = this.#bridge.hitResizeHandle(this.#selection[0], this.#camera, sx, sy);
        this.#viewport.style.cursor = handle ? HANDLE_CURSORS[handle] : 'default';
      }
      return;
    }

    const threshold = 6 / this.#camera.state.zoom;
    switch (this.#drag.kind) {
      case 'pan': {
        this.#camera.pan(sx - this.#drag.lastX, sy - this.#drag.lastY);
        this.#drag.lastX = sx;
        this.#drag.lastY = sy;
        this.scheduleRender();
        break;
      }
      case 'marquee':
      case 'create': {
        const x = Math.min(this.#drag.startWorldX, wx);
        const y = Math.min(this.#drag.startWorldY, wy);
        const width = Math.abs(wx - this.#drag.startWorldX);
        const height = Math.abs(wy - this.#drag.startWorldY);
        this.#drag.rect = { x, y, width, height };
        this.#marquee = this.#drag.rect;
        if (this.#drag.kind === 'marquee') {
          this.#selection = this.#bridge.marqueeSelect(this.#drag.rect);
          this.updateShellState();
          this.notifyListeners();
        }
        this.scheduleRender();
        break;
      }
      case 'move': {
        const rawDx = wx - this.#drag.startWorldX;
        const rawDy = wy - this.#drag.startWorldY;
        const proposed: ComputedRect = {
          x: this.#drag.baseRect.x + rawDx,
          y: this.#drag.baseRect.y + rawDy,
          width: this.#drag.baseRect.width,
          height: this.#drag.baseRect.height,
        };
        const snap = this.#bridge.computeSnap(this.#drag.ids, proposed, threshold);
        this.#drag.dx = rawDx + snap.dx;
        this.#drag.dy = rawDy + snap.dy;
        this.#drag.moved = this.#drag.moved || Math.hypot(rawDx, rawDy) > 0.5;
        this.#guides = snap.guides;
        this.#previewLayout = this.#bridge.previewLayout({
          type: 'MoveNodes',
          node_ids: this.#drag.ids,
          dx: this.#drag.dx,
          dy: this.#drag.dy,
        });
        this.scheduleRender();
        break;
      }
      case 'resize': {
        const dx = wx - this.#drag.startWorldX;
        const dy = wy - this.#drag.startWorldY;
        const resized = this.#bridge.computeResize(
          this.#drag.id,
          this.#drag.handle,
          dx,
          dy,
          threshold,
        );
        this.#drag.rect = resized.rect;
        this.#drag.moved = this.#drag.moved || Math.hypot(dx, dy) > 0.5;
        this.#guides = resized.guides;
        this.#previewLayout = this.#bridge.previewLayout({
          type: 'UpdateProps',
          node_id: this.#drag.id,
          patch: resized.rect,
        });
        this.scheduleRender();
        break;
      }
    }
  }

  private onPointerUp(event: PointerEvent): void {
    if (!this.#drag || !this.#bridge) return;
    const drag = this.#drag;
    this.#drag = undefined;
    this.#marquee = null;
    this.#guides = [];
    this.#bridge.clearPreview();
    this.#previewLayout = undefined;
    this.#viewport.style.cursor = this.#spaceHeld
      ? 'grab'
      : this.#tool === 'select'
        ? 'default'
        : 'crosshair';

    if (this.#viewport.hasPointerCapture(event.pointerId)) {
      this.#viewport.releasePointerCapture(event.pointerId);
    }

    if (drag.kind === 'move' && drag.moved && (drag.dx !== 0 || drag.dy !== 0)) {
      this.commitCommand({
        type: 'MoveNodes',
        node_ids: drag.ids,
        dx: drag.dx,
        dy: drag.dy,
      });
    } else if (drag.kind === 'resize' && drag.moved) {
      this.commitCommand({
        type: 'UpdateProps',
        node_id: drag.id,
        patch: drag.rect,
      });
    } else if (drag.kind === 'create') {
      this.createNodeFromTool(drag.tool, drag.rect);
    } else {
      this.scheduleRender();
    }
  }

  private createNodeFromTool(tool: Exclude<CanvasTool, 'select'>, rect: ComputedRect): void {
    if (tool === 'image') {
      const targetRect: ComputedRect = {
        x: rect.x,
        y: rect.y,
        width: rect.width > 8 ? rect.width : 280,
        height: rect.height > 8 ? rect.height : 180,
      };
      if (this.#onRequestImagePick) {
        this.#onRequestImagePick((file) => {
          void this.insertImageFile(file, targetRect);
        });
        this.chooseTool('select');
        return;
      }
      const id = `image-${Date.now().toString(36)}-${this.#nextIdCounter++}`;
      this.commitCommand({
        type: 'CreateNode',
        node: {
          id,
          kind: 'Image',
          name: `Image ${this.#nextIdCounter - 1}`,
          x: Math.round(targetRect.x),
          y: Math.round(targetRect.y),
          width: Math.round(targetRect.width),
          height: Math.round(targetRect.height),
          fill: '#1e2026',
          stroke: { color: '#383a42', width: 1 },
          radius: 8,
        },
      });
      this.#selection = [id];
      this.chooseTool('select');
      return;
    }

    const kindMap: Record<Exclude<CanvasTool, 'select' | 'image'>, NodeKind> = {
      frame: 'Frame',
      rect: 'Rect',
      ellipse: 'Ellipse',
      text: 'Text',
    };
    const defaultSize: Record<Exclude<CanvasTool, 'select' | 'image'>, [number, number]> = {
      frame: [360, 240],
      rect: [160, 100],
      ellipse: [100, 100],
      text: [240, 44],
    };
    const [dw, dh] = defaultSize[tool];
    const width = Math.round(rect.width > 8 ? rect.width : dw);
    const height = Math.round(rect.height > 8 ? rect.height : dh);
    const id = `${tool}-${Date.now().toString(36)}-${this.#nextIdCounter++}`;

    const spec: NodeSpec = {
      id,
      kind: kindMap[tool],
      name: `${kindMap[tool]} ${this.#nextIdCounter - 1}`,
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width,
      height,
      fill:
        tool === 'frame'
          ? '#16171b'
          : tool === 'text'
            ? (this.#theme === 'dark' ? '#e4e4e7' : '#18181b')
            : tool === 'ellipse'
              ? '#a3e635'
              : '#262830',
      radius: tool === 'frame' ? 14 : tool === 'rect' ? 10 : null,
      stroke: tool === 'frame' ? { color: '#383a42', width: 1 } : null,
      text: tool === 'text' ? makeTextProps('พิมพ์ข้อความ / Type here', 22, 500, 1.45) : null,
    };

    this.commitCommand({ type: 'CreateNode', node: spec });
    this.#selection = [id];
    this.chooseTool('select');
    this.updateShellState();
    this.scheduleRender();

    if (tool === 'text' && this.#doc && this.#layout) {
      const node = this.#doc.nodes[id];
      const bounds = this.#layout[id];
      if (node && bounds) {
        this.#textLayer.edit(node, bounds, this.#doc, (content) => {
          this.commitCommand({
            type: 'UpdateProps',
            node_id: id,
            patch: { text: { ...makeTextProps(content), content } },
          });
        });
      }
    }
  }

  private onDoubleClick(event: MouseEvent): void {
    if (!this.#bridge || !this.#camera || !this.#doc || !this.#layout) return;
    const [sx, sy] = this.localPoint(event);
    const [wx, wy] = this.#camera.screenToWorld(sx, sy);
    const hitId = this.#bridge.hitTest(wx, wy);
    if (!hitId) return;
    const node = this.#doc.nodes[hitId];
    const bounds = this.#layout[hitId];
    if (node?.kind === 'Text' && bounds) {
      this.#selection = [hitId];
      this.scheduleRender();
      this.#textLayer.edit(node, bounds, this.#doc, (content) => {
        if (!node.text) return;
        this.commitCommand({
          type: 'UpdateProps',
          node_id: hitId,
          patch: { text: { ...node.text, content } },
        });
      });
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.#isCanvasVisible()) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }

    if (event.code === 'Space') {
      if (!this.#spaceHeld) {
        this.#spaceHeld = true;
        this.#viewport.style.cursor = 'grab';
        this.scheduleRender();
      }
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.commitCommand({ type: event.shiftKey ? 'Redo' : 'Undo' });
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      this.commitCommand({ type: 'Redo' });
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.shiftKey && event.code === 'Digit1') {
      event.preventDefault();
      this.zoomToFit();
      return;
    }
    if (event.shiftKey && event.code === 'Digit2') {
      event.preventDefault();
      this.zoomToSelection();
      return;
    }
    if (event.shiftKey && event.code === 'Digit0') {
      event.preventDefault();
      this.resetZoom();
      return;
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.#selection.length) {
        event.preventDefault();
        this.commitCommand({ type: 'DeleteNodes', node_ids: [...this.#selection] });
        this.#selection = [];
      }
      return;
    }

    switch (event.key.toLowerCase()) {
      case 'v': this.chooseTool('select'); break;
      case 'f': this.chooseTool('frame'); break;
      case 'r': this.chooseTool('rect'); break;
      case 'o': this.chooseTool('ellipse'); break;
      case 't': this.chooseTool('text'); break;
      case 'i': this.chooseTool('image'); break;
      case 'a': this.toggleAutoLayout(); break;
      case 'escape':
        this.#selection = [];
        this.chooseTool('select');
        this.updateShellState();
        this.scheduleRender();
        this.notifyListeners();
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === 'Space' && this.#spaceHeld) {
      this.#spaceHeld = false;
      this.#viewport.style.cursor = this.#tool === 'select' ? 'default' : 'crosshair';
      this.scheduleRender();
    }
  }

  private selectionBounds(ids: NodeId[]): ComputedRect | undefined {
    if (!this.#layout) return undefined;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of ids) {
      const r = this.#layout[id];
      if (!r) continue;
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.width);
      maxY = Math.max(maxY, r.y + r.height);
    }
    if (!Number.isFinite(minX)) return undefined;
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }
}
