/**
 * Modular 4-Zone Frameless Darkroom Orchestrator (`MeInterApp` v2.4 — Code-First Edition).
 * Strict eager bundle discipline: heavy catalogs, CodeMirror 6, Style Shuffle, Audit Auto-Fix,
 * Project Store, FsAccess, Asset Manager, ZIP Export, and AI/MCP Modal are all lazy-loaded.
 */

import type { AiPatchOp, CssVarContextEntry } from '../code-engine/ai-assistant.js';
import type { DesignSuggestion } from '../code-engine/audit-autofix.js';
import { buildAiContext, formatAiContextMarkdown } from '../code-engine/ai-context.js';
import { auditSnapshot } from '../code-engine/craft-auditor.js';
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
import { CommandHistory } from '../code-engine/history.js';
import type { LibraryTemplateSpec } from '../code-engine/library-catalog.js';
import {
  applyMotionToHtml,
  compileMotion,
  removeMotionFromHtml,
  sanitizeCssIdent,
  type MotionSpec,
} from '../code-engine/motion-compiler.js';
import { getStarterTemplate } from '../code-engine/templates.js';
import {
  detectFileKind,
  parseSourceId,
  type AuditFinding,
  type AuditReport,
  type BuilderTemplateId,
  type EditorToolMode,
  type SelectedNodeInfo,
  type ViewportPresetId,
} from '../code-engine/types.js';
import { VirtualWorkspace } from '../code-engine/vfs.js';
import type { AiPatchPreviewItem } from '../editor/ai-modal.js';
import type { AssetItem, AssetUploadPayload } from '../editor/asset-manager.js';
import { CanvasStage, VIEWPORT_WIDTHS } from '../editor/canvas-stage.js';
import { CodeDrawer } from '../editor/code-drawer.js';
import { CodeInspectorPanel } from '../editor/inspector-panel.js';
import { TreePanel } from '../editor/tree-panel.js';
import {
  DaemonWorkspaceClient,
  TauriWorkspaceClient,
  VfsWorkspaceClient,
  type WorkspaceClient,
} from '../engine/workspace-client.js';
import { createActivityRail, type WorkspaceRoute } from './activity-rail.js';
import type { PaletteCommand } from './command-palette.js';
import {
  applyDesktopStageScale,
  createDesktopTaskbar,
  isDesktopSimEnabled,
  isTauriEnv,
  type TaskbarHandle,
} from './desktop-stage.js';
import {
  createHeaderBar,
  type HeaderBarHandle,
  type MenuEntry,
  type ShuffleAxisLocks,
} from './header-bar.js';
import { HomeView, recordRecentWorkspace, removeRecentWorkspace } from './home-view.js';
import { openModal, showToast } from './modals.js';
import {
  applyPaneLayoutVars,
  attachDockResizer,
  loadPaneLayout,
  savePaneLayout,
  type PaneLayoutPrefs,
} from './pane-resizers.js';
import { createStatusBar } from './status-bar.js';
import {
  createDesktopShortcutLayer,
  createResizeHandles,
  WindowChromeController,
} from './window-chrome.js';

let jsxPatcherPromise: Promise<typeof import('../code-engine/ast-patcher.js')> | null = null;
function loadJsxPatcher() {
  if (!jsxPatcherPromise) jsxPatcherPromise = import('../code-engine/ast-patcher.js');
  return jsxPatcherPromise;
}

let cssPatcherPromise: Promise<typeof import('../code-engine/css-patcher.js')> | null = null;
function loadCssPatcher() {
  if (!cssPatcherPromise) cssPatcherPromise = import('../code-engine/css-patcher.js');
  return cssPatcherPromise;
}

let autoFixPromise: Promise<typeof import('../code-engine/audit-autofix.js')> | null = null;
function loadAutoFix() {
  if (!autoFixPromise) autoFixPromise = import('../code-engine/audit-autofix.js');
  return autoFixPromise;
}

let projectStorePromise: Promise<typeof import('../code-engine/project-store.js')> | null = null;
function loadProjectStore() {
  if (!projectStorePromise) projectStorePromise = import('../code-engine/project-store.js');
  return projectStorePromise;
}

let shuffleModulePromise: Promise<typeof import('../code-engine/style-shuffle.js')> | null = null;
function loadShuffleModule() {
  if (!shuffleModulePromise) shuffleModulePromise = import('../code-engine/style-shuffle.js');
  return shuffleModulePromise;
}

interface ScopedCssVar extends CssVarContextEntry {
  file: string;
  scope: string;
  line: number;
  col: number;
  valueStart: number;
  valueEnd: number;
  declStart: number;
  declEnd: number;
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
  readonly #shortcutsView = document.createElement('section');
  #shortcutsLoaded = false;
  readonly #leftDock = document.createElement('aside');
  readonly #rightDock = document.createElement('aside');
  readonly #leftResizer = document.createElement('div');
  readonly #rightResizer = document.createElement('div');

