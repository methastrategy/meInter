import { describe, expect, it } from 'vitest';
import { crc32, createZipArchive, prepareExportFiles } from '../src/code-engine/zip-export.js';
import { computeRedlineGuides } from '../src/editor/canvas-stage.js';

describe('zip-export (zero-dep PKZIP builder)', () => {
  it('computes standard IEEE CRC-32 checksums', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('builds a valid PKZIP archive containing expected local headers, central directory, and EOCD', () => {
    const archive = createZipArchive({
      'index.html': '<!doctype html><html><body>Hi</body></html>',
      'about.html': '<!doctype html><html><body>About</body></html>',
    });
    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
    // Local file header signature
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // EOCD signature at end (22-byte footer with zero comment)
    expect(view.getUint32(archive.byteLength - 22, true)).toBe(0x06054b50);
    // Total entries in EOCD
    expect(view.getUint16(archive.byteLength - 12, true)).toBe(2);
    const decoded = new TextDecoder().decode(archive);
    expect(decoded).toContain('index.html');
    expect(decoded).toContain('about.html');
    expect(decoded).toContain('About');
  });

  it('injects Tailwind v4 browser runtime link only on standalone HTML exports', () => {
    const htmlExport = prepareExportFiles({ 'index.html': '<head><title>T</title></head>' });
    expect(htmlExport['index.html']).toContain('@tailwindcss/browser@4');

    const viteExport = prepareExportFiles({
      'package.json': '{}',
      'index.html': '<head><title>T</title></head>',
    });
    expect(viteExport['index.html']).not.toContain('@tailwindcss/browser@4');
  });
});

describe('Alt+hover redline spacing math', () => {
  it('measures vertical and horizontal gaps between disjoint boxes', () => {
    const guides = computeRedlineGuides(
      { x: 100, y: 100, width: 200, height: 50 },
      { x: 100, y: 174, width: 200, height: 40 },
    );
    expect(guides).toHaveLength(1);
    expect(guides[0].axis).toBe('y');
    expect(guides[0].distance).toBe(24);
  });

  it('measures inner edge insets when one box contains another', () => {
    const guides = computeRedlineGuides(
      { x: 20, y: 30, width: 60, height: 40 },
      { x: 0, y: 0, width: 100, height: 100 },
    );
    const byAxisAndDist = guides.map((g) => `${g.axis}:${g.distance}`).sort();
    expect(byAxisAndDist).toEqual(['x:20', 'x:20', 'y:30', 'y:30']);
  });
});
