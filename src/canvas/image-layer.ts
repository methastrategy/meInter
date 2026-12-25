/**
 * Aligned HTML <img> overlay layer for NodeKind::Image (mirrors TextLayer).
 * Keeps raster images sharp at any zoom level with zero WebGPU texture atlas bloat.
 */

import type {
  CameraState,
  ComputedLayout,
  ComputedRect,
  Document as SceneDocument,
  Node,
  NodeId,
} from '../engine/meinter-types.js';

export class ImageLayer {
  readonly element = document.createElement('div');
  #images = new Map<NodeId, HTMLDivElement>();
  #document?: SceneDocument;
  #layout?: ComputedLayout;
  #selectionKey = '';

  constructor() {
    this.element.className = 'meinter-image-layer';
  }

  frame(doc: SceneDocument, layout: ComputedLayout, camera: CameraState, selection: NodeId[] = []): void {
    this.element.style.transform = `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.zoom})`;
    const selectionKey = selection.join('|');
    if (doc === this.#document && layout === this.#layout && selectionKey === this.#selectionKey) return;
    const structuralChange = doc !== this.#document;
    this.#document = doc;
    this.#layout = layout;
    this.#selectionKey = selectionKey;

    const selected = new Set(selection);
    const previous = this.#images;
    const next = new Map<NodeId, HTMLDivElement>();
    const stack = [doc.rootId];

    while (stack.length) {
      const node = doc.nodes[stack.pop()!];
      if (!node) continue;
      stack.push(...node.children.slice().reverse());
      const bounds = layout[node.id];
      if (node.kind !== 'Image' || !bounds) continue;

      const assetUrl = node.image?.assetId ? doc.assets?.[node.image.assetId] : undefined;
      if (!assetUrl) continue;

      let wrapper = previous.get(node.id);
      if (!wrapper) {
        wrapper = document.createElement('div');
        wrapper.className = 'meinter-image-node';
        wrapper.dataset.nodeId = node.id;
        const img = document.createElement('img');
        img.draggable = false;
        wrapper.append(img);
      }

      const imgEl = wrapper.firstElementChild as HTMLImageElement;
      if (imgEl.getAttribute('src') !== assetUrl) imgEl.src = assetUrl;
      imgEl.alt = node.image?.alt ?? node.name;
      imgEl.style.objectFit = node.image?.fit ?? 'cover';

      this.styleNode(wrapper, node, bounds, doc, selected.has(node.id));
      next.set(node.id, wrapper);
      if (structuralChange || !wrapper.isConnected) {
        this.element.append(wrapper);
      }
    }

    for (const [id, el] of previous) {
      if (!next.has(id)) el.remove();
    }
    this.#images = next;
  }

  private styleNode(
    wrapper: HTMLElement,
    node: Node,
    bounds: ComputedRect,
    doc: SceneDocument,
    isSelected: boolean,
  ): void {
    const radius =
      typeof node.radius === 'number'
        ? node.radius
        : node.radius
          ? (doc.tokens.radius[node.radius.$token.replace(/^radius\./, '')] ?? 0)
          : 0;
    const strokeObj =
      node.stroke && typeof node.stroke === 'object' && 'color' in node.stroke
        ? node.stroke
        : node.stroke
          ? { color: node.stroke, width: 1 }
          : null;
    const borderColor = strokeObj
      ? typeof strokeObj.color === 'string'
        ? strokeObj.color
        : (doc.tokens.color[strokeObj.color.$token.replace(/^color\./, '')] ?? 'transparent')
      : 'transparent';
    const borderWidth = strokeObj
      ? typeof strokeObj.width === 'number'
        ? strokeObj.width
        : (doc.tokens.spacing[strokeObj.width.$token.replace(/^spacing\./, '')] ?? 1)
      : 0;

    wrapper.classList.toggle('is-selected', isSelected);
    Object.assign(wrapper.style, {
      left: `${bounds.x}px`,
      top: `${bounds.y}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
      borderRadius: `${radius}px`,
      border: borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : 'none',
    });
  }
}
