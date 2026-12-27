/**
 * Modular 4-Zone Frameless Darkroom Orchestrator (`MeInterApp` v2 — Code-First Edition).
 * Zero legacy WASM/canvas imports — uses pure-TS `src/code-engine/` + isolated iframe `CanvasStage`
 * + `VfsWorkspaceClient` (static web safe) / `DaemonWorkspaceClient` (local repo Code-First).
 */

import { buildAiContext, formatAiContextMarkdown } from '../code-engine/ai-context.js';
import {
  insertHtmlBlock,
  insertJsxBlock,
  patchHtmlClasses,
  patchHtmlText,
  patchJsxClasses,
  patchJsxText,
} from '../code-engine/ast-patcher.js';
import { CommandHistory } from '../code-engine/history.js';
import { getStarterTemplate, type BlockPaletteItem } from '../code-engine/templates.js';
import {
  detectFileKind,
  parseSourceId,
  type BuilderTemplateId,
  type EditorToolMode,
  type SelectedNodeInfo,
  type ViewportPresetId,
} from '../code-engine/types.js';
import { VirtualWorkspace } from '../code-engine/vfs.js';
import { CanvasStage } from '../editor/canvas-stage.js';
import { openConnectModal } from '../editor/connect-modal.js';
import { CodeInspectorPanel } from '../editor/inspector-panel.js';
import { TreePanel } from '../editor/tree-panel.js';
import {
  DaemonWorkspaceClient,
  VfsWorkspaceClient,
  type WorkspaceClient,
} from '../engine/workspace-client.js';
import { createActivityRail, type WorkspaceRoute } from './activity-rail.js';
import { openCommandPalette, type PaletteCommand } from './command-palette.js';
import {
  applyDesktopStageScale,
  createDesktopTaskbar,
  isTauriEnv,
  type TaskbarHandle,
} from './desktop-stage.js';
import { createHeaderBar, type HeaderBarHandle, type MenuEntry } from './header-bar.js';
import { HomeView, recordRecentWorkspace } from './home-view.js';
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
  readonly #history = new CommandHistory(100);
  readonly #vfs = new VirtualWorkspace();
  readonly #stage: CanvasStage;
  readonly #treePanel: TreePanel;
  readonly #inspector: CodeInspectorPanel;
  readonly #homeView: HomeView;
  readonly #header: HeaderBarHandle;
  readonly #rail: ReturnType<typeof createActivityRail>;
  readonly #statusBar = createStatusBar();
  readonly #workbenchEl = document.createElement('div');
  readonly #diffFullView = document.createElement('section');
  readonly #shortcutsView = createShortcutsView();
  readonly #leftDock = document.createElement('aside');
  readonly #rightDock = document.createElement('aside');
  readonly #leftResizer = document.createElement('div');
  readonly #rightResizer = document.createElement('div');

  #client: WorkspaceClient | null = null;
  #route: WorkspaceRoute = 'home';
  #activeFile = 'index.html';
  #selectedNode: SelectedNodeInfo | null = null;
  #latestDiff = '';
  #dirty = false;
  #taskbar: TaskbarHandle | null = null;
  #desktopViewport: HTMLElement | null = null;
  #desktopStage: HTMLElement | null = null;
  #shortcutLayer: HTMLElement | null = null;
  #stageResizeObserver: ResizeObserver | null = null;
  #cleanups: Array<() => void> = [];

  constructor(container: HTMLElement) {
    this.#container = container;
    this.#appEl.className = 'mi-app';

    this.#stage = new CanvasStage({
      onTree: (tree) => this.#treePanel.setTree(tree),
      onSelect: (node) => {
        this.#selectedNode = node;
        this.#treePanel.setSelectedId(node?.id ?? null);
        this.#inspector.setNode(node);
        this.#updateStatus();
      },
      onInsertTarget: (node) => {
        void this.#insertBlockInto(node.id, this.#treePanel.activeBlock);
      },
      onInlineCommit: (id, text) => {
        void this.#applyTextEdit(id, text);
      },
    });

    this.#treePanel = new TreePanel({
      onSelectNode: (id) => this.#stage.selectById(id),
      onInsertBlock: (block) => {
        if (this.#selectedNode) {
          void this.#insertBlockInto(this.#selectedNode.id, block);
        } else {
          this.#stage.setMode('insert');
          this.#header.setActiveTool('insert');
          showToast(`Click a container to insert "${block.label}"`, 'info');
        }
      },
      onOpenFile: (path) => {
        this.#activeFile = path;
        this.#treePanel.setFiles(this.#client?.getSnapshot().files ?? [], path);
        this.#updateStatus();
      },
    });

    this.#inspector = new CodeInspectorPanel({
      onClassPatch: (add, remove, label) => void this.#applyClassPatch(add, remove, label),
      onReplaceClasses: (raw) => void this.#replaceAllClasses(raw),
      onTextChange: (nextText) => {
        if (this.#selectedNode) void this.#applyTextEdit(this.#selectedNode.id, nextText);
      },
      onCopyAiContext: () => void this.#copyAiContext(),
      onPreviewStyle: (styles) => {
        if (this.#selectedNode) this.#stage.previewStyle(this.#selectedNode.id, styles);
      },
      onClearPreview: () => this.#stage.clearPreview(),
    });

    const fileMenu: MenuEntry[] = [
      { id: 'home', label: 'Home & Starters', action: () => this.navigate('home') },
      { id: 'new-html', label: 'New HTML + Tailwind Hero', action: () => this.startVfsTemplate('html-hero') },
      { id: 'new-react', label: 'New React + Tailwind Card', action: () => this.startVfsTemplate('react-card') },
      { id: 'attach-repo', label: 'Attach Existing Repo…', shortcut: 'Ctrl+O', action: () => this.#openConnect('attach') },
      { id: 'div-1', label: '', divider: true },
      { id: 'download-file', label: 'Download Active File', shortcut: 'Ctrl+S', action: () => void this.#downloadActiveFile() },
      { id: 'copy-ai', label: 'Copy AI Context', shortcut: 'Ctrl+Shift+C', action: () => void this.#copyAiContext() },
    ];

    const editMenu: MenuEntry[] = [
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', action: () => void this.#undo() },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => void this.#redo() },
      { id: 'div-2', label: '', divider: true },
      { id: 'palette', label: 'Command Palette…', shortcut: 'Ctrl+K', action: () => this.openPalette() },
    ];

    this.#header = createHeaderBar({
      fileMenu,
      editMenu,
      onToolSelect: (mode) => this.#setToolMode(mode),
      onViewportSelect: (preset) => this.#setViewport(preset),
      onUndo: () => void this.#undo(),
      onRedo: () => void this.#redo(),
      onOpenPalette: () => this.openPalette(),
      onCopyAiContext: () => void this.#copyAiContext(),
      onMinimize: () => this.#handleMinimize(),
      onToggleMaximize: () => void this.#windowChrome.toggleMaximize(),
      onClose: () => void this.#windowChrome.close(),
    });

    this.#rail = createActivityRail({
      onNavigate: (route) => this.navigate(route),
      onToggleLayers: () => this.toggleLayersDock(),
    });

    this.#homeView = new HomeView({
      onNewTemplate: (tpl) => this.startVfsTemplate(tpl),
      onAttachRepo: () => this.#openConnect('attach'),
      onResumeActive: () => this.navigate('editor'),
      hasActiveWorkspace: () => this.#client !== null,
      getActiveLabel: () => this.#client?.getSnapshot().name ?? 'Workspace',
    });

    this.#mountLayout();
    this.#setupWindowing();
    this.#bindGlobalShortcuts();

    // Auto-restore saved VFS session if present, else show Home
    if (this.#vfs.restore()) {
      this.#client = new VfsWorkspaceClient(this.#vfs);
      this.#activeFile = this.#vfs.entryFile;
      this.#refreshPreview();
      this.#homeView.refresh();
    }

    this.#header.setActiveTool('select');
    this.#header.setActiveViewport('desktop');
    this.#header.setUndoRedoState(false, false);
    this.navigate('home');
    this.#updateStatus();
  }

  #mountLayout(): void {
    const body = document.createElement('div');
    body.className = 'mi-body';

    this.#leftDock.className = 'mi-dock is-left';
    this.#leftDock.append(this.#treePanel.element);

    this.#rightDock.className = 'mi-dock is-right';
    this.#rightDock.append(this.#inspector.element);

    this.#leftResizer.className = 'mi-resizer is-vertical';
    this.#rightResizer.className = 'mi-resizer is-vertical';

    this.#workbenchEl.className = 'mi-workbench';
    this.#workbenchEl.append(
      this.#leftDock,
      this.#leftResizer,
      this.#stage.element,
      this.#rightResizer,
      this.#rightDock,
    );

    this.#diffFullView.className = 'mi-full-view';
    this.#diffFullView.setAttribute('aria-label', 'Source Diff & AI Context');

    const mainArea = document.createElement('main');
    mainArea.className = 'mi-main';
    mainArea.append(
      this.#homeView.element,
      this.#workbenchEl,
      this.#diffFullView,
      this.#shortcutsView,
    );

    body.append(this.#rail.element, mainArea);
    this.#appEl.append(this.#header.element, body, this.#statusBar.element);
    this.#appEl.append(...createResizeHandles());

    applyPaneLayoutVars(this.#appEl, this.#layoutPrefs);
    this.#cleanups.push(
      attachDockResizer({
        handle: this.#leftResizer,
        shell: this.#appEl,
        side: 'left',
        prefs: this.#layoutPrefs,
      }),
      attachDockResizer({
        handle: this.#rightResizer,
        shell: this.#appEl,
        side: 'right',
        prefs: this.#layoutPrefs,
      }),
    );
  }

  #setupWindowing(): void {
    const syncChrome = () => {
      this.#windowChrome.applyToShell(this.#appEl, this.#shortcutLayer);
      this.#header.setMaximized(this.#windowChrome.isMaximized());
      this.#taskbar?.updateState({
        minimized: this.#windowChrome.state.minimized,
        closed: this.#windowChrome.state.closed,
      });
    };

    if (isTauriEnv()) {
      this.#container.append(this.#appEl);
      this.#windowChrome.bind({
        shell: this.#appEl,
        header: this.#header.element,
        onStateChange: syncChrome,
      });
      void this.#windowChrome.syncNativeState(syncChrome);
      syncChrome();
      return;
    }

    const viewport = document.createElement('div');
    viewport.className = 'mi-desktop-viewport';
    const stage = document.createElement('div');
    stage.className = 'mi-desktop-stage';

    this.#shortcutLayer = createDesktopShortcutLayer(() => this.#windowChrome.relaunch());
    this.#taskbar = createDesktopTaskbar(() => this.#windowChrome.toggleFromTaskbar());

    stage.append(this.#shortcutLayer, this.#appEl, this.#taskbar.element);
    viewport.append(stage);
    this.#container.append(viewport);
    this.#desktopViewport = viewport;
    this.#desktopStage = stage;

    this.#windowChrome.bind({
      shell: this.#appEl,
      header: this.#header.element,
      shortcutLayer: this.#shortcutLayer,
      onStateChange: syncChrome,
    });
    syncChrome();

    const updateScale = () => applyDesktopStageScale(viewport, stage);
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      this.#stageResizeObserver = new ResizeObserver(updateScale);
      this.#stageResizeObserver.observe(viewport);
    }
    this.#cleanups.push(() => {
      this.#taskbar?.dispose();
      this.#stageResizeObserver?.disconnect();
    });
  }

  #handleMinimize(): void {
    void this.#windowChrome.minimize();
  }

  #openConnect(tab: 'builder' | 'attach'): void {
    openConnectModal(tab, {
      onNewVfsProject: (tpl) => this.startVfsTemplate(tpl),
      onAttachDaemon: async ({ baseUrl, token, rootDir, targetUrl, mode }) => {
        const daemon = await DaemonWorkspaceClient.openRepo(
          { baseUrl, token },
          { mode, rootDir, targetUrl },
        );
        const snap = daemon.getSnapshot();
        this.#client = daemon;
        this.#activeFile = snap.entryFile;
        this.#history.clear();
        this.#latestDiff = '';
        this.#dirty = false;
        recordRecentWorkspace({ id: `repo:${snap.rootDir}`, name: snap.name, mode: snap.mode, entryFile: snap.entryFile });
        this.#treePanel.setFiles(snap.files, this.#activeFile);
        this.#header.setModeBadge(snap.mode);
        this.#header.setTitle(snap.name, false);
        this.navigate('editor');
        this.#refreshPreview();
        showToast(`Attached ${snap.name}`, 'success');
      },
      onScaffoldDaemon: async ({ baseUrl, token, rootDir, templateId }) => {
        const tpl = getStarterTemplate(templateId);
        const daemon = await DaemonWorkspaceClient.scaffold(
          { baseUrl, token },
          { rootDir, templateId, files: tpl.files, entryFile: tpl.entryFile, name: tpl.title },
        );
        const snap = daemon.getSnapshot();
        this.#client = daemon;
        this.#activeFile = snap.entryFile;
        this.#history.clear();
        this.#treePanel.setFiles(snap.files, this.#activeFile);
        this.#header.setModeBadge('builder');
        this.#header.setTitle(snap.name, false);
        this.navigate('editor');
        this.#refreshPreview();
      },
    });
  }

  startVfsTemplate(templateId: BuilderTemplateId): void {
    this.#vfs.loadTemplate(templateId);
    this.#client = new VfsWorkspaceClient(this.#vfs);
    const snap = this.#client.getSnapshot();
    this.#activeFile = snap.entryFile;
    this.#selectedNode = null;
    this.#latestDiff = '';
    this.#dirty = false;
    this.#history.clear();
    this.#header.setUndoRedoState(false, false);
    this.#header.setModeBadge('builder');
    this.#header.setTitle(snap.name, false);
    this.#treePanel.setFiles(snap.files, this.#activeFile);
    this.#inspector.setNode(null);
    this.#inspector.setDiff('');
    recordRecentWorkspace({ id: `vfs:${templateId}`, name: snap.name, mode: 'builder', entryFile: snap.entryFile });
    this.#homeView.refresh();
    this.navigate('editor');
    this.#refreshPreview();
    showToast(`Opened ${snap.name}`, 'success');
  }

  navigate(route: WorkspaceRoute): void {
    this.#route = route;
    this.#rail.setActive(route);
    this.#homeView.element.hidden = route !== 'home';
    this.#workbenchEl.hidden = route !== 'editor';
    this.#diffFullView.hidden = route !== 'diff';
    this.#shortcutsView.hidden = route !== 'shortcuts';
    this.#header.setToolsVisible(route === 'editor');
    if (route === 'home') this.#homeView.refresh();
    if (route === 'diff') this.#renderFullDiffView();
    if (route === 'editor' && this.#client) {
      this.#treePanel.setFiles(this.#client.getSnapshot().files, this.#activeFile);
    }
    this.#updateStatus();
  }

  toggleLayersDock(): void {
    this.#layoutPrefs.leftCollapsed = !this.#layoutPrefs.leftCollapsed;
    this.#leftDock.hidden = this.#layoutPrefs.leftCollapsed;
    this.#leftResizer.hidden = this.#layoutPrefs.leftCollapsed;
    this.#rail.setLayersOpen(!this.#layoutPrefs.leftCollapsed);
    savePaneLayout(this.#layoutPrefs);
  }

  #setToolMode(mode: EditorToolMode): void {
    this.#stage.setMode(mode);
    this.#header.setActiveTool(mode);
  }

  #setViewport(preset: ViewportPresetId): void {
    this.#stage.setViewport(preset);
    this.#header.setActiveViewport(preset);
    this.#updateStatus();
  }

  #refreshPreview(): void {
    if (!this.#client) return;
    const preview = this.#client.getPreviewContent(this.#stage.nonce);
    this.#stage.loadPreview(preview);
  }

  async #applyClassPatch(add: string[], remove: (string | RegExp)[], label: string): Promise<void> {
    if (!this.#client || !this.#selectedNode) return;
    const loc = this.#selectedNode.loc;
    const source = await this.#client.readFile(loc.file);
    const kind = detectFileKind(loc.file);
    const result =
      kind === 'html'
        ? patchHtmlClasses(source, loc.file, loc.line, loc.col, add, remove)
        : kind === 'tsx' || kind === 'jsx'
          ? patchJsxClasses(source, loc.file, loc.line, loc.col, add, remove)
          : null;

    if (!result || !result.changed) {
      if (result?.skippedReason === 'dynamic-expression') {
        showToast('Dynamic expression — use Copy AI Context', 'error');
      }
      return;
    }
    await this.#commitPatch(loc.file, source, result.after, result.diff, label);
  }

  async #replaceAllClasses(rawClasses: string): Promise<void> {
    if (!this.#client || !this.#selectedNode) return;
    const tokens = rawClasses.trim().split(/\s+/).filter(Boolean);
    await this.#applyClassPatch(tokens, [/.*/], 'Edit class list');
  }

  async #applyTextEdit(nodeId: string, nextText: string): Promise<void> {
    if (!this.#client) return;
    const loc = parseSourceId(nodeId);
    if (!loc) return;
    const source = await this.#client.readFile(loc.file);
    const kind = detectFileKind(loc.file);
    const result =
      kind === 'html'
        ? patchHtmlText(source, loc.file, loc.line, loc.col, nextText)
        : kind === 'tsx' || kind === 'jsx'
          ? patchJsxText(source, loc.file, loc.line, loc.col, nextText)
          : null;

    if (!result || !result.changed) return;
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Edit text`);
  }

  async #insertBlockInto(parentId: string, block: BlockPaletteItem): Promise<void> {
    if (!this.#client) return;
    const loc = parseSourceId(parentId);
    if (!loc) return;
    const source = await this.#client.readFile(loc.file);
    const kind = detectFileKind(loc.file);
    const result =
      kind === 'html'
        ? insertHtmlBlock(source, loc.file, loc.line, loc.col, block.html)
        : kind === 'tsx' || kind === 'jsx'
          ? insertJsxBlock(source, loc.file, loc.line, loc.col, block.jsx)
          : null;

    if (!result || !result.changed) {
      showToast(`Cannot insert inside <${loc.file}:${loc.line}>`, 'error');
      return;
    }
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Insert ${block.label}`);
    this.#setToolMode('select');
    showToast(`Inserted ${block.label}`, 'success');
  }

  async #commitPatch(file: string, before: string, after: string, diff: string, label: string): Promise<void> {
    if (!this.#client) return;
    await this.#client.writeFile(file, after, before);
    this.#history.push({ label, file, before, after });
    this.#latestDiff = diff;
    this.#dirty = true;
    this.#inspector.setDiff(diff);
    this.#header.setTitle(this.#client.getSnapshot().name, true);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend === 'vfs' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview();
    }
    this.#updateStatus();
  }

  async #undo(): Promise<void> {
    if (!this.#client) return;
    const entry = this.#history.undo();
    if (!entry) return;
    await this.#client.writeFile(entry.file, entry.before, entry.after);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend === 'vfs' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview();
    }
    showToast(`Undid: ${entry.label}`, 'info');
  }

  async #redo(): Promise<void> {
    if (!this.#client) return;
    const entry = this.#history.redo();
    if (!entry) return;
    await this.#client.writeFile(entry.file, entry.after, entry.before);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend === 'vfs' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview();
    }
    showToast(`Redid: ${entry.label}`, 'info');
  }

  async #copyAiContext(): Promise<void> {
    if (!this.#selectedNode) {
      showToast('Select an element first to copy AI context', 'info');
      return;
    }
    const payload = buildAiContext(this.#selectedNode, this.#latestDiff || undefined);
    const md = formatAiContextMarkdown(payload);
    try {
      await navigator.clipboard.writeText(md);
      showToast('Copied AI Context Markdown', 'success');
    } catch {
      this.#inspector.setTab('code');
      showToast('Clipboard blocked — inspect Code & Diff tab', 'info');
    }
  }

  async #downloadActiveFile(): Promise<void> {
    if (!this.#client) return;
    const content = await this.#client.readFile(this.#activeFile);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.#activeFile.split('/').pop() ?? 'export.txt';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${a.download}`, 'success');
  }

  #renderFullDiffView(): void {
    const pre = this.#latestDiff || 'No source patches recorded yet. Edit an element in the Editor view.';
    this.#diffFullView.innerHTML = `
      <div class="mi-full-view-inner">
        <span class="mi-home-eyebrow">Audit Trail</span>
        <h1 class="mi-home-title" style="font-size:24px;margin-top:4px;">Latest Source Diff</h1>
        <p class="mi-home-subtitle">Every visual edit applies a reversible range-based patch directly to real source code.</p>
        <pre class="mi-diff-pre" style="margin-top:14px;">${pre.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))}</pre>
      </div>
    `;
  }

  openPalette(): void {
    const cmds = (): PaletteCommand[] => [
      { id: 'home', label: 'Go to Home', group: 'View', run: () => this.navigate('home') },
      { id: 'editor', label: 'Go to Editor', group: 'View', run: () => this.navigate('editor') },
      { id: 'diff', label: 'View Latest Diff', group: 'View', run: () => this.navigate('diff') },
      { id: 'new-html', label: 'New HTML + Tailwind Hero', group: 'Builder', run: () => this.startVfsTemplate('html-hero') },
      { id: 'new-react', label: 'New React + Tailwind Card', group: 'Builder', run: () => this.startVfsTemplate('react-card') },
      { id: 'attach', label: 'Attach Existing Repo…', group: 'Workspace', shortcut: 'Ctrl+O', run: () => this.#openConnect('attach') },
      { id: 'vp-mob', label: 'Viewport: Mobile (390px)', group: 'Viewport', run: () => this.#setViewport('mobile') },
      { id: 'vp-tab', label: 'Viewport: Tablet (768px)', group: 'Viewport', run: () => this.#setViewport('tablet') },
      { id: 'vp-desk', label: 'Viewport: Desktop (1280px)', group: 'Viewport', run: () => this.#setViewport('desktop') },
      { id: 'vp-full', label: 'Viewport: Full Width', group: 'Viewport', run: () => this.#setViewport('full') },
      { id: 'mode-sel', label: 'Mode: Select', group: 'Mode', shortcut: 'V', run: () => this.#setToolMode('select') },
      { id: 'mode-ins', label: 'Mode: Insert', group: 'Mode', shortcut: 'I', run: () => this.#setToolMode('insert') },
      { id: 'mode-pre', label: 'Mode: Preview', group: 'Mode', shortcut: 'P', run: () => this.#setToolMode('preview') },
      { id: 'undo', label: 'Undo Last Patch', group: 'Edit', shortcut: 'Ctrl+Z', run: () => void this.#undo() },
      { id: 'redo', label: 'Redo Patch', group: 'Edit', shortcut: 'Ctrl+Shift+Z', run: () => void this.#redo() },
      { id: 'ai', label: 'Copy AI Context', group: 'AI Bridge', shortcut: 'Ctrl+Shift+C', run: () => void this.#copyAiContext() },
      { id: 'dl', label: 'Download Active File', group: 'Export', shortcut: 'Ctrl+S', run: () => void this.#downloadActiveFile() },
    ];
    openCommandPalette(cmds);
  }

  #bindGlobalShortcuts(): void {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.openPalette();
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        this.#openConnect('attach');
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void this.#downloadActiveFile();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void this.#copyAiContext();
        return;
      }
      if (mod && e.key === '\\') {
        e.preventDefault();
        this.toggleLayersDock();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        void this.#undo();
        return;
      }
      if (mod && ((e.shiftKey && e.key.toLowerCase() === 'z') || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        void this.#redo();
        return;
      }
      if (this.#route !== 'editor') return;
      const lower = e.key.toLowerCase();
      if (lower === 'v') this.#setToolMode('select');
      else if (lower === 'i') this.#setToolMode('insert');
      else if (lower === 'p') this.#setToolMode('preview');
      else if (e.altKey && e.key === '1') this.#setViewport('mobile');
      else if (e.altKey && e.key === '2') this.#setViewport('tablet');
      else if (e.altKey && e.key === '3') this.#setViewport('desktop');
      else if (e.altKey && e.key === '4') this.#setViewport('full');
      else if (e.shiftKey && e.key === '0') this.#stage.setZoom(1);
    };
    window.addEventListener('keydown', onKey);
    this.#cleanups.push(() => window.removeEventListener('keydown', onKey));
  }

  #updateStatus(): void {
    const snap = this.#client?.getSnapshot();
    const backendLabel = !snap
      ? 'Ready (No Workspace)'
      : snap.backend === 'daemon'
        ? 'Daemon Connected'
        : 'VFS Builder';
    const selLabel = this.#selectedNode
      ? `<${this.#selectedNode.tag}> · ${this.#selectedNode.loc.line}:${this.#selectedNode.loc.col}`
      : 'No selection';
    const vpWidth =
      this.#stage.viewport === 'mobile'
        ? '390px'
        : this.#stage.viewport === 'tablet'
          ? '768px'
          : this.#stage.viewport === 'desktop'
            ? '1280px'
            : 'Full';
    this.#statusBar.setState({
      backendLabel,
      offline: false,
      fileLabel: this.#activeFile,
      selectionLabel: selLabel,
      viewportLabel: `${vpWidth} · ${Math.round(this.#stage.zoom * 100)}%`,
      statusText: this.#dirty ? 'Modified' : undefined,
    });
  }

  dispose(): void {
    this.#stage.dispose();
    for (const fn of this.#cleanups) fn();
    this.#cleanups = [];
  }
}
