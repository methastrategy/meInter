/**
 * Left Dock Panel: live DOM/Component Tree (with drag-to-reorder),
 * Insert Block Palette, and Multi-Page Workspace Files manager + Export ZIP.
 */

import { BLOCK_PALETTE, type BlockPaletteItem } from '../code-engine/templates.js';
import type { DomTreeNode, WorkspaceFileEntry } from '../code-engine/types.js';

export type LeftDockTab = 'layers' | 'insert' | 'files';

export interface TreePanelCallbacks {
  onSelectNode: (id: string) => void;
  onReorderNode: (dragId: string, targetId: string, position: 'before' | 'after') => void;
  onInsertBlock: (block: BlockPaletteItem) => void;
  onOpenFile: (path: string) => void;
  onCreatePage: (name: string) => void;
  onRenameFile: (oldPath: string, newName: string) => void;
  onDeleteFile: (path: string) => void;
  onExportZip: () => void;
}

const PROTECTED_TAGS = new Set(['html', 'head', 'body']);

export class TreePanel {
  readonly element = document.createElement('div');
  readonly #tabsEl = document.createElement('div');
  readonly #bodyEl = document.createElement('div');
  readonly #callbacks: TreePanelCallbacks;

  #tab: LeftDockTab = 'layers';
  #tree: DomTreeNode[] = [];
  #files: WorkspaceFileEntry[] = [];
  #selectedId: string | null = null;
  #activeFile = '';
  #isVfs = true;
  #pendingBlockId: string = BLOCK_PALETTE[0].id;
  #draggingId: string | null = null;
  #creatingPage = false;
  #renamingFile: string | null = null;

  constructor(callbacks: TreePanelCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-ed-panel';

    this.#tabsEl.className = 'mi-ed-tabs';
    for (const key of ['layers', 'insert', 'files'] as const) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mi-ed-tab';
      btn.dataset.tab = key;
      btn.textContent = key === 'layers' ? 'Layers' : key === 'insert' ? 'Insert' : 'Files';
      btn.addEventListener('click', () => this.setTab(key));
      this.#tabsEl.append(btn);
    }

    this.#bodyEl.className = 'mi-ed-body';
    this.element.append(this.#tabsEl, this.#bodyEl);
    this.#render();
  }

