/**
 * Modular 4-Zone Frameless Darkroom Orchestrator (`MeInterApp`).
 * Wires HomeView, CanvasController, LayersPanel, InspectorPanel, TokensPanel,
 * Command Palette (Ctrl+K), PaneResizers, WindowChromeController, and 1920x1080 Virtual Desktop Stage.
 */

import { CanvasController, readImageFileAsDataUrl, type MeInterHostBridge } from '../canvas/canvas-controller.js';
import type { StarterTemplateId } from '../canvas/templates.js';
import type { NodeId } from '../engine/meinter-types.js';
import {
  formatTokensAsCss,
  openMeInterFile,
  readDroppedMeInterFile,
  saveMeInterFile,
  type MeInterFileHandle,
} from '../storage/meinter-file.js';
import { openExportModal } from '../studio/export-modal.js';
import { InspectorPanel } from '../studio/inspector-panel.js';
import { LayersPanel } from '../studio/layers-panel.js';
import { TokensPanel } from '../studio/tokens-panel.js';
import { createActivityRail, type WorkspaceRoute } from './activity-rail.js';
import { openCommandPalette, type PaletteCommand } from './command-palette.js';
import {
  applyDesktopStageScale,
  createDesktopTaskbar,
  isTauriEnv,
  type TaskbarHandle,
} from './desktop-stage.js';
import { createHeaderBar, type HeaderBarHandle, type MenuEntry } from './header-bar.js';
import { HomeView, recordRecentDocument, type RecentDocumentEntry } from './home-view.js';
import { showToast } from './modals.js';
import {
  applyPaneLayoutVars,
  attachDockResizer,
  loadPaneLayout,
  savePaneLayout,
  type PaneLayoutPrefs,
} from './pane-resizers.js';
import { createShortcutsView } from './shortcuts-view.js';
import { createStatusBar } from './status-bar.js';
import {
  createDesktopShortcutLayer,
  createResizeHandles,
  WindowChromeController,
} from './window-chrome.js';

export class MeInterApp {
  readonly #container: HTMLElement;
  readonly #appEl = document.createElement('div');
  readonly #windowChrome = new WindowChromeController();
  readonly #layoutPrefs: PaneLayoutPrefs = loadPaneLayout();
  readonly #canvas: CanvasController;
  readonly #layersPanel: LayersPanel;
  readonly #inspectorPanel: InspectorPanel;
  readonly #tokensPanel: TokensPanel;
  readonly #tokensFullPanel: TokensPanel;
  readonly #homeView: HomeView;
  readonly #header: HeaderBarHandle;
  readonly #rail: ReturnType<typeof createActivityRail>;
  readonly #statusBar = createStatusBar();
  readonly #workbenchEl = document.createElement('div');
  readonly #tokensFullView = document.createElement('section');
  readonly #shortcutsView = createShortcutsView();
  readonly #leftDock = document.createElement('aside');
  readonly #rightDock = document.createElement('aside');
  readonly #leftResizer = document.createElement('div');
  readonly #rightResizer = document.createElement('div');

  #route: WorkspaceRoute = 'home';
  #rightTab: 'inspector' | 'tokens' = 'inspector';
  #activeFileHandle?: MeInterFileHandle;
  #taskbar: TaskbarHandle | null = null;
  #desktopViewport: HTMLElement | null = null;
  #desktopStage: HTMLElement | null = null;
  #shortcutLayer: HTMLElement | null = null;
  #stageResizeObserver: ResizeObserver | null = null;
  #cleanups: Array<() => void> = [];
  #hiddenImageInput = document.createElement('input');
  #pendingImageCallback?: (file: File) => void;

