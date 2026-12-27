import { describe, expect, it } from 'vitest';
import {
  MAX_ASSET_BYTES,
  sanitizeAssetFilename,
  sanitizeSvgContent,
  validateAssetFile,
} from '../src/editor/asset-manager.js';

describe('asset-manager pure validators & sanitizers', () => {
  it('sanitizes filenames by stripping traversal paths and unsafe characters', () => {
    expect(sanitizeAssetFilename('../../Hero Banner (Final)!.PNG')).toBe('hero-banner-final.png');
    expect(sanitizeAssetFilename('C:\\temp\\my..logo.svg')).toBe('my-logo.svg');
    expect(sanitizeAssetFilename('   ')).toBe('asset');
  });

  it('validates allowed image extensions, MIME types, and 2 MB cap', () => {
    const okPng = validateAssetFile({ name: 'hero.png', mime: 'image/png', size: 1024 });
    expect(okPng.ok).toBe(true);
    if (okPng.ok) {
      expect(okPng.sanitizedName).toBe('hero.png');
      expect(okPng.mime).toBe('image/png');
    }

    expect(validateAssetFile({ name: 'photo.jpg', mime: 'image/jpeg', size: 512 }).ok).toBe(true);
    expect(validateAssetFile({ name: 'icon.svg', mime: 'image/svg+xml', size: 256 }).ok).toBe(true);
    expect(validateAssetFile({ name: 'anim.gif', mime: 'image/gif', size: 256 }).ok).toBe(true);
    expect(validateAssetFile({ name: 'shot.webp', mime: 'image/webp', size: 256 }).ok).toBe(true);

    // Rejections
    expect(validateAssetFile({ name: 'evil.html', mime: 'text/html', size: 100 }).ok).toBe(false);
    expect(validateAssetFile({ name: 'shell.exe', mime: 'application/octet-stream', size: 100 }).ok).toBe(false);
    expect(validateAssetFile({ name: 'spoof.png', mime: 'image/svg+xml', size: 100 }).ok).toBe(false);
    expect(validateAssetFile({ name: 'empty.png', mime: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateAssetFile({ name: 'huge.png', mime: 'image/png', size: MAX_ASSET_BYTES + 1 }).ok).toBe(false);
  });

  it('strips script tags, foreignObject, event handlers, and dangerous URIs from SVG', () => {
    const dirty = [
      '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">',
      '  <script>alert("xss")</script>',
      '  <scr<script>ipt>alert(2)</script>',
      '  <foreignObject width="100" height="100"><div onclick="evil()">hi</div></foreignObject>',
      '  <a href="javascript:alert(3)"><rect width="10" height="10" onmouseover="bad()" fill="#a3e635"/></a>',
      '  <image xlink:href="&#106;avascript:alert(4)" />',
      '  <a href="data:text/html,<script>alert(5)</script>"><circle cx="5" cy="5" r="4"/></a>',
      '  <style>@import url("https://evil.example/x.css"); rect { fill: #a3e635; }</style>',
      '</svg>',
    ].join('\n');

    const clean = sanitizeSvgContent(dirty);
    expect(clean).toContain('<svg');
    expect(clean).toContain('<rect');
    expect(clean).toContain('fill="#a3e635"');
    expect(clean.toLowerCase()).not.toContain('<!doctype');
    expect(clean.toLowerCase()).not.toContain('<!entity');
    expect(clean.toLowerCase()).not.toContain('<script');
    expect(clean.toLowerCase()).not.toContain('<foreignobject');
    expect(clean.toLowerCase()).not.toContain('onload=');
    expect(clean.toLowerCase()).not.toContain('onclick=');
    expect(clean.toLowerCase()).not.toContain('onmouseover=');
    expect(clean.toLowerCase()).not.toContain('javascript:');
    expect(clean.toLowerCase()).not.toContain('data:text/html');
    expect(clean.toLowerCase()).not.toContain('@import');
  });
});