  get activeBlock(): BlockPaletteItem {
    return BLOCK_PALETTE.find((b) => b.id === this.#pendingBlockId) ?? BLOCK_PALETTE[0];
  }

  setTab(tab: LeftDockTab): void {
    this.#tab = tab;
    this.#creatingPage = false;
    this.#renamingFile = null;
    this.#render();
  }

  setTree(tree: DomTreeNode[]): void {
    this.#tree = tree;
    if (this.#tab === 'layers') this.#render();
  }

  setFiles(files: WorkspaceFileEntry[], activeFile: string, isVfs = true): void {
    this.#files = files;
    this.#activeFile = activeFile;
    this.#isVfs = isVfs;
    if (this.#tab === 'files') this.#render();
  }

  setSelectedId(id: string | null): void {
    this.#selectedId = id;
    if (this.#tab === 'layers') this.#render();
  }

  #render(): void {
    for (const btn of this.#tabsEl.querySelectorAll('.mi-ed-tab')) {
      btn.classList.toggle('is-active', (btn as HTMLElement).dataset.tab === this.#tab);
    }
    this.#bodyEl.replaceChildren();

    if (this.#tab === 'layers') {
      if (this.#tree.length === 0) {
        const hint = document.createElement('p');
        hint.className = 'mi-empty-hint';
        hint.textContent = 'No instrumented DOM nodes yet. Open a starter template or attach a repo.';
        this.#bodyEl.append(hint);
        return;
      }
      const frag = document.createDocumentFragment();
      this.#appendTreeNodes(frag, this.#tree, 0);
      this.#bodyEl.append(frag);
      return;
    }

    if (this.#tab === 'insert') {
      const grid = document.createElement('div');
      grid.className = 'mi-palette-grid';
      for (const block of BLOCK_PALETTE) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mi-block-btn';
        const cat = document.createElement('span');
        cat.className = 'mi-block-cat';
        cat.textContent = block.category;
        const lbl = document.createElement('strong');
        lbl.textContent = block.label;
        btn.append(cat, lbl);
        btn.addEventListener('click', () => {
          this.#pendingBlockId = block.id;
          this.#callbacks.onInsertBlock(block);
        });
        grid.append(btn);
      }
      this.#bodyEl.append(grid);
      return;
    }

    this.#renderFilesTab();
  }

  #renderFilesTab(): void {
    if (this.#isVfs) {
      const bar = document.createElement('div');
      bar.className = 'mi-files-toolbar';

      const newBtn = document.createElement('button');
      newBtn.type = 'button';
      newBtn.className = 'mi-btn mi-btn-sm mi-btn-secondary';
      newBtn.textContent = '+ Page';
      newBtn.addEventListener('click', () => {
        this.#creatingPage = !this.#creatingPage;
        this.#renamingFile = null;
        this.#render();
      });

      const zipBtn = document.createElement('button');
      zipBtn.type = 'button';
      zipBtn.className = 'mi-btn mi-btn-sm mi-btn-lime';
      zipBtn.textContent = 'Export ZIP';
      zipBtn.disabled = this.#files.length === 0;
      zipBtn.addEventListener('click', () => this.#callbacks.onExportZip());

      bar.append(newBtn, zipBtn);
      this.#bodyEl.append(bar);

      if (this.#creatingPage) {
        const form = document.createElement('div');
        form.className = 'mi-file-inline-form';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'mi-insp-input';
        inp.placeholder = 'pricing.html';
        inp.setAttribute('aria-label', 'New page filename');
        const submit = () => {
          const val = inp.value.trim();
          if (val) {
            this.#creatingPage = false;
            this.#callbacks.onCreatePage(val);
          }
        };
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          else if (e.key === 'Escape') { this.#creatingPage = false; this.#render(); }
        });
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'mi-btn mi-btn-sm mi-btn-chalk';
        ok.textContent = 'Add';
        ok.addEventListener('click', submit);
        form.append(inp, ok);
        this.#bodyEl.append(form);
        queueMicrotask(() => inp.focus());
      }
    }

    if (this.#files.length === 0) {
      const hint = document.createElement('p');
      hint.className = 'mi-empty-hint';
      hint.textContent = 'No files loaded.';
      this.#bodyEl.append(hint);
      return;
    }

    for (const file of this.#files) {
      if (this.#renamingFile === file.path) {
        const form = document.createElement('div');
        form.className = 'mi-file-inline-form';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'mi-insp-input';
        inp.value = file.path;
        inp.setAttribute('aria-label', `Rename ${file.path}`);
        const commit = () => {
          const next = inp.value.trim();
          this.#renamingFile = null;
          if (next && next !== file.path) this.#callbacks.onRenameFile(file.path, next);
          else this.#render();
        };
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape') { this.#renamingFile = null; this.#render(); }
        });
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'mi-btn mi-btn-sm mi-btn-chalk';
        ok.textContent = 'Save';
        ok.addEventListener('click', commit);
        form.append(inp, ok);
        this.#bodyEl.append(form);
        queueMicrotask(() => inp.focus());
        continue;
      }

      const row = document.createElement('div');
      row.className = `mi-file-row${file.path === this.#activeFile ? ' is-selected' : ''}`;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'mi-file-open';
      const label = document.createElement('span');
      label.className = 'mi-tree-tag';
      label.textContent = file.path;
      openBtn.append(label);
      openBtn.addEventListener('click', () => this.#callbacks.onOpenFile(file.path));
      row.append(openBtn);

      if (this.#isVfs) {
        const acts = document.createElement('div');
        acts.className = 'mi-file-actions';

        const renBtn = document.createElement('button');
        renBtn.type = 'button';
        renBtn.className = 'mi-file-act-btn';
        renBtn.textContent = 'Ren';
        renBtn.title = `Rename ${file.path}`;
        renBtn.setAttribute('aria-label', `Rename ${file.path}`);
        renBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.#renamingFile = file.path;
          this.#creatingPage = false;
          this.#render();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mi-file-act-btn is-danger';
        delBtn.textContent = '×';
        delBtn.title = `Delete ${file.path}`;
        delBtn.setAttribute('aria-label', `Delete ${file.path}`);
        delBtn.disabled = this.#files.length <= 1;
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.#callbacks.onDeleteFile(file.path);
        });

        acts.append(renBtn, delBtn);
        row.append(acts);
      }

      this.#bodyEl.append(row);
    }
  }

  #appendTreeNodes(parent: DocumentFragment, nodes: DomTreeNode[], depth: number): void {
    for (const node of nodes) {
      const canDrag = !PROTECTED_TAGS.has(node.tag);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `mi-tree-row${node.id === this.#selectedId ? ' is-selected' : ''}`;
      row.style.paddingLeft = `${6 + depth * 12}px`;
      row.title = canDrag
        ? `${node.loc.file}:${node.loc.line}:${node.loc.col} — drag to reorder`
        : `${node.loc.file}:${node.loc.line}:${node.loc.col}`;

      const tagSpan = document.createElement('span');
      tagSpan.className = 'mi-tree-tag';
      tagSpan.textContent = node.label;
      row.append(tagSpan);

      if (node.classMode === 'dynamic-readonly') {
        const lock = document.createElement('span');
        lock.className = 'mi-tree-lock';
        lock.textContent = 'dyn';
        row.append(lock);
      }

      row.addEventListener('click', () => this.#callbacks.onSelectNode(node.id));

      if (canDrag) {
        row.draggable = true;
        row.addEventListener('dragstart', (e) => {
          this.#draggingId = node.id;
          row.classList.add('is-dragging');
          e.dataTransfer?.setData('text/plain', node.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          this.#draggingId = null;
          row.classList.remove('is-dragging');
          this.#clearDropIndicators();
        });
        row.addEventListener('dragover', (e) => {
          if (!this.#draggingId || this.#draggingId === node.id) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          const rect = row.getBoundingClientRect();
          const before = e.clientY < rect.top + rect.height / 2;
          this.#clearDropIndicators();
          row.classList.add(before ? 'is-drop-before' : 'is-drop-after');
        });
        row.addEventListener('dragleave', () => {
          row.classList.remove('is-drop-before', 'is-drop-after');
        });
        row.addEventListener('drop', (e) => {
          const dragId = this.#draggingId ?? e.dataTransfer?.getData('text/plain');
          this.#clearDropIndicators();
          if (!dragId || dragId === node.id) return;
          e.preventDefault();
          const rect = row.getBoundingClientRect();
          const position: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          this.#draggingId = null;
          this.#callbacks.onReorderNode(dragId, node.id, position);
        });
      }

      parent.append(row);
      if (node.children.length > 0) this.#appendTreeNodes(parent, node.children, depth + 1);
    }
  }

  #clearDropIndicators(): void {
    this.#bodyEl.querySelectorAll('.is-drop-before, .is-drop-after').forEach((el) => {
      el.classList.remove('is-drop-before', 'is-drop-after');
    });
  }
}
