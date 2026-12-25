import { describe, expect, it } from 'vitest';
import { computeFitCamera, getDocumentPages } from '../src/canvas/canvas-controller.js';
import { buildTemplateDocument } from '../src/canvas/templates.js';

describe('canvas-helpers', () => {
  it('computes centered fit camera with padding and zoom clamping', () => {
    const fit = computeFitCamera({ x: 0, y: 0, width: 1440, height: 900 }, 1000, 700, 50);
    expect(fit.zoom).toBeCloseTo(900 / 1440, 4);
    expect(fit.panX).toBe(50);
    expect(fit.panY).toBeGreaterThan(50);

    const tiny = computeFitCamera({ x: 0, y: 0, width: 10, height: 10 }, 800, 600, 40);
    expect(tiny.zoom).toBe(4);
  });

  it('synthesizes default page metadata for legacy v1.0 documents', () => {
    const doc = buildTemplateDocument('blank');
    delete doc.pages;
    delete doc.activePageId;
    const { pages, activePage } = getDocumentPages(doc);
    expect(pages).toEqual([{ id: 'page-1', name: 'Page 1', rootId: 'root' }]);
    expect(activePage.id).toBe('page-1');
  });
});
