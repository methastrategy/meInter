/**
 * Modular 4-Zone Frameless Darkroom Orchestrator (`MeInterApp` v2 — Code-First Edition).
 * Pure-TS `src/code-engine/` with lazy-loaded Babel AST patcher + isolated iframe `CanvasStage`
 * + `VfsWorkspaceClient` (static web safe) / `DaemonWorkspaceClient` (local repo Code-First).
 */

import { buildAiContext, formatAiContextMarkdown } from '../code-engine/ai-context.js';
import { auditSnapshot } from '../code-engine/craft-auditor.js';
import {
  applyMotionToHtml,
  compileMotion,
  removeMotionFromHtml,
  sanitizeCssIdent,
  type MotionSpec,
} from '../code-engine/motion-compiler.js';
import {
  createUnifiedDiff,
  deleteHtmlNode,
  duplicateHtmlNode,
  insertHtmlBlock,
  patchHtmlClasses,
  patchHtmlText,
  reorderHtmlNode,
  scanHtmlOpenTags,
} from '../code-engine/html-patcher.js';
import { createZipArchive, prepareExportFiles } from '../code-engine/zip-export.js';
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
import { CodeDrawer } from '../editor/code-drawer.js';
import { openConnectModal } from '../editor/connect-modal.js';
import { CodeInspectorPanel } from '../editor/inspector-panel.js';
import { TreePanel } from '../editor/tree-panel.js';
import {
  DaemonWorkspaceClient,
  TauriWorkspaceClient,
  VfsWorkspaceClient,
  type WorkspaceClient,
} from '../engine/workspace-client.js';
import { createActivityRail, type WorkspaceRoute } from './activity-rail.js';
import { openCommandPalette, type PaletteCommand } from './command-palette.js';
import {
  applyDesktopStageScale,
  createDesktopTaskbar,
  isDesktopSimEnabled,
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

let jsxPatcherPromise: Promise<typeof import('../code-engine/ast-patcher.js')> | null = null;

function loadJsxPatcher() {
  if (!jsxPatcherPromise) {
    jsxPatcherPromise = import('../code-engine/ast-patcher.js');
  }
  return jsxPatcherPromise;
}

export class MeInterApp {
  readonly #container: HTMLElement;
  readonly #appEl = document.createElement('div');
  readonly #windowChrome = new WindowChromeController();
  readonly #layoutPrefs: PaneLayoutPrefs = loadPaneLayout();
  readonly #history = new CommandHistory(100);
  readonly #vfs = new VirtualWorkspace();
  readonly #stage: CanvasStage;
  readonly #codeDrawer: CodeDrawer;
  readonly #treePanel: TreePanel;
  readonly #inspector: CodeInspectorPanel;
  readonly #homeView: HomeView;
  readonly #header: HeaderBarHandle;
  readonly #rail: ReturnType<typeof createActivityRail>;
  readonly #statusBar = createStatusBar();
  readonly #workbenchEl = document.createElement('div');
  readonly #centerColumn = document.createElement('div');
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
  #previewSeq = 0;
  #drawerSeq = 0;
  #taskbar: TaskbarHandle | null = null;
  #desktopViewport: HTMLElement | null = null;
  #desktopStage: HTMLElement | null = null;
  #shortcutLayer: HTMLElement | null = null;
  #stageResizeObserver: ResizeObserver | null = null;
  #unsubscribeWatch: (() => void) | null = null;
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
        if (this.#client instanceof DaemonWorkspaceClient) {
          void this.#client.pushSelection(node);
        }
        void this.#syncCodeDrawer();
        this.#updateStatus();
      },
      onInsertTarget: (node) => {
        void this.#insertBlockInto(node.id, this.#treePanel.activeBlock);
      },
      onInlineCommit: (id, text) => {
        void this.#applyTextEdit(id, text);
      },
      onWaapiState: (state) => {
        this.#inspector.setWaapiState(state);
      },
      onAuditData: (snapshot) => {
        const report = auditSnapshot(snapshot);
        this.#stage.setAuditSummary(report);
        this.#inspector.setAuditReport(report);
        if (this.#client instanceof DaemonWorkspaceClient) {
          void this.#client.pushAuditReport(report);
        }
      },
      onOpenAuditTab: () => {
        this.#inspector.setTab('audit');
        this.#stage.requestAudit();
      },
    });

    this.#codeDrawer = new CodeDrawer({
      onCopy: (text, label) => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => showToast(`Copied ${label}`, 'success'))
          .catch(() => showToast('Clipboard unavailable', 'error'));
      },
      onRevert: () => void this.#undo(),
      onToggle: (open) => {
        if (open) void this.#syncCodeDrawer();
      },
    });

    this.#treePanel = new TreePanel({
      onSelectNode: (id) => this.#stage.selectById(id),
      onReorderNode: (dragId, targetId, position) => void this.#reorderNodes(dragId, targetId, position),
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
        const kind = detectFileKind(path);
        const isVfs = this.#client?.backend === 'vfs';
        if (isVfs && (kind === 'html' || kind === 'tsx' || kind === 'jsx')) {
          try {
            this.#vfs.setEntryFile(path);
            this.#selectedNode = null;
            this.#stage.clearSelection();
            this.#treePanel.setSelectedId(null);
            this.#inspector.setNode(null);
            this.#refreshPreview(false);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to open page', 'error');
          }
        }
        this.#treePanel.setFiles(this.#client?.getSnapshot().files ?? [], path, isVfs);
        void this.#syncCodeDrawer();
        this.#updateStatus();
      },
      onCreatePage: (name) => this.#createPage(name),
      onRenameFile: (oldPath, newName) => this.#renameFile(oldPath, newName),
      onDeleteFile: (path) => this.#deleteFile(path),
      onExportZip: () => void this.#exportZip(),
    });

    this.#inspector = new CodeInspectorPanel({
      onClassPatch: (add, remove, label) => void this.#applyClassPatch(add, remove, label),
      onReplaceClasses: (raw) => void this.#replaceAllClasses(raw),
      onTextChange: (nextText) => {
        if (this.#selectedNode) void this.#applyTextEdit(this.#selectedNode.id, nextText);
      },
      onCopyAiContext: () => void this.#copyAiContext(),
      onDuplicate: () => void this.#duplicateSelected(),
      onDelete: () => void this.#deleteSelected(),
      onPreviewStyle: (styles) => {
        if (this.#selectedNode) this.#stage.previewStyle(this.#selectedNode.id, styles);
      },
      onClearPreview: () => this.#stage.clearPreview(),
      onPreviewMotion: (spec) => this.#previewMotion(spec),
      onClearMotionPreview: () => this.#stage.clearMotionPreview(),
      onApplyMotion: (spec) => void this.#applyMotion(spec),
      onRemoveMotion: () => void this.#removeMotion(),
      onCopyMotionCss: (spec) => {
        const css = compileMotion(spec).css;
        void navigator.clipboard
          ?.writeText(css)
          .then(() => showToast('Copied pure CSS motion (0 kB JS)', 'success'))
          .catch(() => showToast('Clipboard unavailable', 'error'));
      },
      onWaapiControl: (action, opts) => this.#stage.controlWaapi(action, opts),
      onRequestAudit: () => this.#stage.requestAudit(),
      onSelectAuditTarget: (id) => {
        this.#stage.selectById(id);
        this.#stage.setMode('select');
        this.#header.setActiveTool('select');
      },
    });

    const fileMenu: MenuEntry[] = [
      { id: 'home', label: 'Home & Starters', action: () => this.navigate('home') },
      { id: 'new-html', label: 'New HTML + Tailwind Hero', action: () => this.startVfsTemplate('html-hero') },
      { id: 'new-react', label: 'New React + Tailwind Card', action: () => this.startVfsTemplate('react-card') },
      { id: 'attach-repo', label: 'Attach Existing Repo…', shortcut: 'Ctrl+O', action: () => this.#openConnect('attach') },
      { id: 'div-1', label: '', divider: true },
      { id: 'download-file', label: 'Download Active File', shortcut: 'Ctrl+S', action: () => void this.#downloadActiveFile() },
      { id: 'export-zip', label: 'Export Project ZIP', action: () => void this.#exportZip() },
      { id: 'copy-ai', label: 'Copy AI Context', shortcut: 'Ctrl+Shift+C', action: () => void this.#copyAiContext() },
    ];

    const editMenu: MenuEntry[] = [
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', action: () => void this.#undo() },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => void this.#redo() },
      { id: 'div-2', label: '', divider: true },
      { id: 'duplicate', label: 'Duplicate Element', shortcut: 'Ctrl+D', action: () => void this.#duplicateSelected() },
      { id: 'delete', label: 'Delete Element', shortcut: 'Del', action: () => void this.#deleteSelected() },
      { id: 'drawer', label: 'Toggle Code & Diff Drawer', shortcut: 'Ctrl+`', action: () => this.#codeDrawer.toggle() },
      { id: 'div-3', label: '', divider: true },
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

    this.#centerColumn.className = 'mi-center-column';
    this.#centerColumn.append(
      this.#stage.element,
      this.#codeDrawer.resizer,
      this.#codeDrawer.element,
    );

    this.#workbenchEl.className = 'mi-workbench';
    this.#workbenchEl.append(
      this.#leftDock,
      this.#leftResizer,
      this.#centerColumn,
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
      this.#header.setWindowControlsVisible(true);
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

    // Full-viewport 1:1 web mode by default; virtual 1920x1080 desktop monitor is opt-in via `?desktop-sim=1`.
    if (!isDesktopSimEnabled()) {
      this.#appEl.classList.add('is-full-viewport');
      this.#header.setWindowControlsVisible(false);
      this.#container.append(this.#appEl);
      return;
    }

    this.#header.setWindowControlsVisible(true);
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
      onOpenNativeFolder: async () => {
        const nativeClient = await TauriWorkspaceClient.pickAndOpen('code-first');
        if (!nativeClient) return;
        const snap = nativeClient.getSnapshot();
        this.#unsubscribeWatch?.();
        this.#unsubscribeWatch = null;
        this.#client = nativeClient;
        this.#activeFile = snap.entryFile;
        this.#history.clear();
        this.#latestDiff = '';
        this.#dirty = false;
        this.#selectedNode = null;
        this.#stage.clearSelection();
        this.#treePanel.setSelectedId(null);
        this.#inspector.setNode(null);
        this.#inspector.setDiff('');
        recordRecentWorkspace({ id: `local:${snap.rootDir}`, name: snap.name, mode: snap.mode, entryFile: snap.entryFile });
        this.#treePanel.setFiles(snap.files, this.#activeFile, false);
        this.#header.setModeBadge(snap.mode);
        this.#header.setTitle(snap.name, false);
        this.navigate('editor');
        this.#refreshPreview(false);
        void this.#syncCodeDrawer();
        showToast(`Opened ${snap.name}`, 'success');
      },
      onAttachDaemon: async ({ baseUrl, token, rootDir, targetUrl, mode }) => {
        const daemon = await DaemonWorkspaceClient.openRepo(
          { baseUrl, token },
          { mode, rootDir, targetUrl },
        );
        const snap = daemon.getSnapshot();
        this.#client = daemon;
        this.#bindDaemonWatcher(daemon);
        this.#activeFile = snap.entryFile;
        this.#history.clear();
        this.#latestDiff = '';
        this.#dirty = false;
        recordRecentWorkspace({ id: `repo:${snap.rootDir}`, name: snap.name, mode: snap.mode, entryFile: snap.entryFile });
        this.#treePanel.setFiles(snap.files, this.#activeFile, false);
        this.#selectedNode = null;
        this.#stage.clearSelection();
        this.#treePanel.setSelectedId(null);
        this.#inspector.setNode(null);
        this.#inspector.setDiff('');
        this.#header.setModeBadge(snap.mode);
        this.#header.setTitle(snap.name, false);
        this.navigate('editor');
        this.#refreshPreview();
        void this.#syncCodeDrawer();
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
        this.#bindDaemonWatcher(daemon);
        this.#activeFile = snap.entryFile;
        this.#history.clear();
        this.#treePanel.setFiles(snap.files, this.#activeFile, false);
        this.#selectedNode = null;
        this.#stage.clearSelection();
        this.#treePanel.setSelectedId(null);
        this.#inspector.setNode(null);
        this.#inspector.setDiff('');
        this.#latestDiff = '';
        this.#dirty = false;
        this.#header.setModeBadge('builder');
        this.#header.setTitle(snap.name, false);
        this.navigate('editor');
        this.#refreshPreview();
        void this.#syncCodeDrawer();
      },
    });
  }

  startVfsTemplate(templateId: BuilderTemplateId): void {
    this.#unsubscribeWatch?.();
    this.#unsubscribeWatch = null;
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
    this.#treePanel.setFiles(snap.files, this.#activeFile, true);
    this.#stage.clearSelection();
    this.#treePanel.setSelectedId(null);
    this.#inspector.setNode(null);
    this.#inspector.setDiff('');
    recordRecentWorkspace({ id: `vfs:${templateId}`, name: snap.name, mode: 'builder', entryFile: snap.entryFile });
    this.#homeView.refresh();
    this.navigate('editor');
    this.#refreshPreview();
    void this.#syncCodeDrawer();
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
      this.#treePanel.setFiles(
        this.#client.getSnapshot().files,
        this.#activeFile,
        this.#client.backend === 'vfs',
      );
      this.#stage.applyViewport();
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

  #refreshPreview(preserveSelection = false): void {
    if (!this.#client) return;
    const seq = ++this.#previewSeq;
    const client = this.#client;
    const nonce = this.#stage.nonce;
    if (client.backend === 'daemon') {
      this.#stage.loadPreview(client.getPreviewContent(nonce), { preserveSelection });
      return;
    }
    const targetFile = this.#activeFile;
    void client.getPreviewContentAsync(nonce, targetFile).then((preview) => {
      if (seq !== this.#previewSeq || this.#client !== client) return;
      this.#stage.loadPreview(preview, { preserveSelection });
    }).catch((err) => {
      showToast(err instanceof Error ? err.message : 'Failed to build preview', 'error');
    });
  }

  async #reorderNodes(dragId: string, targetId: string, position: 'before' | 'after'): Promise<void> {
    if (!this.#client) return;
    const dragLoc = parseSourceId(dragId);
    const targetLoc = parseSourceId(targetId);
    if (!dragLoc || !targetLoc || dragLoc.file !== targetLoc.file) {
      showToast('Can only reorder elements within the same file', 'error');
      return;
    }
    const source = await this.#client.readFile(dragLoc.file);
    const kind = detectFileKind(dragLoc.file);
    const result =
      kind === 'html'
        ? reorderHtmlNode(source, dragLoc.file, dragLoc.line, dragLoc.col, targetLoc.line, targetLoc.col, position)
        : kind === 'tsx' || kind === 'jsx'
          ? (await loadJsxPatcher()).reorderJsxNode(source, dragLoc.file, dragLoc.line, dragLoc.col, targetLoc.line, targetLoc.col, position)
          : null;

    if (!result || !result.changed) {
      if (result?.skippedReason === 'invalid-target') {
        showToast('Cannot drop an element inside itself', 'error');
      } else if (result?.skippedReason === 'root-element') {
        showToast('Cannot reorder root element', 'error');
      }
      return;
    }
    this.#selectedNode = null;
    this.#stage.clearSelection();
    this.#treePanel.setSelectedId(null);
    this.#inspector.setNode(null);
    await this.#commitPatch(dragLoc.file, source, result.after, result.diff, `Reorder element`);
    showToast('Reordered element', 'success');
  }

  #createPage(rawName: string): void {
    if (!this.#client || this.#client.backend !== 'vfs') return;
    try {
      const path = this.#vfs.createPage(rawName);
      this.#vfs.setEntryFile(path);
      this.#activeFile = path;
      this.#selectedNode = null;
      this.#stage.clearSelection();
      this.#treePanel.setSelectedId(null);
      this.#inspector.setNode(null);
      this.#treePanel.setFiles(this.#vfs.listFiles(), path, true);
      this.#refreshPreview(false);
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Created ${path}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create page', 'error');
    }
  }

  #renameFile(oldPath: string, newName: string): void {
    if (!this.#client || this.#client.backend !== 'vfs') return;
    try {
      const next = this.#vfs.renameFile(oldPath, newName);
      if (this.#activeFile === oldPath) this.#activeFile = next;
      this.#treePanel.setFiles(this.#vfs.listFiles(), this.#activeFile, true);
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Renamed to ${next}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to rename file', 'error');
    }
  }

  #deleteFile(path: string): void {
    if (!this.#client || this.#client.backend !== 'vfs') return;
    try {
      this.#vfs.deleteFile(path);
      if (this.#activeFile === path) {
        this.#activeFile = this.#vfs.entryFile;
        this.#selectedNode = null;
        this.#stage.clearSelection();
        this.#treePanel.setSelectedId(null);
        this.#inspector.setNode(null);
        this.#refreshPreview(false);
      }
      this.#treePanel.setFiles(this.#vfs.listFiles(), this.#activeFile, true);
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Deleted ${path}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete file', 'error');
    }
  }

  async #exportZip(): Promise<void> {
    if (!this.#client) {
      showToast('Open a workspace first to export ZIP', 'info');
      return;
    }
    try {
      const fileMap: Record<string, string> =
        this.#client.backend === 'vfs'
          ? this.#vfs.getAllFiles()
          : await this.#collectDaemonFiles();
      const prepared = prepareExportFiles(fileMap, { includeTailwindCdn: true });
      const zipBytes = createZipArchive(prepared);
      const copy = new Uint8Array(zipBytes.byteLength);
      copy.set(zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = this.#client.getSnapshot().name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meinter-export';
      a.href = url;
      a.download = `${slug}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${a.download} (${Object.keys(prepared).length} files)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP export failed', 'error');
    }
  }

  async #collectDaemonFiles(): Promise<Record<string, string>> {
    if (!this.#client) return {};
    const out: Record<string, string> = {};
    const list = await this.#client.listFiles();
    for (const f of list) {
      if (f.kind === 'html' || f.kind === 'tsx' || f.kind === 'jsx' || f.kind === 'css' || f.kind === 'json') {
        out[f.path] = await this.#client.readFile(f.path);
      }
    }
    return out;
  }

  async #syncCodeDrawer(): Promise<void> {
    const file = this.#selectedNode?.loc.file ?? this.#activeFile;
    this.#codeDrawer.setState({
      file: this.#client ? file : '',
      diff: this.#latestDiff,
      selectedLine: this.#selectedNode?.loc.line ?? null,
      selectedCol: this.#selectedNode?.loc.col ?? null,
      canUndo: this.#history.canUndo,
      error: null,
    });
    if (!this.#client || !this.#codeDrawer.isOpen) return;
    const seq = ++this.#drawerSeq;
    try {
      const content = await this.#client.readFile(file);
      if (seq !== this.#drawerSeq) return;
      this.#codeDrawer.setState({ source: content, loading: false, error: null });
    } catch (err) {
      if (seq !== this.#drawerSeq) return;
      this.#codeDrawer.setState({
        source: null,
        loading: false,
        error: err instanceof Error ? err.message : `Failed to load ${file}`,
      });
    }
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
          ? (await loadJsxPatcher()).patchJsxClasses(source, loc.file, loc.line, loc.col, add, remove)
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
          ? (await loadJsxPatcher()).patchJsxText(source, loc.file, loc.line, loc.col, nextText)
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
          ? (await loadJsxPatcher()).insertJsxBlock(source, loc.file, loc.line, loc.col, block.jsx)
          : null;

    if (!result || !result.changed) {
      showToast(`Cannot insert inside <${loc.file}:${loc.line}>`, 'error');
      return;
    }
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Insert ${block.label}`);
    this.#setToolMode('select');
    showToast(`Inserted ${block.label}`, 'success');
  }

  async #duplicateSelected(): Promise<void> {
    if (!this.#client || !this.#selectedNode) {
      showToast('Select an element to duplicate', 'info');
      return;
    }
    const { loc, tag } = this.#selectedNode;
    const source = await this.#client.readFile(loc.file);
    const kind = detectFileKind(loc.file);
    const result =
      kind === 'html'
        ? duplicateHtmlNode(source, loc.file, loc.line, loc.col)
        : kind === 'tsx' || kind === 'jsx'
          ? (await loadJsxPatcher()).duplicateJsxNode(source, loc.file, loc.line, loc.col)
          : null;
    if (!result || !result.changed) {
      if (result?.skippedReason === 'root-element') {
        showToast(`Cannot duplicate root <${tag}>`, 'error');
      } else {
        showToast(`Could not duplicate <${tag}>`, 'error');
      }
      return;
    }
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Duplicate <${tag}>`);
    showToast(`Duplicated <${tag}>`, 'success');
  }

  async #deleteSelected(): Promise<void> {
    if (!this.#client || !this.#selectedNode) {
      showToast('Select an element to delete', 'info');
      return;
    }
    const { loc, tag } = this.#selectedNode;
    const source = await this.#client.readFile(loc.file);
    const kind = detectFileKind(loc.file);
    const result =
      kind === 'html'
        ? deleteHtmlNode(source, loc.file, loc.line, loc.col)
        : kind === 'tsx' || kind === 'jsx'
          ? (await loadJsxPatcher()).deleteJsxNode(source, loc.file, loc.line, loc.col)
          : null;
    if (!result || !result.changed) {
      if (result?.skippedReason === 'root-element') {
        showToast(`Cannot delete root <${tag}>`, 'error');
      } else {
        showToast(`Could not delete <${tag}>`, 'error');
      }
      return;
    }
    this.#selectedNode = null;
    this.#stage.selectById(null);
    this.#treePanel.setSelectedId(null);
    this.#inspector.setNode(null);
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Delete <${tag}>`);
    showToast(`Deleted <${tag}>`, 'info');
  }

  #syncSelectedNodeFromSource(file: string, source: string, prevSource?: string): void {
    if (!this.#selectedNode || this.#selectedNode.loc.file !== file) return;
    if (detectFileKind(file) !== 'html') return;
    const tags = scanHtmlOpenTags(source);
    let targetLine = this.#selectedNode.loc.line;
    let targetCol = this.#selectedNode.loc.col;
    let match = tags.find((t) => t.line === targetLine && t.col === targetCol && t.tag === this.#selectedNode?.tag);

    // Track line shifts caused by adding/removing <style data-meinter-motion> in <head>
    if (!match && prevSource !== undefined) {
      const prevHeadEnd = prevSource.search(/<\/head>/i);
      const nextHeadEnd = source.search(/<\/head>/i);
      if (prevHeadEnd >= 0 && nextHeadEnd >= 0) {
        const prevHeadLines = prevSource.slice(0, prevHeadEnd).split('\n').length;
        const nextHeadLines = source.slice(0, nextHeadEnd).split('\n').length;
        const shiftedLine = targetLine + (nextHeadLines - prevHeadLines);
        match = tags.find((t) => t.line === shiftedLine && t.col === targetCol && t.tag === this.#selectedNode?.tag);
      }
    }
    if (!match && this.#selectedNode.motionKey) {
      const keyAttr = `data-mi-fx="${this.#selectedNode.motionKey}"`;
      match = tags.find((t) => source.slice(t.openStart, t.openEnd).includes(keyAttr));
    }
    if (!match) {
      this.#selectedNode = null;
      this.#stage.clearSelection();
      this.#treePanel.setSelectedId(null);
      this.#inspector.setNode(null);
      return;
    }

    const tagText = source.slice(match.openStart, match.openEnd);
    const fxMatch = /\bdata-mi-fx\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tagText);
    const nextMotionKey = fxMatch ? (fxMatch[1] ?? fxMatch[2] ?? undefined) : undefined;
    const nextClass = match.classAttr?.value ?? '';
    let nextText = this.#selectedNode.text;
    if (!match.selfClosing && match.closeStart !== undefined) {
      const inner = source.slice(match.openEnd, match.closeStart);
      if (!inner.includes('<')) nextText = inner.trim();
    }
    const nextId = `${file}:${match.line}:${match.col}`;
    this.#selectedNode = {
      ...this.#selectedNode,
      id: nextId,
      loc: { ...this.#selectedNode.loc, line: match.line, col: match.col },
      className: nextClass,
      text: nextText,
      motionKey: nextMotionKey,
    };
    this.#stage.remapSelectedId(nextId);
    this.#treePanel.setSelectedId(nextId);
    this.#inspector.setNode(this.#selectedNode);
  }

  async #commitPatch(file: string, before: string, after: string, diff: string, label: string): Promise<void> {
    if (!this.#client) return;
    await this.#client.writeFile(file, after, before);
    this.#history.push({ label, file, before, after });
    this.#latestDiff = diff;
    this.#dirty = true;
    this.#syncSelectedNodeFromSource(file, after, before);
    this.#inspector.setDiff(diff);
    this.#header.setTitle(this.#client.getSnapshot().name, true);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend !== 'daemon' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview(this.#selectedNode !== null);
    }
    void this.#syncCodeDrawer();
    this.#updateStatus();
  }

  async #undo(): Promise<void> {
    if (!this.#client) return;
    const entry = this.#history.undo();
    if (!entry) return;
    await this.#client.writeFile(entry.file, entry.before, entry.after);
    this.#dirty = this.#history.canUndo;
    this.#latestDiff = this.#history.canUndo ? createUnifiedDiff(entry.file, entry.after, entry.before) : '';
    this.#syncSelectedNodeFromSource(entry.file, entry.before, entry.after);
    this.#inspector.setDiff(this.#latestDiff);
    this.#header.setTitle(this.#client.getSnapshot().name, this.#dirty);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend !== 'daemon' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview(this.#selectedNode !== null);
    }
    void this.#syncCodeDrawer();
    this.#updateStatus();
    showToast(`Undid: ${entry.label}`, 'info');
  }

  async #redo(): Promise<void> {
    if (!this.#client) return;
    const entry = this.#history.redo();
    if (!entry) return;
    await this.#client.writeFile(entry.file, entry.after, entry.before);
    this.#dirty = true;
    this.#latestDiff = createUnifiedDiff(entry.file, entry.before, entry.after);
    this.#syncSelectedNodeFromSource(entry.file, entry.after, entry.before);
    this.#inspector.setDiff(this.#latestDiff);
    this.#header.setTitle(this.#client.getSnapshot().name, true);
    this.#header.setUndoRedoState(this.#history.canUndo, this.#history.canRedo);
    if (this.#client.backend !== 'daemon' || !this.#client.getSnapshot().targetUrl) {
      this.#refreshPreview(this.#selectedNode !== null);
    }
    void this.#syncCodeDrawer();
    this.#updateStatus();
    showToast(`Redid: ${entry.label}`, 'info');
  }

  #previewMotion(spec: MotionSpec): void {
    if (!this.#selectedNode) return;
    const key = sanitizeCssIdent(spec.key) || 'fx-node';
    const compiled = compileMotion(spec, { selector: `[data-mi-fx-preview="${key}"]` });
    this.#stage.previewMotion(compiled.css, this.#selectedNode.id, key);
  }

  async #applyMotion(spec: MotionSpec): Promise<void> {
    if (!this.#client || !this.#selectedNode) {
      showToast('Select an element first', 'info');
      return;
    }
    const { loc, tag } = this.#selectedNode;
    const kind = detectFileKind(loc.file);
    if (kind !== 'html') {
      const css = compileMotion(spec).css;
      try {
        await navigator.clipboard.writeText(css);
        showToast('Copied pure CSS motion (paste into stylesheet for JSX/TSX)', 'success');
      } catch {
        showToast('HTML files patch directly; copy CSS from Motion tab for React', 'info');
      }
      return;
    }
    const source = await this.#client.readFile(loc.file);
    const result = applyMotionToHtml(source, loc.file, loc.line, loc.col, spec);
    if (!result.changed) {
      showToast(
        result.skippedReason === 'root-element'
          ? `Cannot attach motion to <${tag}>`
          : result.skippedReason === 'not-found'
            ? 'Element line shifted — re-select element to apply'
            : 'Motion CSS already up to date',
        'info',
      );
      return;
    }
    // Re-locate target tag after <style data-meinter-motion> shifts line numbers in <head>
    const key = compileMotion(spec).key;
    const nextMatch = scanHtmlOpenTags(result.after).find((t) =>
      result.after.slice(t.openStart, t.openEnd).includes(`data-mi-fx="${key}"`),
    );
    if (nextMatch) {
      const nextId = `${loc.file}:${nextMatch.line}:${nextMatch.col}`;
      this.#selectedNode = {
        ...this.#selectedNode,
        loc: { ...loc, line: nextMatch.line, col: nextMatch.col },
        id: nextId,
        motionKey: key,
      };
      this.#stage.remapSelectedId(nextId);
    }
    this.#stage.clearMotionPreview();
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Apply motion (${spec.effect})`);
    showToast(`Applied pure-CSS motion to <${tag}> (0 kB JS)`, 'success');
  }

  async #removeMotion(): Promise<void> {
    if (!this.#client || !this.#selectedNode) return;
    const { loc, tag } = this.#selectedNode;
    if (detectFileKind(loc.file) !== 'html') return;
    const source = await this.#client.readFile(loc.file);
    const result = removeMotionFromHtml(source, loc.file, loc.line, loc.col);
    if (!result.changed) {
      showToast('No motion attached to remove', 'info');
      return;
    }
    this.#selectedNode = null;
    this.#stage.clearSelection();
    this.#treePanel.setSelectedId(null);
    this.#inspector.setNode(null);
    this.#stage.clearMotionPreview();
    await this.#commitPatch(loc.file, source, result.after, result.diff, `Remove motion <${tag}>`);
    showToast(`Removed motion from <${tag}>`, 'info');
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
      { id: 'dup', label: 'Duplicate Selected Element', group: 'Edit', shortcut: 'Ctrl+D', run: () => void this.#duplicateSelected() },
      { id: 'del', label: 'Delete Selected Element', group: 'Edit', shortcut: 'Del', run: () => void this.#deleteSelected() },
      { id: 'drawer', label: 'Toggle Code & Diff Drawer', group: 'View', shortcut: 'Ctrl+`', run: () => this.#codeDrawer.toggle() },
      { id: 'motion-tab', label: 'Open Motion & Effects Studio', group: 'Motion', run: () => { this.navigate('editor'); this.#inspector.setTab('motion'); } },
      { id: 'audit-tab', label: 'Open Live Audit HUD', group: 'Audit', run: () => { this.navigate('editor'); this.#inspector.setTab('audit'); this.#stage.requestAudit(); } },
      { id: 'split-vp', label: 'Toggle Split Canvas (Mobile + Desktop)', group: 'Viewport', run: () => this.#stage.setSplitMode(!this.#stage.splitMode) },
      { id: 'pin-rm', label: 'Toggle Reduced Motion Preview', group: 'Audit', run: () => this.#stage.setStatePin({ reducedMotion: !this.#stage.statePin.reducedMotion }) },
      { id: 'pin-zoom', label: 'Toggle 200% Text Zoom Preview', group: 'Audit', run: () => this.#stage.setStatePin({ textZoom: this.#stage.statePin.textZoom === 200 ? 100 : 200 }) },
      { id: 'waapi-slow', label: 'Replay Animations (0.25x Slow-Mo)', group: 'Motion', run: () => { this.#stage.controlWaapi('rate', { rate: 0.25 }); this.#stage.controlWaapi('replay'); } },
      { id: 'ai', label: 'Copy AI Context', group: 'AI Bridge', shortcut: 'Ctrl+Shift+C', run: () => void this.#copyAiContext() },
      { id: 'dl', label: 'Download Active File', group: 'Export', shortcut: 'Ctrl+S', run: () => void this.#downloadActiveFile() },
      { id: 'zip', label: 'Export Project ZIP', group: 'Export', run: () => void this.#exportZip() },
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
      if (mod && e.key === '`') {
        e.preventDefault();
        this.#codeDrawer.toggle();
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
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void this.#duplicateSelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.#selectedNode) {
        e.preventDefault();
        void this.#deleteSelected();
        return;
      }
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
        : snap.backend === 'tauri'
          ? 'Local Desktop'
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

  #bindDaemonWatcher(daemon: DaemonWorkspaceClient): void {
    this.#unsubscribeWatch?.();
    this.#unsubscribeWatch = daemon.subscribeFileChanges((ev) => {
      void this.#syncCodeDrawer();
      if (!daemon.getSnapshot().targetUrl) {
        this.#refreshPreview(true);
      }
      showToast(`Disk changed: ${ev.path}`, 'info');
    });
  }

  dispose(): void {
    this.#unsubscribeWatch?.();
    this.#unsubscribeWatch = null;
    this.#stage.dispose();
    this.#codeDrawer.dispose();
    for (const fn of this.#cleanups) fn();
    this.#cleanups = [];
  }
}
