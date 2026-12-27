import { describe, expect, it } from 'vitest';
import {
  buildExportArchiveFiles,
  crc32,
  createZipArchive,
  prepareExportFiles,
} from '../src/code-engine/zip-export.js';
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

  it('builds offline export with bundled tailwind-v4.js, safe $ replacement, and binary assets', () => {
    const runtime = 'console.log("$$&$1"); /* tailwind runtime */';
    const files = buildExportArchiveFiles(
      {
        'index.html': '<head><script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script></head><body>Hi</body>',
      },
      {
        mode: 'offline',
        tailwindRuntimeScript: runtime,
        assets: [
          { name: 'logo.svg', dataUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E' },
          { name: '../traversal.png', bytes: new Uint8Array([1, 2, 3]) },
          { name: 'dot.png', bytes: new Uint8Array([137, 80, 78, 71]) },
        ],
      },
    );

    expect(files['index.html']).toContain('<script src="./assets/tailwind-v4.js"></script>');
    expect(files['index.html']).not.toContain('cdn.jsdelivr.net');
    expect(files['assets/tailwind-v4.js']).toBe(runtime);
    expect(files['assets/logo.svg']).toBeInstanceOf(Uint8Array);
    expect(files['assets/dot.png']).toBeInstanceOf(Uint8Array);
    expect(files['assets/traversal.png']).toBeUndefined();

    // Ensure zip packaging succeeds with mixed string + Uint8Array assets
    const zipBytes = createZipArchive(files);
    const decoded = new TextDecoder().decode(zipBytes);
    expect(decoded).toContain('assets/tailwind-v4.js');
    expect(decoded).toContain('assets/dot.png');
  });

  it('builds vite-react export scaffolding package.json, vite.config.ts, and tsconfig.json when missing', () => {
    const files = buildExportArchiveFiles(
      {
        'src/App.tsx': 'export function App() { return <div>Hi</div>; }',
      },
      {
        mode: 'vite-react',
        projectName: 'My Cool App!',
      },
    );

    expect(files['src/App.tsx']).toContain('export function App');
    expect(typeof files['package.json']).toBe('string');
    const pkg = JSON.parse(files['package.json'] as string);
    expect(pkg.name).toBe('my-cool-app');
    expect(pkg.dependencies.react).toBeTruthy();
    expect(files['vite.config.ts']).toContain('@meinter/vite-plugin');
    expect(files['tsconfig.json']).toContain('"jsx": "react-jsx"');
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