  constructor(container: HTMLElement) {
    this.#container = container;
    this.#appEl.className = 'mi-app';

    this.#hiddenImageInput.type = 'file';
    this.#hiddenImageInput.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
    this.#hiddenImageInput.hidden = true;
    this.#hiddenImageInput.addEventListener('change', () => {
      const file = this.#hiddenImageInput.files?.[0];
      this.#hiddenImageInput.value = '';
      const cb = this.#pendingImageCallback;
      this.#pendingImageCallback = undefined;
      if (file && cb) cb(file);
    });
    document.body.append(this.#hiddenImageInput);

    this.#canvas = new CanvasController({
      isActive: () => this.#route === 'canvas',
      onToast: (msg, type) => showToast(msg, type),
      onRequestImagePick: (cb) => this.pickImageFile(cb),
    });

    this.#layersPanel = new LayersPanel(this.#canvas);
    this.#inspectorPanel = new InspectorPanel(this.#canvas, {
      onReplaceImage: (nodeId) => this.replaceNodeImage(nodeId),
    });
    this.#tokensPanel = new TokensPanel(this.#canvas, (msg, type) => showToast(msg, type));
    this.#tokensFullPanel = new TokensPanel(this.#canvas, (msg, type) => showToast(msg, type));

    const fileMenu: MenuEntry[] = [
      { id: 'home', label: 'Home & Templates', action: () => this.navigate('home') },
      { id: 'new-blank', label: 'New Blank Canvas', action: () => this.openTemplate('blank') },
      { id: 'open-doc', label: 'Open (.meinter)…', shortcut: 'Ctrl+O', action: () => void this.handleOpen() },
      { id: 'save-doc', label: 'Save', shortcut: 'Ctrl+S', action: () => void this.handleSave(false) },
      { id: 'save-as-doc', label: 'Save As…', shortcut: 'Ctrl+Shift+S', action: () => void this.handleSave(true) },
      { id: 'div-1', label: '', divider: true },
      { id: 'import-img', label: 'Insert Image…', shortcut: 'I', action: () => this.pickImageFile((f) => void this.#canvas.insertImageFile(f)) },
      { id: 'export-design', label: 'Export (SVG / PNG / HTML / Tailwind)…', shortcut: 'Ctrl+Shift+E', action: () => openExportModal(this.#canvas, showToast) },
      { id: 'export-css', label: 'Copy Design Tokens (CSS)', action: () => void this.handleExportCss() },
    ];

    const editMenu: MenuEntry[] = [
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', action: () => this.#canvas.dispatch({ type: 'Undo' }) },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => this.#canvas.dispatch({ type: 'Redo' }) },
      { id: 'div-2', label: '', divider: true },
      { id: 'cmd-palette', label: 'Command Palette…', shortcut: 'Ctrl+K', action: () => openCommandPalette(() => this.buildPaletteCommands()) },
      { id: 'fit', label: 'Zoom to Fit', shortcut: 'Shift+1', action: () => this.#canvas.zoomToFit() },
      { id: 'fit-sel', label: 'Zoom to Selection', shortcut: 'Shift+2', action: () => this.#canvas.zoomToSelection() },
      { id: 'div-3', label: '', divider: true },
      { id: 'make-comp', label: 'Create Component Master', action: () => this.#canvas.createComponent() },
      { id: 'detach-inst', label: 'Detach Instance', action: () => this.#canvas.detachInstance() },
      {
        id: 'delete-selected',
        label: 'Delete Selected',
        shortcut: 'Del',
        action: () => {
          const sel = this.#canvas.getSnapshot()?.selection ?? [];
          if (sel.length > 0) this.#canvas.dispatch({ type: 'DeleteNodes', node_ids: sel });
        },
      },
    ];

    this.#header = createHeaderBar({
      fileMenu,
      editMenu,
      onToolSelect: (tool) => {
        if (this.#route !== 'canvas') this.navigate('canvas');
        this.#canvas.chooseTool(tool);
      },
      onToggleAutoLayout: () => this.#canvas.toggleAutoLayout(),
      onUndo: () => this.#canvas.dispatch({ type: 'Undo' }),
      onRedo: () => this.#canvas.dispatch({ type: 'Redo' }),
      onOpenPalette: () => openCommandPalette(() => this.buildPaletteCommands()),
      onToggleTheme: () => {
        this.#canvas.toggleTheme();
        this.#header.setThemeLabel(this.#canvas.getTheme());
      },
      onExport: () => openExportModal(this.#canvas, showToast),
      onMinimize: () => this.#windowChrome.minimize(),
      onToggleMaximize: () => { void this.#windowChrome.toggleMaximize(); },
      onClose: () => this.#windowChrome.close(),
    });

    this.#rail = createActivityRail({
      onNavigate: (route) => this.navigate(route),
      onToggleLayers: () => {
        if (this.#route !== 'canvas') {
          this.navigate('canvas');
          this.#layoutPrefs.leftCollapsed = false;
        } else {
          this.#layoutPrefs.leftCollapsed = !this.#layoutPrefs.leftCollapsed;
        }
        this.syncDockCollapse();
        savePaneLayout(this.#layoutPrefs);
        this.#canvas.relayout();
      },
    });

    this.#homeView = new HomeView({
      onNewTemplate: (tpl) => this.openTemplate(tpl),
      onOpenFile: () => void this.handleOpen(),
      onResumeActive: () => this.navigate('canvas'),
      onOpenRecent: (entry) => this.openRecent(entry),
      onDropFiles: (files) => void this.handleDroppedFiles(files),
      hasActiveDocument: () => this.#canvas.isReady(),
      getActiveFileLabel: () => this.#canvas.getSnapshot()?.fileName ?? 'Active Canvas',
    });

    this.buildWorkbench();
    this.buildTokensFullView();

    const main = document.createElement('main');
    main.className = 'mi-main';
    main.append(this.#homeView.element, this.#workbenchEl, this.#tokensFullView, this.#shortcutsView);

    const body = document.createElement('div');
    body.className = 'mi-body';
    body.append(this.#rail.element, main);

    this.#appEl.append(this.#header.element, body, this.#statusBar.element);
    for (const handle of createResizeHandles()) {
      this.#appEl.append(handle);
    }

    applyPaneLayoutVars(this.#appEl, this.#layoutPrefs);
    this.syncDockCollapse();
    this.mountWithDesktopStage();
    this.bindGlobalShortcuts();
    this.bindSubscriptions();
    this.navigate('home');

    const hostBridge: MeInterHostBridge = {
      updateStatus: () => this.syncStatusBar(),
      setDocumentTitle: (title) => {
        document.title = `meInter — ${title}`;
        const snap = this.#canvas.getSnapshot();
        this.#header.setTitle(title, Boolean(snap?.dirty));
      },
      setToolDisabled: (id, disabled) => this.#header.setToolDisabled(id, disabled),
      setToolActive: (id, active) => this.#header.setToolActive(id, active),
    };

    void this.#canvas.connect(hostBridge, 'design-system').then(() => {
      this.#homeView.render();
      this.syncStatusBar();
    });
  }

  private buildWorkbench(): void {
    this.#workbenchEl.className = 'mi-workbench';

    // Left Dock (Pages + Layers + Components)
    this.#leftDock.className = 'mi-left-dock';
    const leftHead = document.createElement('div');
    leftHead.className = 'mi-dock-header';
    leftHead.innerHTML = `<span>Pages &amp; Layers</span>`;
    const leftCollapseBtn = document.createElement('button');
    leftCollapseBtn.type = 'button';
    leftCollapseBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
    leftCollapseBtn.textContent = '◂';
    leftCollapseBtn.title = 'Collapse panel (Ctrl+\\)';
    leftCollapseBtn.addEventListener('click', () => {
      this.#layoutPrefs.leftCollapsed = true;
      this.syncDockCollapse();
      savePaneLayout(this.#layoutPrefs);
      this.#canvas.relayout();
    });
    leftHead.append(leftCollapseBtn);
    const leftScroll = document.createElement('div');
    leftScroll.className = 'mi-dock-scroll';
    leftScroll.append(this.#layersPanel.element);
    this.#leftDock.append(leftHead, leftScroll);

    this.#leftResizer.className = 'mi-resizer-v';
    this.#leftResizer.setAttribute('aria-label', 'Resize Layers panel');

    // Center Canvas Stage with Drag-and-Drop
    const stage = document.createElement('div');
    stage.className = 'mi-canvas-stage';
    stage.append(this.#canvas.element);
    stage.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      stage.classList.add('is-drag-over');
    });
    stage.addEventListener('dragleave', (ev) => {
      if (ev.target === stage) stage.classList.remove('is-drag-over');
    });
    stage.addEventListener('drop', (ev) => {
      ev.preventDefault();
      stage.classList.remove('is-drag-over');
      const files = Array.from(ev.dataTransfer?.files ?? []);
      if (files.length) void this.handleDroppedFiles(files);
    });

    this.#rightResizer.className = 'mi-resizer-v';
    this.#rightResizer.setAttribute('aria-label', 'Resize Inspector panel');

    // Right Dock (Inspector / Tokens segmented tabs)
    this.#rightDock.className = 'mi-right-dock';
    const rightHead = document.createElement('div');
    rightHead.className = 'mi-dock-header';
    const tabs = document.createElement('div');
    tabs.className = 'mi-dock-tabs';
    const inspTab = document.createElement('button');
    inspTab.type = 'button';
    inspTab.className = 'mi-dock-tab is-active';
    inspTab.textContent = 'Inspector';
    const tokTab = document.createElement('button');
    tokTab.type = 'button';
    tokTab.className = 'mi-dock-tab';
    tokTab.textContent = 'Tokens';

    const syncRightTabs = () => {
      inspTab.classList.toggle('is-active', this.#rightTab === 'inspector');
      tokTab.classList.toggle('is-active', this.#rightTab === 'tokens');
      this.#inspectorPanel.element.hidden = this.#rightTab !== 'inspector';
      this.#tokensPanel.element.hidden = this.#rightTab !== 'tokens';
    };

    inspTab.addEventListener('click', () => {
      this.#rightTab = 'inspector';
      syncRightTabs();
    });
    tokTab.addEventListener('click', () => {
      this.#rightTab = 'tokens';
      syncRightTabs();
    });
    tabs.append(inspTab, tokTab);
    rightHead.append(tabs);

    const rightScroll = document.createElement('div');
    rightScroll.className = 'mi-dock-scroll';
    const rightHost = document.createElement('div');
    rightHost.className = 'meinter-right-host';
    rightHost.append(this.#inspectorPanel.element, this.#tokensPanel.element);
    rightScroll.append(rightHost);
    this.#rightDock.append(rightHead, rightScroll);
    syncRightTabs();

    this.#workbenchEl.append(
      this.#leftDock,
      this.#leftResizer,
      stage,
      this.#rightResizer,
      this.#rightDock,
    );

    this.#cleanups.push(
      attachDockResizer({
        handle: this.#leftResizer,
        shell: this.#appEl,
        side: 'left',
        prefs: this.#layoutPrefs,
        onResize: () => this.#canvas.relayout(),
      }),
      attachDockResizer({
        handle: this.#rightResizer,
        shell: this.#appEl,
        side: 'right',
        prefs: this.#layoutPrefs,
        onResize: () => this.#canvas.relayout(),
      }),
    );
  }

  private buildTokensFullView(): void {
    this.#tokensFullView.className = 'mi-full-view';
    this.#tokensFullView.setAttribute('aria-label', 'Design Tokens Manager');
    const inner = document.createElement('div');
    inner.className = 'mi-full-view-inner';
    const head = document.createElement('header');
    head.style.display = 'flex';
    head.style.alignItems = 'flex-end';
    head.style.justifyContent = 'space-between';
    head.innerHTML = `
      <div>
        <span class="mi-home-eyebrow">Design System</span>
        <h1 class="mi-home-title" style="font-size: 24px; margin-top: 4px;">Live Design Tokens</h1>
        <p class="mi-home-subtitle">Changes update every bound node across all pages instantly and export cleanly as CSS custom properties.</p>
      </div>
    `;
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'mi-btn mi-btn-chalk';
    backBtn.textContent = 'Back to Canvas';
    backBtn.addEventListener('click', () => this.navigate('canvas'));
    head.append(backBtn);

    const card = document.createElement('div');
    card.className = 'mi-card';
    card.append(this.#tokensFullPanel.element);

    inner.append(head, card);
    this.#tokensFullView.append(inner);
  }

  private mountWithDesktopStage(): void {
    this.#container.innerHTML = '';
    if (isTauriEnv()) {
      this.#container.append(this.#appEl);
      this.#windowChrome.bind({
        shell: this.#appEl,
        header: this.#header.element,
        onStateChange: () => {
          this.#header.setMaximized(this.#windowChrome.isMaximized());
          this.#canvas.relayout();
        },
        onAfterResize: () => this.#canvas.relayout(),
      });
      void this.#windowChrome.syncNativeState(() => {
        this.#header.setMaximized(this.#windowChrome.isMaximized());
      });
      this.#header.setMaximized(this.#windowChrome.isMaximized());
      return;
    }

    const desktopShell = document.createElement('div');
    desktopShell.className = 'mi-desktop-shell';
    const viewport = document.createElement('div');
    viewport.className = 'mi-desktop-viewport';
    const stage = document.createElement('div');
    stage.className = 'mi-desktop-stage';
    const workarea = document.createElement('div');
    workarea.className = 'mi-desktop-workarea';

    const shortcutLayer = createDesktopShortcutLayer(() => {
      this.#windowChrome.relaunch();
      this.#canvas.relayout();
    });
    const taskbar = createDesktopTaskbar(() => {
      this.#windowChrome.toggleFromTaskbar();
      this.#canvas.relayout();
    });

    workarea.append(shortcutLayer, this.#appEl);
    stage.append(workarea, taskbar.element);
    viewport.append(stage);
    desktopShell.append(viewport);
    this.#container.append(desktopShell);

    this.#desktopViewport = viewport;
    this.#desktopStage = stage;
    this.#shortcutLayer = shortcutLayer;
    this.#taskbar = taskbar;

    const syncWindowUi = () => {
      this.#windowChrome.applyToShell(this.#appEl, this.#shortcutLayer);
      this.#header.setMaximized(this.#windowChrome.isMaximized());
      this.#taskbar?.updateState({
        minimized: this.#windowChrome.state.minimized,
        closed: this.#windowChrome.state.closed,
      });
    };

    this.#windowChrome.bind({
      shell: this.#appEl,
      header: this.#header.element,
      shortcutLayer,
      onStateChange: () => {
        syncWindowUi();
        this.#canvas.relayout();
      },
      onAfterResize: () => this.#canvas.relayout(),
    });
    syncWindowUi();

    const rescale = () => {
      if (this.#desktopViewport && this.#desktopStage) {
        applyDesktopStageScale(this.#desktopViewport, this.#desktopStage);
        this.#canvas.relayout();
      }
    };
    rescale();
    this.#stageResizeObserver = new ResizeObserver(rescale);
    this.#stageResizeObserver.observe(viewport);
  }

  private bindGlobalShortcuts(): void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        openCommandPalette(() => this.buildPaletteCommands());
      } else if (key === 's') {
        event.preventDefault();
        void this.handleSave(event.shiftKey);
      } else if (key === 'o') {
        event.preventDefault();
        void this.handleOpen();
      } else if (key === 'e' && event.shiftKey) {
        event.preventDefault();
        openExportModal(this.#canvas, showToast);
      } else if (event.key === '\\') {
        event.preventDefault();
        this.#layoutPrefs.leftCollapsed = !this.#layoutPrefs.leftCollapsed;
        this.syncDockCollapse();
        savePaneLayout(this.#layoutPrefs);
        this.#canvas.relayout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.#cleanups.push(() => window.removeEventListener('keydown', onKeyDown));
  }

  private bindSubscriptions(): void {
    this.#cleanups.push(
      this.#canvas.subscribe(() => {
        this.syncStatusBar();
      }),
    );
  }

  private syncDockCollapse(): void {
    this.#leftDock.classList.toggle('is-collapsed', this.#layoutPrefs.leftCollapsed);
    this.#leftResizer.classList.toggle('is-hidden', this.#layoutPrefs.leftCollapsed);
    this.#rightDock.classList.toggle('is-collapsed', this.#layoutPrefs.rightCollapsed);
    this.#rightResizer.classList.toggle('is-hidden', this.#layoutPrefs.rightCollapsed);
    this.#rail.setLayersOpen(!this.#layoutPrefs.leftCollapsed);
  }

  private syncStatusBar(): void {
    const snap = this.#canvas.getSnapshot();
    if (!snap) return;
    this.#statusBar.setState({
      backend: snap.backend,
      zoomPct: snap.zoomPct,
      selectionCount: snap.selection.length,
      pageName: snap.activePage.name,
    });
  }

  private navigate(route: WorkspaceRoute): void {
    this.#route = route;
    this.#homeView.element.hidden = route !== 'home';
    this.#workbenchEl.hidden = route !== 'canvas';
    this.#tokensFullView.hidden = route !== 'tokens';
    this.#shortcutsView.hidden = route !== 'shortcuts';
    this.#rail.setActive(route);
    this.#header.setToolsVisible(route === 'canvas');

    if (route === 'home') {
      this.#homeView.render();
    } else if (route === 'canvas') {
      requestAnimationFrame(() => this.#canvas.relayout());
    }
  }

  private openTemplate(templateId: StarterTemplateId): void {
    if (!this.#canvas.isReady()) {
      showToast('Engine is still initializing, try again in a moment', 'info');
      return;
    }
    this.navigate('canvas');
    this.#canvas.loadStarterTemplate(templateId);
    this.#activeFileHandle = undefined;
    requestAnimationFrame(() => {
      this.#canvas.relayout();
      this.#canvas.zoomToFit();
    });
    showToast(`Loaded "${templateId}" starter`, 'success');
  }

  private openRecent(entry: RecentDocumentEntry): void {
    if (entry.snapshotJson) {
      try {
        this.#canvas.loadDocumentJson(entry.snapshotJson, entry.name);
        this.#activeFileHandle = undefined;
        this.navigate('canvas');
        showToast(`Reopened ${entry.name}`, 'success');
        return;
      } catch (err) {
        showToast(`Could not reopen snapshot: ${err instanceof Error ? err.message : String(err)}`, 'error');
      }
    }
    void this.handleOpen();
  }

  private async handleOpen(): Promise<void> {
    try {
      const opened = await openMeInterFile();
      if (!opened) return;
      this.#canvas.loadDocumentJson(opened.content, opened.name);
      this.#activeFileHandle = opened.handle;
      const snap = this.#canvas.getSnapshot();
      recordRecentDocument({
        name: opened.name,
        nodeCount: snap ? Math.max(0, Object.keys(snap.doc.nodes).length - snap.pages.length) : 0,
        snapshotJson: opened.content,
      });
      this.navigate('canvas');
      showToast(`Opened ${opened.name}`, 'success');
    } catch (error) {
      showToast(`Failed to open file: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async handleSave(forceSaveAs = false): Promise<void> {
    try {
      const snap = this.#canvas.getSnapshot();
      const json = this.#canvas.exportDocumentJson();
      const suggested = snap?.fileName ?? 'untitled.meinter';
      const saved = await saveMeInterFile(json, this.#activeFileHandle, suggested, forceSaveAs);
      if (!saved) return;
      this.#activeFileHandle = saved.handle ?? this.#activeFileHandle;
      this.#canvas.markSaved(saved.name);
      recordRecentDocument({
        name: saved.name,
        nodeCount: snap ? Math.max(0, Object.keys(snap.doc.nodes).length - snap.pages.length) : 0,
        snapshotJson: json,
      });
      showToast(`Saved ${saved.name}`, 'success');
    } catch (error) {
      showToast(`Failed to save file: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async handleDroppedFiles(files: File[]): Promise<void> {
    const docFile = files.find((f) => /\.(meinter|json)$/i.test(f.name));
    if (docFile) {
      try {
        const opened = await readDroppedMeInterFile(docFile);
        this.#canvas.loadDocumentJson(opened.content, opened.name);
        this.#activeFileHandle = undefined;
        const snap = this.#canvas.getSnapshot();
        recordRecentDocument({
          name: opened.name,
          nodeCount: snap ? Math.max(0, Object.keys(snap.doc.nodes).length - snap.pages.length) : 0,
          snapshotJson: opened.content,
        });
        this.navigate('canvas');
        showToast(`Opened ${opened.name}`, 'success');
      } catch (error) {
        showToast(`Invalid .meinter file: ${error instanceof Error ? error.message : String(error)}`, 'error');
      }
      return;
    }

    const imageFile = files.find((f) => f.type.startsWith('image/'));
    if (imageFile) {
      if (this.#route !== 'canvas') this.navigate('canvas');
      await this.#canvas.insertImageFile(imageFile);
      return;
    }

    showToast('Drop a .meinter, .json, or image file (PNG/JPG/WebP)', 'info');
  }

  private async handleExportCss(): Promise<void> {
    const snap = this.#canvas.getSnapshot();
    if (!snap) return;
    const css = formatTokensAsCss(snap.doc.tokens);
    try {
      await navigator.clipboard.writeText(css);
      showToast('Copied Design Tokens (CSS) to clipboard', 'success');
    } catch {
      showToast('Design Tokens CSS ready (clipboard unavailable)', 'info');
    }
  }

  private pickImageFile(onPicked: (file: File) => void): void {
    this.#pendingImageCallback = onPicked;
    this.#hiddenImageInput.click();
  }

  private replaceNodeImage(nodeId: NodeId): void {
    this.pickImageFile((file) => {
      void (async () => {
        try {
          const dataUrl = await readImageFileAsDataUrl(file);
          const assetId = `img-${Date.now().toString(36)}`;
          this.#canvas.dispatch({ type: 'SetAsset', asset_id: assetId, data_url: dataUrl });
          const node = this.#canvas.getSnapshot()?.doc.nodes[nodeId];
          this.#canvas.dispatch({
            type: 'UpdateProps',
            node_id: nodeId,
            patch: {
              image: {
                assetId,
                fit: node?.image?.fit ?? 'cover',
                alt: node?.image?.alt || file.name,
              },
            },
          });
          showToast(`Updated image "${file.name}"`, 'success');
        } catch (err) {
          showToast(`Image load failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
        }
      })();
    });
  }

  private buildPaletteCommands(): PaletteCommand[] {
    const goCanvas = (fn: () => void) => () => {
      if (this.#route !== 'canvas') this.navigate('canvas');
      fn();
    };
    const cmds: PaletteCommand[] = [
      // Tools
      { id: 'tool-select', label: 'Tool: Select', group: 'Tools', shortcut: 'V', run: goCanvas(() => this.#canvas.chooseTool('select')) },
      { id: 'tool-frame', label: 'Tool: Frame', group: 'Tools', shortcut: 'F', run: goCanvas(() => this.#canvas.chooseTool('frame')) },
      { id: 'tool-rect', label: 'Tool: Rectangle', group: 'Tools', shortcut: 'R', run: goCanvas(() => this.#canvas.chooseTool('rect')) },
      { id: 'tool-ellipse', label: 'Tool: Ellipse', group: 'Tools', shortcut: 'O', run: goCanvas(() => this.#canvas.chooseTool('ellipse')) },
      { id: 'tool-text', label: 'Tool: Text', group: 'Tools', shortcut: 'T', run: goCanvas(() => this.#canvas.chooseTool('text')) },
      { id: 'tool-image', label: 'Tool: Insert Image', group: 'Tools', shortcut: 'I', run: goCanvas(() => this.#canvas.chooseTool('image')) },
      { id: 'toggle-autolayout', label: 'Toggle Auto-Layout on Selected Frame', group: 'Tools', shortcut: 'A', run: goCanvas(() => this.#canvas.toggleAutoLayout()) },
      // Artboard Presets
      { id: 'art-mobile', label: 'Insert Artboard: Mobile (390×844)', group: 'Artboards', keywords: 'ios phone', run: goCanvas(() => this.#canvas.insertArtboardPreset('mobile')) },
      { id: 'art-tablet', label: 'Insert Artboard: Tablet (768×1024)', group: 'Artboards', keywords: 'ipad', run: goCanvas(() => this.#canvas.insertArtboardPreset('tablet')) },
      { id: 'art-desktop', label: 'Insert Artboard: Desktop (1440×900)', group: 'Artboards', keywords: 'web screen', run: goCanvas(() => this.#canvas.insertArtboardPreset('desktop')) },
      { id: 'art-card', label: 'Insert Artboard: Card (400×320)', group: 'Artboards', keywords: 'component', run: goCanvas(() => this.#canvas.insertArtboardPreset('card')) },
      // Camera & View
      { id: 'zoom-fit', label: 'Zoom to Fit Page', group: 'View', shortcut: 'Shift+1', run: goCanvas(() => this.#canvas.zoomToFit()) },
      { id: 'zoom-sel', label: 'Zoom to Selection', group: 'View', shortcut: 'Shift+2', run: goCanvas(() => this.#canvas.zoomToSelection()) },
      { id: 'zoom-100', label: 'Reset Zoom to 100%', group: 'View', shortcut: 'Shift+0', run: goCanvas(() => this.#canvas.resetZoom()) },
      { id: 'theme-toggle', label: 'Toggle Canvas Theme (Dark / Light)', group: 'View', run: () => { this.#canvas.toggleTheme(); this.#header.setThemeLabel(this.#canvas.getTheme()); } },
      { id: 'nav-home', label: 'Go to Home & Templates', group: 'View', run: () => this.navigate('home') },
      { id: 'nav-canvas', label: 'Go to Canvas Workbench', group: 'View', run: () => this.navigate('canvas') },
      { id: 'nav-tokens', label: 'Go to Design Tokens Manager', group: 'View', run: () => this.navigate('tokens') },
      { id: 'nav-shortcuts', label: 'Go to Keyboard Shortcuts', group: 'View', run: () => this.navigate('shortcuts') },
      // Pages & Components
      { id: 'page-new', label: 'Add New Page', group: 'Pages', run: goCanvas(() => this.#canvas.createPage()) },
      { id: 'comp-create', label: 'Create Component Master from Selection', group: 'Components', run: goCanvas(() => this.#canvas.createComponent()) },
      { id: 'comp-detach', label: 'Detach Component Instance', group: 'Components', run: goCanvas(() => this.#canvas.detachInstance()) },
      // File & Export
      { id: 'tpl-mobile', label: 'New from Template: Mobile App', group: 'File', run: () => this.openTemplate('mobile') },
      { id: 'tpl-desktop', label: 'New from Template: Desktop Web', group: 'File', run: () => this.openTemplate('desktop') },
      { id: 'tpl-card', label: 'New from Template: Component Card', group: 'File', run: () => this.openTemplate('card') },
      { id: 'tpl-ds', label: 'New from Template: Design System Sheet', group: 'File', run: () => this.openTemplate('design-system') },
      { id: 'file-open', label: 'Open .meinter File…', group: 'File', shortcut: 'Ctrl+O', run: () => void this.handleOpen() },
      { id: 'file-save', label: 'Save Document', group: 'File', shortcut: 'Ctrl+S', run: () => void this.handleSave(false) },
      { id: 'file-export', label: 'Export (SVG / PNG / HTML / Tailwind)…', group: 'Export', shortcut: 'Ctrl+Shift+E', run: () => openExportModal(this.#canvas, showToast) },
    ];

    for (const comp of this.#canvas.getComponents()) {
      cmds.push({
        id: `inst-${comp.id}`,
        label: `Insert Instance: ${comp.name}`,
        group: 'Components',
        run: goCanvas(() => this.#canvas.instantiateComponent(comp.id)),
      });
    }
    return cmds;
  }

  dispose(): void {
    for (const cleanup of this.#cleanups) cleanup();
    this.#stageResizeObserver?.disconnect();
    this.#taskbar?.dispose();
    this.#windowChrome.dispose();
    this.#canvas.dispose();
    this.#hiddenImageInput.remove();
  }
}