  #client: WorkspaceClient | null = null;
  #route: WorkspaceRoute = 'home';
  #activeFile = 'index.html';
  #selectedNode: SelectedNodeInfo | null = null;
  #latestDiff = '';
  #latestAuditReport: AuditReport | null = null;
  #cssVars: ScopedCssVar[] = [];
  #dirty = false;
  #previewSeq = 0;
  #drawerSeq = 0;
  #shuffleDeck: import('../code-engine/style-shuffle.js').StyleShuffleDeck | null = null;
  #taskbar: TaskbarHandle | null = null;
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
        void this.#syncSelectedNodeExtras(node);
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
        this.#latestAuditReport = report;
        this.#stage.setAuditSummary(report);
        this.#inspector.setAuditReport(report);
        if (this.#selectedNode) void this.#syncDesignAdvisor(this.#selectedNode);
        if (this.#client instanceof DaemonWorkspaceClient) {
          void this.#client.pushAuditReport(report);
        }
      },
      onOpenAuditTab: () => {
        this.#inspector.setTab('audit');
        this.#stage.requestAudit();
      },
      onKeyDown: (ev) => this.#handleShortcut(ev, false),
    });

    this.#codeDrawer = new CodeDrawer({
      onCopy: (text, label) => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => showToast(`Copied ${label}`, 'success'))
          .catch(() => showToast('Clipboard unavailable', 'error'));
      },
      onRevert: () => void this.#undo(),
      onSaveSource: (file, content) => void this.#handleCodeDrawerSave(file, content),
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
        this.#treePanel.setFiles(this.#client?.getSnapshot().files ?? [], path, this.#canCrudFiles());
        void this.#syncCodeDrawer();
        this.#updateStatus();
      },
      onCreatePage: (name) => void this.#createPage(name),
      onRenameFile: (oldPath, newName) => void this.#renameFile(oldPath, newName),
      onDeleteFile: (path) => void this.#deleteFile(path),
      onExportZip: () => this.#openExportModal(),
      onUploadAsset: (asset) => this.#handleUploadAsset(asset),
      onDeleteAsset: (asset) => this.#handleDeleteAsset(asset),
      onInsertAssetImage: (asset) => void this.#handleInsertAssetImage(asset),
      onCopyAssetPath: (rel) => {
        void navigator.clipboard
          ?.writeText(rel)
          .then(() => showToast(`Copied ${rel}`, 'success'))
          .catch(() => showToast('Clipboard unavailable', 'error'));
      },
      onAssetError: (msg) => showToast(msg, 'error'),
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
      onAutoFixFinding: (finding) => void this.#applyAutoFix(finding),
      onApplySuggestion: (suggestion) => void this.#applySuggestion(suggestion),
      onPatchCssVar: (file, name, value, scope) => void this.#patchCssVar(file, name, value, scope),
      onPatchJsxProp: (name, kind, value) => void this.#patchJsxProp(name, kind, value),
    });

    const fileMenu: MenuEntry[] = [
      { id: 'home', label: 'Home & Starters', action: () => this.navigate('home') },
      { id: 'new-html', label: 'New HTML + Tailwind Hero', action: () => this.#guardSwitch(() => this.startVfsTemplate('html-hero')) },
      { id: 'new-react', label: 'New React + Tailwind Card', action: () => this.#guardSwitch(() => this.startVfsTemplate('react-card')) },
      { id: 'open-folder', label: 'Open Local Folder…', action: () => void this.#openLocalFolder() },
      { id: 'attach-repo', label: 'Attach Daemon…', shortcut: 'Ctrl+O', action: () => this.#openConnect('attach') },
      { id: 'div-1', label: '', divider: true },
      { id: 'save-project', label: 'Save Snapshot to Library', action: () => void this.#saveCurrentProjectSnapshot() },
      { id: 'download-file', label: 'Download Active File', shortcut: 'Ctrl+S', action: () => void this.#downloadActiveFile() },
      { id: 'export-zip', label: 'Export Project ZIP…', action: () => this.#openExportModal() },
      { id: 'ai-modal', label: 'AI & MCP Studio…', action: () => void this.#openAiStudio('mcp') },
      { id: 'copy-ai', label: 'Copy AI Context', shortcut: 'Ctrl+Shift+C', action: () => void this.#copyAiContext() },
    ];

    const editMenu: MenuEntry[] = [
      { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', action: () => void this.#undo() },
      { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => void this.#redo() },
      { id: 'div-2', label: '', divider: true },
      { id: 'shuffle', label: 'Style Shuffle', shortcut: 'R', action: () => void this.#shuffleStyle(this.#header.getShuffleLocks()) },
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
      onOpenAiModal: () => void this.#openAiStudio('mcp'),
      onShuffleNext: (locks) => void this.#shuffleStyle(locks),
      onShufflePrev: () => void this.#shuffleNavigate('prev'),
      onShuffleRedo: () => void this.#shuffleNavigate('next'),
      onMinimize: () => this.#handleMinimize(),
      onToggleMaximize: () => void this.#windowChrome.toggleMaximize(),
      onClose: () => void this.#windowChrome.close(),
    });

    this.#rail = createActivityRail({
      onNavigate: (route) => this.navigate(route),
      onToggleLayers: () => this.toggleLayersDock(),
    });

    this.#homeView = new HomeView({
      onNewTemplate: (tplId, spec) => this.#guardSwitch(() => this.startVfsTemplate(tplId, spec)),
      onAttachRepo: () => this.#openConnect('attach'),
      onOpenLocalFolder: () => void this.#openLocalFolder(),
      onResumeActive: () => this.navigate('editor'),
      onOpenProject: (id) => this.#guardSwitch(() => void this.#openSavedProject(id)),
      onDuplicateProject: (id) => void this.#duplicateSavedProject(id),
      onRenameProject: (id, name) => void this.#renameSavedProject(id, name),
      onDeleteProject: (id) => void this.#deleteSavedProject(id),
      onPreviewTemplate: async (spec) => {
        const entry = spec.entryFile;
        const src = spec.files[entry] ?? '';
        const { loadTailwindBrowserRuntime } = await import('../code-engine/tailwind-runtime.js');
        const tw = await loadTailwindBrowserRuntime().catch(() => undefined);
        const { buildHtmlSrcDoc } = await import('../code-engine/instrumentation.js');
        if (spec.kind === 'react') {
          const { buildReactVfsSrcDoc } = await import('../code-engine/instrumentation-jsx.js');
          return buildReactVfsSrcDoc(src, entry, 'preview-only', tw);
        }
        return buildHtmlSrcDoc(src, entry, 'preview-only', tw);
      },
      hasActiveWorkspace: () => this.#client !== null,
      getActiveLabel: () => this.#client?.getSnapshot().name ?? 'Workspace',
    });

    this.#mountLayout();
    this.#setupWindowing();
    this.#bindGlobalShortcuts();

    if (this.#vfs.restore()) {
      this.#client = new VfsWorkspaceClient(this.#vfs);
      this.#activeFile = this.#vfs.entryFile;
      this.#refreshPreview();
      this.#syncAssetsToTree();
      this.#homeView.refresh();
    }

    void this.#bootstrapProjectStore();

    this.#header.setActiveTool('select');
    this.#header.setActiveViewport('desktop');
    this.#header.setUndoRedoState(false, false);
    this.navigate('home');
    this.#updateStatus();
  }

  #canCrudFiles(): boolean {
    if (!this.#client) return false;
    return this.#client.backend === 'vfs' || typeof this.#client.createFile === 'function';
  }

  async #bootstrapProjectStore(): Promise<void> {
    try {
      const store = await loadProjectStore();
      await store.migrateLegacyVfs();
      const projects = await store.listProjects();
      this.#homeView.setProjects(projects);
    } catch {
      /* fallback quietly to legacy recent list */
    }
  }

  async #refreshProjectList(): Promise<void> {
    try {
      const store = await loadProjectStore();
      this.#homeView.setProjects(await store.listProjects());
    } catch {
      /* ignore */
    }
  }

  async #saveCurrentProjectSnapshot(): Promise<void> {
    if (!this.#client || this.#client.backend !== 'vfs') {
      showToast('Local folders save directly to disk', 'info');
      return;
    }
    try {
      const store = await loadProjectStore();
      const snap = this.#client.getSnapshot();
      const now = Date.now();
      const id = this.#vfs.projectId ?? `proj-${now.toString(36)}`;
      this.#vfs.setProjectId(id);
      await store.saveProject({
        id,
        name: snap.name,
        entryFile: this.#vfs.entryFile,
        files: this.#vfs.getAllFiles(),
        assets: this.#vfs.getAssetsRecord(),
        createdAt: now,
        updatedAt: now,
      });
      this.#dirty = false;
      this.#header.setTitle(snap.name, false);
      await this.#refreshProjectList();
      showToast(`Saved "${snap.name}" to library`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save project', 'error');
    }
  }

  async #openSavedProject(id: string): Promise<void> {
    try {
      const store = await loadProjectStore();
      const proj = await store.loadProject(id);
      if (!proj) {
        showToast('Project not found in library', 'error');
        return;
      }
      this.#unsubscribeWatch?.();
      this.#unsubscribeWatch = null;
      this.#vfs.loadFromMap(proj.name, proj.entryFile, proj.files, {
        projectId: proj.id,
        assets: proj.assets,
      });
      this.#client = new VfsWorkspaceClient(this.#vfs);
      this.#activeFile = proj.entryFile;
      this.#resetEditorState(proj.name, 'builder', true);
      this.navigate('editor');
      this.#refreshPreview();
      this.#syncAssetsToTree();
      void this.#syncCssVariables();
      void this.#syncCodeDrawer();
      showToast(`Opened "${proj.name}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to open project', 'error');
    }
  }

  async #duplicateSavedProject(id: string): Promise<void> {
    try {
      const store = await loadProjectStore();
      await store.duplicateProject(id);
      await this.#refreshProjectList();
      showToast('Duplicated project', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to duplicate project', 'error');
    }
  }

  async #renameSavedProject(id: string, name: string): Promise<void> {
    try {
      const store = await loadProjectStore();
      await store.renameProject(id, name);
      await this.#refreshProjectList();
      showToast(`Renamed to "${name}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to rename project', 'error');
    }
  }

  async #deleteSavedProject(id: string): Promise<void> {
    try {
      const store = await loadProjectStore();
      const list = await store.listProjects();
      const target = list.find((p) => p.id === id);
      await store.deleteProject(id);
      removeRecentWorkspace(id, undefined, target ? { name: target.name, entryFile: target.entryFile } : undefined);
      await this.#refreshProjectList();
      showToast('Deleted project from library', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete project', 'error');
    }
  }

  #guardSwitch(proceed: () => void): void {
    if (!this.#dirty || !this.#client) {
      proceed();
      return;
    }
    const body = document.createElement('p');
    body.style.margin = '0';
    body.style.fontSize = '12.5px';
    body.style.color = 'var(--ink-secondary)';
    body.textContent = `You have unsaved changes in "${this.#client.getSnapshot().name}". Save a snapshot before switching?`;

    const foot = document.createElement('div');
    foot.style.display = 'flex';
    foot.style.justifyContent = 'flex-end';
    foot.style.gap = '8px';

    const modal = openModal({ title: 'Unsaved Changes', size: 'sm', body, footer: foot });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mi-btn mi-btn-ghost';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => modal.close());

    const discardBtn = document.createElement('button');
    discardBtn.type = 'button';
    discardBtn.className = 'mi-btn mi-btn-secondary mi-btn-danger';
    discardBtn.textContent = 'Discard';
    discardBtn.addEventListener('click', () => {
      modal.close();
      proceed();
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'mi-btn mi-btn-primary';
    saveBtn.textContent = 'Save & Switch';
    saveBtn.addEventListener('click', async () => {
      await this.#saveCurrentProjectSnapshot();
      modal.close();
      proceed();
    });

    foot.append(cancelBtn, discardBtn, saveBtn);
  }

  async #openLocalFolder(): Promise<void> {
    if (isTauriEnv()) {
      const nativeClient = await TauriWorkspaceClient.pickAndOpen('code-first');
      if (!nativeClient) return;
      this.#activateExternalClient(nativeClient);
      return;
    }
    const { FsAccessWorkspaceClient, isFsAccessSupported } = await import('../engine/fs-access-client.js');
    if (!isFsAccessSupported()) {
      showToast('Use Chrome / Edge / Arc for zero-CLI folder open, or attach the daemon.', 'info');
      this.#openConnect('attach');
      return;
    }
    try {
      const fsClient = await FsAccessWorkspaceClient.pickAndOpen('code-first');
      if (!fsClient) return;
      this.#activateExternalClient(fsClient as unknown as WorkspaceClient);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      showToast(err instanceof Error ? err.message : 'Failed to open folder', 'error');
    }
  }

  #activateExternalClient(client: WorkspaceClient): void {
    const snap = client.getSnapshot();
    this.#unsubscribeWatch?.();
    this.#unsubscribeWatch = null;
    this.#client = client;
    this.#activeFile = snap.entryFile;
    this.#resetEditorState(snap.name, snap.mode, this.#canCrudFiles());
    recordRecentWorkspace({ id: `local:${snap.rootDir ?? snap.name}`, name: snap.name, mode: snap.mode, entryFile: snap.entryFile });
    this.navigate('editor');
    this.#refreshPreview(false);
    void this.#syncCssVariables();
    void this.#syncCodeDrawer();
    showToast(`Opened ${snap.name}`, 'success');
  }

  #resetEditorState(name: string, mode: 'builder' | 'code-first', canCrud: boolean): void {
    this.#selectedNode = null;
    this.#latestDiff = '';
    this.#latestAuditReport = null;
    this.#dirty = false;
    this.#history.clear();
    this.#header.setUndoRedoState(false, false);
    this.#header.setModeBadge(mode);
    this.#header.setTitle(name, false);
    this.#treePanel.setFiles(this.#client?.getSnapshot().files ?? [], this.#activeFile, canCrud);
    this.#stage.clearSelection();
    this.#stage.setAuditSummary(null);
    this.#treePanel.setSelectedId(null);
    this.#inspector.setNode(null);
    this.#inspector.setDiff('');
    this.#inspector.setAuditReport(null);
    this.#inspector.setSuggestions([]);
    this.#inspector.setJsxProps([]);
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

  #shortcutLayer: HTMLElement | null = null;

  #handleMinimize(): void {
    void this.#windowChrome.minimize();
  }

  #openConnect(tab: 'builder' | 'attach'): void {
    void import('../editor/connect-modal.js').then(({ openConnectModal }) => {
    openConnectModal(tab, {
      onNewVfsProject: (tpl) => this.#guardSwitch(() => this.startVfsTemplate(tpl)),
      onOpenNativeFolder: async () => {
        const nativeClient = await TauriWorkspaceClient.pickAndOpen('code-first');
        if (!nativeClient) return;
        this.#activateExternalClient(nativeClient);
      },
      onOpenWebFolder: async () => {
        await this.#openLocalFolder();
      },
      onStartEmbeddedDaemon: async ({ rootDir, targetUrl }) => {
        const { invoke } = await import('@tauri-apps/api/core');
        const info = await invoke<{ baseUrl: string; token: string }>('start_embedded_daemon', {
          rootDir,
          targetUrl: targetUrl ?? null,
        });
        const daemon = await DaemonWorkspaceClient.openRepo(
          { baseUrl: info.baseUrl, token: info.token },
          { mode: 'code-first', rootDir, targetUrl },
        );
        this.#client = daemon;
        this.#bindDaemonWatcher(daemon);
        const snap = daemon.getSnapshot();
        this.#activeFile = snap.entryFile;
        this.#resetEditorState(snap.name, snap.mode, false);
        this.navigate('editor');
        this.#refreshPreview();
        void this.#syncCssVariables();
        void this.#syncCodeDrawer();
        showToast(`Live preview daemon started for ${snap.name}`, 'success');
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
        this.#resetEditorState(snap.name, snap.mode, false);
        recordRecentWorkspace({ id: `repo:${snap.rootDir}`, name: snap.name, mode: snap.mode, entryFile: snap.entryFile });
        this.navigate('editor');
        this.#refreshPreview();
        void this.#syncCssVariables();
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
        this.#resetEditorState(snap.name, 'builder', false);
        this.navigate('editor');
        this.#refreshPreview();
        void this.#syncCssVariables();
        void this.#syncCodeDrawer();
      },
    });
    });
  }

  startVfsTemplate(templateId: string, spec?: LibraryTemplateSpec): void {
    this.#unsubscribeWatch?.();
    this.#unsubscribeWatch = null;
    if (spec) {
      this.#vfs.loadFromMap(spec.title, spec.entryFile, spec.files, {
        projectId: `tpl-${spec.id}-${Date.now().toString(36)}`,
      });
    } else if (templateId === 'html-hero' || templateId === 'react-card') {
      this.#vfs.loadTemplate(templateId as BuilderTemplateId);
      this.#vfs.setProjectId(`tpl-${templateId}-${Date.now().toString(36)}`);
    } else {
      this.#vfs.loadTemplate('html-hero');
    }
    this.#client = new VfsWorkspaceClient(this.#vfs);
    const snap = this.#client.getSnapshot();
    this.#activeFile = snap.entryFile;
    this.#resetEditorState(snap.name, 'builder', true);
    this.#syncAssetsToTree();
    recordRecentWorkspace({ id: `vfs:${templateId}`, name: snap.name, mode: 'builder', entryFile: snap.entryFile });
    this.#homeView.refresh();
    this.navigate('editor');
    this.#refreshPreview();
    void this.#syncCssVariables();
    void this.#syncCodeDrawer();
    void this.#saveCurrentProjectSnapshot();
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
    if (route === 'home') {
      this.#homeView.refresh();
      void this.#refreshProjectList();
    }
    if (route === 'diff') this.#renderFullDiffView();
    if (route === 'shortcuts' && !this.#shortcutsLoaded) {
      this.#shortcutsLoaded = true;
      void import('./shortcuts-view.js').then(({ createShortcutsView }) => {
        this.#shortcutsView.replaceChildren(createShortcutsView());
      });
    }
    if (route === 'editor' && this.#client) {
      this.#treePanel.setFiles(this.#client.getSnapshot().files, this.#activeFile, this.#canCrudFiles());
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

  async #handleCodeDrawerSave(file: string, content: string): Promise<void> {
    if (!this.#client) return;
    try {
      const before = await this.#client.readFile(file);
      if (before === content) return;
      const diff = createUnifiedDiff(file, before, content);
      await this.#commitPatch(file, before, content, diff, `Edit ${file}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save source', 'error');
    }
  }

  async #shuffleStyle(locks: ShuffleAxisLocks): Promise<void> {
    if (!this.#client) {
      showToast('Open a workspace first to shuffle styles', 'info');
      return;
    }
    const mod = await loadShuffleModule();
    if (!this.#shuffleDeck) this.#shuffleDeck = new mod.StyleShuffleDeck();
    const state = this.#shuffleDeck.shuffleNext(locks);
    await this.#applyStyleDeckState(state, mod);
  }

  async #shuffleNavigate(dir: 'prev' | 'next'): Promise<void> {
    if (!this.#client || !this.#shuffleDeck) return;
    const mod = await loadShuffleModule();
    const state = dir === 'prev' ? this.#shuffleDeck.prev() : this.#shuffleDeck.next();
    if (!state) return;
    await this.#applyStyleDeckState(state, mod);
  }

  async #applyStyleDeckState(
    state: import('../code-engine/style-shuffle.js').StyleDeckState,
    mod: typeof import('../code-engine/style-shuffle.js'),
  ): Promise<void> {
    if (!this.#client || !this.#shuffleDeck) return;
    const resolved = mod.resolveStyleDeck(state);
    this.#header.setShuffleState(
      `${resolved.palette.name} · ${resolved.font.latin}`,
      this.#shuffleDeck.canPrev(),
      this.#shuffleDeck.canNext(),
    );
    const cssFile = this.#client.getSnapshot().files.find((f) => f.kind === 'css')?.path;
    const kind = detectFileKind(this.#activeFile);
    if (kind === 'html') {
      const before = await this.#client.readFile(this.#activeFile);
      const res = mod.applyStyleDeckToHtml(before, this.#activeFile, state);
      if (res.changed) {
        await this.#commitPatch(this.#activeFile, before, res.after, res.diff, `Shuffle: ${resolved.palette.name}`);
      }
    } else if (cssFile) {
      const before = await this.#client.readFile(cssFile);
      const res = mod.applyStyleDeckToCss(before, cssFile, state);
      if (res.changed) {
        await this.#commitPatch(cssFile, before, res.after, res.diff, `Shuffle: ${resolved.palette.name}`);
      }
    }
    showToast(`Deck: ${resolved.palette.name} · ${resolved.radius.label}`, 'success');
  }

  async #applyAutoFix(finding: AuditFinding): Promise<void> {
    if (!this.#client) return;
    const mod = await loadAutoFix();
    if (!mod.canAutoFix(finding)) return;
    const targetFile = finding.targetId ? (parseSourceId(finding.targetId)?.file ?? this.#activeFile) : this.#activeFile;
    const before = await this.#client.readFile(targetFile);
    const kind = detectFileKind(targetFile);
    const opts = this.#selectedNode?.effectiveBg
      ? { backgroundColor: this.#selectedNode.effectiveBg }
      : undefined;
    const res =
      kind === 'css'
        ? mod.autoFixCssFinding(before, targetFile, finding)
        : mod.autoFixHtmlFinding(before, targetFile, finding, opts);
    if (!res.changed) {
      showToast(`No automatic fix needed for ${finding.rule}`, 'info');
      return;
    }
    await this.#commitPatch(targetFile, before, res.after, res.diff, `Auto-Fix ${finding.rule}`);
    this.#stage.requestAudit();
    showToast(`Fixed ${finding.rule}`, 'success');
  }

  async #applySuggestion(suggestion: DesignSuggestion): Promise<void> {
    if (suggestion.patchFinding) {
      await this.#applyAutoFix(suggestion.patchFinding);
      return;
    }
    if (suggestion.classesToAdd || suggestion.classesToRemove) {
      await this.#applyClassPatch(
        suggestion.classesToAdd ?? [],
        suggestion.classesToRemove ?? [],
        suggestion.label,
      );
    }
  }

  async #syncDesignAdvisor(node: SelectedNodeInfo): Promise<void> {
    try {
      const mod = await loadAutoFix();
      const chips = mod.adviseSelectedNode(node, this.#latestAuditReport ?? null);
      this.#inspector.setSuggestions(chips);
    } catch {
      /* ignore */
    }
  }

  async #syncCssVariables(): Promise<void> {
    if (!this.#client) {
      this.#cssVars = [];
      this.#inspector.setCssVariables([]);
      return;
    }
    const cssFiles = this.#client.getSnapshot().files.filter((f) => f.kind === 'css');
    if (cssFiles.length === 0) {
      this.#cssVars = [];
      this.#inspector.setCssVariables([]);
      return;
    }
    const { listCssVariables } = await loadCssPatcher();
    const collected: ScopedCssVar[] = [];
    for (const f of cssFiles.slice(0, 4)) {
      try {
        const text = await this.#client.readFile(f.path);
        for (const v of listCssVariables(text)) {
          collected.push({ ...v, file: f.path });
        }
      } catch {
        /* skip unreadable file */
      }
    }
    this.#cssVars = collected;
    this.#inspector.setCssVariables(collected);
  }

  async #patchCssVar(file: string, name: string, value: string, scope?: string): Promise<void> {
    if (!this.#client) return;
    const { patchCssVariable } = await loadCssPatcher();
    const before = await this.#client.readFile(file);
    const res = patchCssVariable(before, file, name, value, { scope });
    if (!res.changed) return;
    await this.#commitPatch(file, before, res.after, res.diff, `Token ${name}`);
    void this.#syncCssVariables();
    showToast(`Updated ${name}`, 'success');
  }

  async #syncSelectedNodeExtras(node: SelectedNodeInfo | null): Promise<void> {
    if (!node) {
      this.#inspector.setSuggestions([]);
      this.#inspector.setJsxProps([]);
      return;
    }
    void this.#syncDesignAdvisor(node);
    void this.#syncCssVariables();
    const kind = detectFileKind(node.loc.file);
    if ((kind === 'tsx' || kind === 'jsx') && this.#client) {
      try {
        const source = await this.#client.readFile(node.loc.file);
        const { inspectJsxProps } = await loadJsxPatcher();
        this.#inspector.setJsxProps(inspectJsxProps(source, node.loc.file, node.loc.line, node.loc.col));
      } catch {
        this.#inspector.setJsxProps([]);
      }
    } else {
      this.#inspector.setJsxProps([]);
    }
  }

  async #patchJsxProp(name: string, kind: 'string' | 'number' | 'boolean' | 'remove', value: string | number | boolean): Promise<void> {
    if (!this.#client || !this.#selectedNode) return;
    const loc = this.#selectedNode.loc;
    const source = await this.#client.readFile(loc.file);
    const { patchJsxProp, inspectJsxProps } = await loadJsxPatcher();
    const spec =
      kind === 'remove'
        ? ({ kind: 'remove' } as const)
        : kind === 'number'
          ? ({ kind: 'number', value: Number(value) } as const)
          : kind === 'boolean'
            ? ({ kind: 'boolean', value: Boolean(value) } as const)
            : ({ kind: 'string', value: String(value) } as const);
    const res = patchJsxProp(source, loc.file, loc.line, loc.col, name, spec);
    if (!res.changed) return;
    await this.#commitPatch(loc.file, source, res.after, res.diff, `Prop ${name}`);
    this.#inspector.setJsxProps(inspectJsxProps(res.after, loc.file, loc.line, loc.col));
  }

  #syncAssetsToTree(): void {
    if (this.#client?.backend !== 'vfs') {
      this.#treePanel.setAssets([]);
      return;
    }
    const items: AssetItem[] = this.#vfs.listAssets().map((entry) => ({
      name: entry.path.split('/').pop() ?? entry.path,
      path: `./${entry.path.replace(/^\.?\//, '')}`,
      mime: entry.mime,
      dataUrl: entry.dataUrl,
      size: entry.size,
    }));
    this.#treePanel.setAssets(items);
  }

  async #handleUploadAsset(asset: AssetUploadPayload): Promise<void> {
    if (!this.#client) return;
    const cleanRel = `assets/${asset.name}`;
    if (this.#client.backend === 'vfs') {
      this.#vfs.addAsset(cleanRel, { mime: asset.mime, dataUrl: asset.dataUrl, size: asset.size });
      this.#syncAssetsToTree();
      this.#refreshPreview(this.#selectedNode !== null);
      return;
    }
    if (this.#client.writeBinaryAsset) {
      await this.#client.writeBinaryAsset(cleanRel, asset.dataUrl, asset.mime);
      this.#treePanel.setFiles(await this.#client.listFiles(), this.#activeFile, this.#canCrudFiles());
      this.#refreshPreview(this.#selectedNode !== null);
    }
  }

  #handleDeleteAsset(asset: AssetItem): void {
    if (this.#client?.backend !== 'vfs') return;
    const key = asset.path.replace(/^\.\//, '');
    this.#vfs.removeAsset(key);
    this.#syncAssetsToTree();
    this.#refreshPreview(this.#selectedNode !== null);
  }

  async #handleInsertAssetImage(asset: AssetItem): Promise<void> {
    if (!this.#selectedNode) {
      showToast('Select a container first to insert image', 'info');
      return;
    }
    const safeAlt = asset.name.replace(/["<>]/g, '').replace(/\.[a-z0-9]+$/i, '');
    await this.#insertBlockInto(this.#selectedNode.id, {
      label: asset.name,
      html: `<img src="${asset.path}" alt="${safeAlt}" class="w-full max-w-xl rounded-lg" />`,
      jsx: `<img src="${asset.path}" alt="${safeAlt}" className="w-full max-w-xl rounded-lg" />`,
    });
  }

  #openExportModal(): void {
    if (!this.#client) {
      showToast('Open a workspace first to export ZIP', 'info');
      return;
    }
    const body = document.createElement('div');
    body.className = 'mi-form-stack';

    let mode: 'offline' | 'cdn' | 'vite-react' = this.#activeFile.endsWith('.tsx') || this.#activeFile.endsWith('.jsx')
      ? 'vite-react'
      : 'offline';

    const modes: ReadonlyArray<{ id: 'offline' | 'cdn' | 'vite-react'; title: string; desc: string }> = [
      { id: 'offline', title: 'Standalone Offline HTML', desc: 'Bundles local assets/tailwind-v4.js so index.html works with zero internet.' },
      { id: 'cdn', title: 'Clean CDN HTML', desc: 'Compact ZIP linked to jsDelivr Tailwind v4 browser runtime.' },
      { id: 'vite-react', title: 'Vite + React + Tailwind v4', desc: 'Adds package.json, vite.config.ts, and tsconfig.json for local dev.' },
    ];

    const listEl = document.createElement('div');
    listEl.className = 'mi-form-stack';

    const renderModes = () => {
      listEl.replaceChildren();
      for (const m of modes) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `mi-tpl-card${mode === m.id ? ' is-active' : ''}`;
        const t = document.createElement('strong');
        t.textContent = m.title;
        const d = document.createElement('span');
        d.style.fontSize = '11px';
        d.style.color = 'var(--ink-secondary)';
        d.textContent = m.desc;
        card.append(t, d);
        card.addEventListener('click', () => {
          mode = m.id;
          renderModes();
        });
        listEl.append(card);
      }
    };
    renderModes();
    body.append(listEl);

    const foot = document.createElement('div');
    foot.style.display = 'flex';
    foot.style.justifyContent = 'flex-end';
    foot.style.gap = '8px';
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'mi-btn mi-btn-primary';
    exportBtn.textContent = 'Export ZIP';
    const modal = openModal({ title: 'Export Project ZIP', size: 'sm', body, footer: foot });
    exportBtn.addEventListener('click', async () => {
      exportBtn.disabled = true;
      await this.#exportZip(mode);
      modal.close();
    });
    foot.append(exportBtn);
  }

  async #exportZip(mode: 'offline' | 'cdn' | 'vite-react' = 'offline'): Promise<void> {
    if (!this.#client) return;
    try {
      const { buildExportArchiveFiles, createZipArchive } = await import('../code-engine/zip-export.js');
      const fileMap: Record<string, string> =
        this.#client.backend === 'vfs'
          ? this.#vfs.getAllFiles()
          : await this.#collectWorkspaceFiles();
      const assetsList = this.#client.backend === 'vfs'
        ? this.#vfs.listAssets().map((entry) => ({
            name: entry.path,
            dataUrl: entry.dataUrl,
            mime: entry.mime,
          }))
        : undefined;
      let tailwindRuntimeScript: string | undefined;
      if (mode === 'offline') {
        const mod = await import('../code-engine/tailwind-runtime.js');
        tailwindRuntimeScript = await mod.loadTailwindBrowserRuntime().catch(() => undefined);
      }
      const prepared = buildExportArchiveFiles(fileMap, {
        mode,
        tailwindRuntimeScript,
        assets: assetsList,
        projectName: this.#client.getSnapshot().name,
      });
      const zipBytes = createZipArchive(prepared);
      const copy = new Uint8Array(zipBytes.byteLength);
      copy.set(zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = this.#client.getSnapshot().name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meinter-export';
      a.href = url;
      a.download = `${slug}-${mode}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${a.download} (${Object.keys(prepared).length} files)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP export failed', 'error');
    }
  }

  async #openAiStudio(initialTab: 'mcp' | 'context' | 'byok'): Promise<void> {
    const { openAiModal } = await import('../editor/ai-modal.js');
    openAiModal({
      initialTab,
      selectedNode: this.#selectedNode,
      latestDiff: this.#latestDiff || undefined,
      cssVars: this.#cssVars.map((v) => ({ name: v.name, value: v.value, scope: v.scope })),
      auditReport: this.#latestAuditReport,
      viewportWidth: VIEWPORT_WIDTHS[this.#stage.viewport] ?? 1280,
      onCopy: (text, label) => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => showToast(`Copied ${label}`, 'success'))
          .catch(() => showToast('Clipboard unavailable', 'error'));
      },
      onPreviewOps: (ops) => this.#computeAiOpsPreview(ops),
      onApplyOps: (ops, summary) => this.#applyAiOps(ops, summary),
    });
  }

  async #computeAiOpsPreview(ops: AiPatchOp[]): Promise<AiPatchPreviewItem[]> {
    if (!this.#client) return [];
    const byFile = new Map<string, { before: string; after: string; count: number }>();
    for (const op of ops) {
      const existing = byFile.get(op.file);
      let current: string;
      let before: string;
      if (existing) {
        current = existing.after;
        before = existing.before;
      } else {
        try {
          before = await this.#client.readFile(op.file);
        } catch {
          continue;
        }
        current = before;
      }
      const next = await this.#applySingleAiOp(op, current);
      if (next && next !== current) {
        byFile.set(op.file, { before, after: next, count: (existing?.count ?? 0) + 1 });
      }
    }
    const items: AiPatchPreviewItem[] = [];
    for (const [file, data] of byFile) {
      items.push({
        file,
        diff: createUnifiedDiff(file, data.before, data.after),
        opCount: data.count,
      });
    }
    return items;
  }

  async #applyAiOps(ops: AiPatchOp[], summary?: string): Promise<void> {
    if (!this.#client) return;
    const byFile = new Map<string, { before: string; after: string }>();
    for (const op of ops) {
      const existing = byFile.get(op.file);
      let before: string;
      let current: string;
      if (existing) {
        before = existing.before;
        current = existing.after;
      } else {
        before = await this.#client.readFile(op.file);
        current = before;
      }
      const next = await this.#applySingleAiOp(op, current);
      if (next && next !== current) {
        byFile.set(op.file, { before, after: next });
      }
    }
    for (const [file, data] of byFile) {
      const diff = createUnifiedDiff(file, data.before, data.after);
      await this.#commitPatch(file, data.before, data.after, diff, summary || `AI Patch (${file})`);
    }
    showToast(`Applied AI patch to ${byFile.size} file${byFile.size === 1 ? '' : 's'}`, 'success');
  }

  async #applySingleAiOp(op: AiPatchOp, source: string): Promise<string | null> {
    const kind = detectFileKind(op.file);
    if (op.op === 'css-var') {
      const { patchCssVariable } = await loadCssPatcher();
      const res = patchCssVariable(source, op.file, op.name, op.value, { scope: op.scope });
      return res.changed ? res.after : null;
    }
    const parsedLoc = op.targetId ? parseSourceId(op.targetId) : null;
    const line = op.line ?? parsedLoc?.line ?? this.#selectedNode?.loc.line;
    const col = op.col ?? parsedLoc?.col ?? this.#selectedNode?.loc.col;
    if (!line || !col) return null;

    if (op.op === 'classes') {
      const add = op.replace ? op.replace.trim().split(/\s+/).filter(Boolean) : (op.add ?? []);
      const remove: (string | RegExp)[] = op.replace ? [/.*/] : (op.remove ?? []);
      const res =
        kind === 'html'
          ? patchHtmlClasses(source, op.file, line, col, add, remove)
          : kind === 'tsx' || kind === 'jsx'
            ? (await loadJsxPatcher()).patchJsxClasses(source, op.file, line, col, add, remove)
            : null;
      return res?.changed ? res.after : null;
    }
    if (op.op === 'text') {
      const res =
        kind === 'html'
          ? patchHtmlText(source, op.file, line, col, op.text)
          : kind === 'tsx' || kind === 'jsx'
            ? (await loadJsxPatcher()).patchJsxText(source, op.file, line, col, op.text)
            : null;
      return res?.changed ? res.after : null;
    }
    if (op.op === 'jsx-prop' && (kind === 'tsx' || kind === 'jsx')) {
      const { patchJsxProp } = await loadJsxPatcher();
      const spec =
        op.value === null
          ? ({ kind: 'remove' } as const)
          : typeof op.value === 'number'
            ? ({ kind: 'number', value: op.value } as const)
            : typeof op.value === 'boolean'
              ? ({ kind: 'boolean', value: op.value } as const)
              : ({ kind: 'string', value: op.value } as const);
      const res = patchJsxProp(source, op.file, line, col, op.prop, spec);
      return res.changed ? res.after : null;
    }
    return null;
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

  async #createPage(rawName: string): Promise<void> {
    if (!this.#client || !this.#canCrudFiles()) return;
    try {
      const path = this.#client.backend === 'vfs'
        ? this.#vfs.createPage(rawName)
        : await this.#client.createFile!(rawName, `<!doctype html>\n<html lang="en">\n<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${rawName}</title></head>\n<body class="min-h-screen bg-zinc-950 text-zinc-100 p-8"><main class="max-w-3xl mx-auto"><h1 class="text-3xl font-bold text-white">${rawName}</h1></main></body>\n</html>\n`);
      if (this.#client.backend === 'vfs') this.#vfs.setEntryFile(path);
      this.#activeFile = path;
      this.#selectedNode = null;
      this.#stage.clearSelection();
      this.#treePanel.setSelectedId(null);
      this.#inspector.setNode(null);
      this.#treePanel.setFiles(await this.#client.listFiles(), path, this.#canCrudFiles());
      this.#refreshPreview(false);
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Created ${path}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create page', 'error');
    }
  }

  async #renameFile(oldPath: string, newName: string): Promise<void> {
    if (!this.#client || !this.#canCrudFiles()) return;
    try {
      const next = this.#client.backend === 'vfs'
        ? this.#vfs.renameFile(oldPath, newName)
        : await this.#client.renameFile!(oldPath, newName);
      if (this.#activeFile === oldPath) this.#activeFile = next;
      this.#treePanel.setFiles(await this.#client.listFiles(), this.#activeFile, this.#canCrudFiles());
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Renamed to ${next}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to rename file', 'error');
    }
  }

  async #deleteFile(path: string): Promise<void> {
    if (!this.#client || !this.#canCrudFiles()) return;
    try {
      if (this.#client.backend === 'vfs') {
        this.#vfs.deleteFile(path);
      } else {
        await this.#client.deleteFile!(path);
      }
      const files = await this.#client.listFiles();
      if (this.#activeFile === path) {
        this.#activeFile = this.#client.backend === 'vfs' ? this.#vfs.entryFile : (files[0]?.path ?? 'index.html');
        this.#selectedNode = null;
        this.#stage.clearSelection();
        this.#treePanel.setSelectedId(null);
        this.#inspector.setNode(null);
        this.#refreshPreview(false);
      }
      this.#treePanel.setFiles(files, this.#activeFile, this.#canCrudFiles());
      void this.#syncCodeDrawer();
      this.#updateStatus();
      showToast(`Deleted ${path}`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete file', 'error');
    }
  }

  async #collectWorkspaceFiles(): Promise<Record<string, string>> {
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

  async #insertBlockInto(parentId: string, block: { label: string; html: string; jsx: string }): Promise<void> {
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
      showToast(result?.skippedReason === 'root-element' ? `Cannot duplicate root <${tag}>` : `Could not duplicate <${tag}>`, 'error');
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
      showToast(result?.skippedReason === 'root-element' ? `Cannot delete root <${tag}>` : `Could not delete <${tag}>`, 'error');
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
    this.#diffFullView.replaceChildren();
    const inner = document.createElement('div');
    inner.className = 'mi-full-view-inner';

    const eyebrow = document.createElement('span');
    eyebrow.className = 'mi-home-eyebrow';
    eyebrow.textContent = 'Audit Trail';

    const title = document.createElement('h1');
    title.className = 'mi-home-title';
    title.style.fontSize = '24px';
    title.style.marginTop = '4px';
    title.textContent = 'Latest Source Diff';

    const sub = document.createElement('p');
    sub.className = 'mi-home-subtitle';
    sub.textContent = 'Every visual edit applies a reversible range-based patch directly to real source code.';

    const pre = document.createElement('pre');
    pre.className = 'mi-diff-pre';
    pre.style.marginTop = '14px';
    pre.textContent = this.#latestDiff || 'No source patches recorded yet. Edit an element in the Editor view.';

    inner.append(eyebrow, title, sub, pre);
    this.#diffFullView.append(inner);
  }

  openPalette(): void {
    const cmds = (): PaletteCommand[] => [
      { id: 'home', label: 'Go to Home', group: 'View', run: () => this.navigate('home') },
      { id: 'editor', label: 'Go to Editor', group: 'View', run: () => this.navigate('editor') },
      { id: 'diff', label: 'View Latest Diff', group: 'View', run: () => this.navigate('diff') },
      { id: 'new-html', label: 'New HTML + Tailwind Hero', group: 'Builder', run: () => this.#guardSwitch(() => this.startVfsTemplate('html-hero')) },
      { id: 'new-react', label: 'New React + Tailwind Card', group: 'Builder', run: () => this.#guardSwitch(() => this.startVfsTemplate('react-card')) },
      { id: 'open-folder', label: 'Open Local Folder (Zero CLI)', group: 'Workspace', run: () => void this.#openLocalFolder() },
      { id: 'attach', label: 'Attach Daemon…', group: 'Workspace', shortcut: 'Ctrl+O', run: () => this.#openConnect('attach') },
      { id: 'shuffle', label: 'Style Shuffle (Curated Deck)', group: 'Design', shortcut: 'R', run: () => void this.#shuffleStyle(this.#header.getShuffleLocks()) },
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
      { id: 'ai-wizard', label: 'Open AI & MCP Studio', group: 'AI Bridge', run: () => void this.#openAiStudio('mcp') },
      { id: 'ai-byok', label: 'Open BYOK Assistant (Diff Preview)', group: 'AI Bridge', run: () => void this.#openAiStudio('byok') },
      { id: 'ai', label: 'Copy AI Context', group: 'AI Bridge', shortcut: 'Ctrl+Shift+C', run: () => void this.#copyAiContext() },
      { id: 'save-snap', label: 'Save Snapshot to Library', group: 'Workspace', run: () => void this.#saveCurrentProjectSnapshot() },
      { id: 'dl', label: 'Download Active File', group: 'Export', shortcut: 'Ctrl+S', run: () => void this.#downloadActiveFile() },
      { id: 'zip', label: 'Export Project ZIP…', group: 'Export', run: () => this.#openExportModal() },
    ];
    void import('./command-palette.js').then(({ openCommandPalette }) => openCommandPalette(cmds));
  }

  #handleShortcut(
    e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; preventDefault?: () => void },
    typing: boolean,
  ): void {
    const mod = e.ctrlKey || e.metaKey;
    const lower = e.key.toLowerCase();

    if (e.key === 'Escape') {
      const openPopups = document.querySelectorAll('.mi-menu-popup:not([hidden])');
      if (openPopups.length > 0) {
        openPopups.forEach((el) => { (el as HTMLElement).hidden = true; });
        document.querySelectorAll('[aria-expanded="true"]').forEach((el) => el.setAttribute('aria-expanded', 'false'));
        return;
      }
      if (!typing && this.#route === 'editor') {
        if (this.#stage.mode !== 'select') this.#setToolMode('select');
        else if (this.#selectedNode) {
          this.#selectedNode = null;
          this.#stage.clearSelection();
          this.#treePanel.setSelectedId(null);
          this.#inspector.setNode(null);
          this.#updateStatus();
        }
      }
      return;
    }

    if (mod && lower === 'k') { e.preventDefault?.(); this.openPalette(); return; }
    if (mod && lower === 'o') { e.preventDefault?.(); this.#openConnect('attach'); return; }
    if (mod && lower === 's' && !typing) { e.preventDefault?.(); void this.#downloadActiveFile(); return; }
    if (mod && e.shiftKey && lower === 'c') { e.preventDefault?.(); void this.#copyAiContext(); return; }
    if (mod && e.shiftKey && lower === 'e') { e.preventDefault?.(); this.#openExportModal(); return; }
    if (mod && e.shiftKey && lower === 'a') { e.preventDefault?.(); this.navigate('editor'); this.#inspector.setTab('audit'); this.#stage.requestAudit(); return; }
    if (mod && e.shiftKey && lower === 'm') { e.preventDefault?.(); this.navigate('editor'); this.#inspector.setTab('motion'); return; }
    if (mod && e.key === '\\') { e.preventDefault?.(); this.toggleLayersDock(); return; }
    if (mod && e.key === '`') { e.preventDefault?.(); this.#codeDrawer.toggle(); return; }
    if (typing) return;

    if (mod && lower === 'z' && !e.shiftKey) { e.preventDefault?.(); void this.#undo(); return; }
    if (mod && ((e.shiftKey && lower === 'z') || lower === 'y')) { e.preventDefault?.(); void this.#redo(); return; }
    if (this.#route !== 'editor') return;

    if (mod && lower === 'd') { e.preventDefault?.(); void this.#duplicateSelected(); return; }
    if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault?.(); this.#stage.setZoom(this.#stage.zoom + 0.1); this.#updateStatus(); return; }
    if (mod && e.key === '-') { e.preventDefault?.(); this.#stage.setZoom(this.#stage.zoom - 0.1); this.#updateStatus(); return; }
    if (mod && e.key === '0') { e.preventDefault?.(); this.#stage.setZoom(1); this.#updateStatus(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.#selectedNode) {
      e.preventDefault?.();
      void this.#deleteSelected();
      return;
    }
    if (e.key === '?') { this.navigate('shortcuts'); return; }
    if (lower === 'v') this.#setToolMode('select');
    else if (lower === 'i') this.#setToolMode('insert');
    else if (lower === 'p') this.#setToolMode('preview');
    else if (lower === 'r' && !mod && !e.altKey) void this.#shuffleStyle(this.#header.getShuffleLocks());
    else if (e.altKey && e.key === '1') this.#setViewport('mobile');
    else if (e.altKey && e.key === '2') this.#setViewport('tablet');
    else if (e.altKey && e.key === '3') this.#setViewport('desktop');
    else if (e.altKey && e.key === '4') this.#setViewport('full');
    else if (e.shiftKey && e.key === '0') { this.#stage.setZoom(1); this.#updateStatus(); }
  }

  #bindGlobalShortcuts(): void {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = Boolean(target && (
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        (target.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button)$/i.test((target as HTMLInputElement).type))
      ));
      this.#handleShortcut(e, typing);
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
          : snap.backend === 'fs-access'
            ? 'Local Folder (Web)'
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
