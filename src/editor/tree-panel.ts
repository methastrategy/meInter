/**
 * Left Dock Panel: live DOM/Component Tree, Insert Block Palette, and Workspace Files list.
 */

import { BLOCK_PALETTE, type BlockPaletteItem } from '../code-engine/templates.js';
import type { DomTreeNode, WorkspaceFileEntry } from '../code-engine/types.js';

export type LeftDockTab = 'layers' | 'insert' | 'files';

export interface TreePanelCallbacks {
  onSelectNode: (id: string) => void;
  onInsertBlock: (block: BlockPaletteItem) => void;
  onOpenFile: (path: string) => void;
}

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
  #pendingBlockId: string = BLOCK_PALETTE[0].id;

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
    this.#render();
  }

  setTree(tree: DomTreeNode[]): void {
    this.#tree = tree;
    if (this.#tab === 'layers') this.#render();
  }

  setFiles(files: WorkspaceFileEntry[], activeFile: string): void {
    this.#files = files;
    this.#activeFile = activeFile;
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
    this.#bodyEl.innerHTML = '';

    if (this.#tab === 'layers') {
      if (this.#tree.length === 0) {
        this.#bodyEl.innerHTML = `<p class="mi-empty-hint">No instrumented DOM nodes yet.<br/>Open a starter template or attach a repo.</p>`;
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

    if (this.#files.length === 0) {
      this.#bodyEl.innerHTML = `<p class="mi-empty-hint">No files loaded.</p>`;
      return;
    }
    for (const file of this.#files) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `mi-tree-row${file.path === this.#activeFile ? ' is-selected' : ''}`;
      row.innerHTML = `<span class="mi-tree-tag">${escapeHtml(file.path)}</span>`;
      row.addEventListener('click', () => this.#callbacks.onOpenFile(file.path));
      this.#bodyEl.append(row);
    }
  }

  #appendTreeNodes(parent: DocumentFragment, nodes: DomTreeNode[], depth: number): void {
    for (const node of nodes) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `mi-tree-row${node.id === this.#selectedId ? ' is-selected' : ''}`;
      row.style.paddingLeft = `${6 + depth * 12}px`;
      const lock = node.classMode === 'dynamic-readonly' ? `<span class="mi-tree-lock">dyn</span>` : '';
      row.innerHTML = `<span class="mi-tree-tag">${escapeHtml(node.label)}</span>${lock}`;
      row.title = `${node.loc.file}:${node.loc.line}:${node.loc.col}`;
      row.addEventListener('click', () => this.#callbacks.onSelectNode(node.id));
      parent.append(row);
      if (node.children.length > 0) this.#appendTreeNodes(parent, node.children, depth + 1);
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}
