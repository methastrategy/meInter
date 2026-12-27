import { describe, expect, it } from 'vitest';
import {
  inlineLocalHtmlAssets,
  MAX_INLINE_ASSET_BYTES,
  resolveSafeWorkspacePath,
} from '../src/code-engine/static-inliner.js';

describe('static-inliner', () => {
  it('resolves safe relative paths and blocks traversal, absolute URLs, and unsafe schemes', () => {
    expect(resolveSafeWorkspacePath('index.html', './styles/main.css')).toBe('styles/main.css');
    expect(resolveSafeWorkspacePath('pages/about.html', '../assets/logo.png?v=2')).toBe('assets/logo.png');

    expect(resolveSafeWorkspacePath('index.html', '../etc/passwd')).toBeNull();
    expect(resolveSafeWorkspacePath('pages/about.html', '../../secret.css')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', '/etc/passwd')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', 'C:\\Windows\\system.ini')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', 'https://cdn.example.com/app.css')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', '//cdn.example.com/app.css')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', 'javascript:alert(1)')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', 'data:image/png;base64,AAAA')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', 'file:///tmp/a.css')).toBeNull();
    expect(resolveSafeWorkspacePath('index.html', '%2e%2e/secret.css')).toBeNull();
  });

  it('inlines relative stylesheet, img src, and CSS url(...) without $ expansion bugs', async () => {
    const html = `<!doctype html>
<html>
<head>
  <link rel="stylesheet" href="./styles/app.css" />
  <link rel="stylesheet" href="../outside.css" />
  <link rel="stylesheet" href="https://cdn.example.com/remote.css" />
</head>
<body>
  <img src="./assets/logo.png" alt="Logo" />
  <img src="javascript:alert(1)" alt="Bad" />
  <img src="data:image/png;base64,KEEP" alt="Existing" />
</body>
</html>`;

    const result = await inlineLocalHtmlAssets({
      html,
      entryFile: 'index.html',
      readText: (path) => {
        if (path === 'styles/app.css') {
          return '.hero{content:"$& $1 $$";background:url("../assets/bg.png")} /* </style> */';
        }
        return null;
      },
      readDataUrl: (path) => {
        if (path === 'assets/logo.png') {
          return { dataUrl: 'data:image/png;base64,TE9HTw==', size: 4 };
        }
        if (path === 'assets/bg.png') {
          return { dataUrl: 'data:image/png;base64,QkckJiQx', size: 6 };
        }
        return null;
      },
    });

    expect(result.inlinedCss).toEqual(['styles/app.css']);
    expect(result.inlinedAssets).toContain('assets/logo.png');
    expect(result.inlinedAssets).toContain('assets/bg.png');
    expect(result.html).toContain('<style data-meinter-inlined="styles/app.css">');
    expect(result.html).toContain('content:"$& $1 $$"');
    expect(result.html).toContain('<\\/style>');
    expect(result.html).toContain('url("data:image/png;base64,QkckJiQx")');
    expect(result.html).toContain('src="data:image/png;base64,TE9HTw=="');
    expect(result.html).toContain('src="data:image/png;base64,KEEP"');
    expect(result.html).toContain('https://cdn.example.com/remote.css');
    expect(result.skipped.some((s) => s.ref === '../outside.css' && s.reason === 'blocked')).toBe(true);
    expect(result.skipped.some((s) => s.ref === 'javascript:alert(1)' && s.reason === 'blocked')).toBe(true);
    expect(result.capped).toBe(false);
  });

  it('enforces per-asset (4 MB) and total (16 MB) size caps cleanly', async () => {
    const html = `<html><body><img src="./big.png"><img src="./a.png"><img src="./b.png"></body></html>`;
    const overAsset = await inlineLocalHtmlAssets({
      html,
      entryFile: 'index.html',
      readText: () => null,
      readDataUrl: (path) => {
        if (path === 'big.png') return { dataUrl: 'data:image/png;base64,AAAA', size: MAX_INLINE_ASSET_BYTES + 1 };
        if (path === 'a.png') return { dataUrl: 'data:image/png;base64,BBBB', size: 4 };
        if (path === 'b.png') return { dataUrl: 'data:image/png;base64,CCCC', size: 4 };
        return null;
      },
    });
    expect(overAsset.capped).toBe(true);
    expect(overAsset.skipped).toContainEqual({ ref: './big.png', reason: 'size-cap' });
    expect(overAsset.inlinedAssets).toEqual(['b.png', 'a.png']);

    const overTotal = await inlineLocalHtmlAssets({
      html,
      entryFile: 'index.html',
      readText: () => null,
      maxAssetBytes: 100,
      maxTotalBytes: 120,
      readDataUrl: (path) => {
        if (path === 'a.png' || path === 'b.png') {
          return { dataUrl: 'data:image/png;base64,AAAA', size: 80 };
        }
        return null;
      },
    });
    expect(overTotal.capped).toBe(true);
    expect(overTotal.skipped.some((s) => s.reason === 'total-cap')).toBe(true);
  });

  it('blocks malformed or injectable data: URIs returned by readDataUrl', async () => {
    const html = '<html><body><img src="./evil.svg"><img src="./quote.png"></body></html>';
    const res = await inlineLocalHtmlAssets({
      html,
      entryFile: 'index.html',
      readText: () => null,
      readDataUrl: (path) => {
        if (path === 'evil.svg') {
          return { dataUrl: 'data:image/svg+xml,<svg onload=alert(1)>', size: 32 };
        }
        if (path === 'quote.png') {
          return { dataUrl: 'data:image/png;base64,AAAA"onerror="alert(1)', size: 24 };
        }
        return null;
      },
    });
    expect(res.inlinedAssets).toHaveLength(0);
    expect(res.skipped).toContainEqual({ ref: './evil.svg', reason: 'blocked' });
    expect(res.skipped).toContainEqual({ ref: './quote.png', reason: 'blocked' });
    expect(res.html).not.toContain('onload=alert(1)');
    expect(res.html).not.toContain('onerror=');
  });
});
