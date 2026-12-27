/**
 * Zero-dependency PKZIP archive builder (STORE method, IEEE CRC-32, UTF-8 filenames).
 * Works identically in browsers and Node.js without pulling heavy compression libraries.
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { dosTime, dosDate };
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Packages a flat map of relative paths -> file content into a valid `.zip` byte array.
 */
export function createZipArchive(
  files: Record<string, string | Uint8Array>,
  timestamp = new Date(),
): Uint8Array {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = dosDateTime(timestamp);
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b));
  for (const [rawPath, content] of entries) {
    const cleanPath = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanPath) continue;
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = typeof content === 'string' ? encoder.encode(content) : content;
    const sum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // STORE compression
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk
    cv.setUint16(36, 0, true); // internal attr
    cv.setUint32(38, 0, true); // external attr
    cv.setUint32(42, offset, true); // local header offset
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDir = concatBytes(centralParts);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDir.length, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return concatBytes([...localParts, centralDir, eocd]);
}

const TAILWIND_BROWSER_CDN = '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>';
const TAILWIND_OFFLINE_PATH = 'assets/tailwind-v4.js';
const TAILWIND_OFFLINE_SCRIPT = `<script src="./${TAILWIND_OFFLINE_PATH}"></script>`;

export type ExportMode = 'offline' | 'cdn' | 'vite-react';

export interface ExportAssetEntry {
  name: string;
  dataUrl?: string;
  bytes?: Uint8Array;
  mime?: string;
}

export interface BuildExportOptions {
  mode: ExportMode;
  tailwindRuntimeScript?: string;
  assets?: ExportAssetEntry[];
  projectName?: string;
}

/**
 * Prepares workspace files for standalone ZIP export without mutating in-memory source.
 * Injects Tailwind v4 browser runtime link into standalone HTML pages that do not already reference it.
 */
export function prepareExportFiles(
  files: Record<string, string>,
  opts: { includeTailwindCdn?: boolean } = { includeTailwindCdn: true },
): Record<string, string> {
  const out: Record<string, string> = {};
  const hasViteConfig = Object.keys(files).some((k) => k === 'package.json' || k.startsWith('vite.config'));
  for (const [path, content] of Object.entries(files)) {
    if (
      opts.includeTailwindCdn &&
      !hasViteConfig &&
      /\.html?$/i.test(path) &&
      !/@tailwindcss\/browser|cdn\.tailwindcss\.com/i.test(content)
    ) {
      if (/<\/head>/i.test(content)) {
        out[path] = content.replace(/<\/head>/i, () => `  ${TAILWIND_BROWSER_CDN}\n</head>`);
      } else {
        out[path] = `${TAILWIND_BROWSER_CDN}\n${content}`;
      }
    } else {
      out[path] = content;
    }
  }
  return out;
}

function safeAssetArchivePath(rawName: string): string | null {
  const normalized = rawName.replace(/[\0\r\n]/g, '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.startsWith('..') || /^[a-zA-Z]:/.test(normalized)) return null;
  const parts = normalized.split('/').filter((seg) => seg && seg !== '.');
  if (parts.length === 0 || parts.some((seg) => seg === '..')) return null;
  // Always keep assets nested under assets/
  if (parts[0] === 'assets' && parts.length > 1) return parts.join('/');
  return `assets/${parts[parts.length - 1]}`;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64Pure(input: string): Uint8Array | null {
  const cleaned = input.replace(/\s+/g, '').replace(/=+$/, '');
  if (!cleaned) return new Uint8Array(0);
  const out = new Uint8Array(Math.floor((cleaned.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let pos = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const val = BASE64_ALPHABET.indexOf(cleaned[i]);
    if (val < 0) return null;
    buffer = (buffer << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[pos++] = (buffer >>> bits) & 0xff;
    }
  }
  return pos === out.length ? out : out.slice(0, pos);
}

function decodeDataUrlToBytes(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma === -1) return null;
  const meta = dataUrl.slice(5, comma).toLowerCase();
  const payload = dataUrl.slice(comma + 1);
  if (meta.endsWith(';base64')) {
    const cleaned = payload.replace(/\s+/g, '');
    if (typeof atob === 'function') {
      try {
        const binary = atob(cleaned);
        const out = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
        return out;
      } catch {
        return null;
      }
    }
    return decodeBase64Pure(cleaned);
  }
  try {
    return new TextEncoder().encode(decodeURIComponent(payload));
  } catch {
    return new TextEncoder().encode(payload);
  }
}

function injectOfflineTailwindScript(html: string): string {
  const cdnScriptRe = /<script\b[^>]*src=["']https?:\/\/(?:cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser[^"']*|cdn\.tailwindcss\.com[^"']*)["'][^>]*>\s*<\/script>/gi;
  if (cdnScriptRe.test(html)) {
    return html.replace(cdnScriptRe, () => TAILWIND_OFFLINE_SCRIPT);
  }
  if (html.includes(TAILWIND_OFFLINE_PATH)) {
    return html;
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, () => `  ${TAILWIND_OFFLINE_SCRIPT}\n</head>`);
  }
  return `${TAILWIND_OFFLINE_SCRIPT}\n${html}`;
}

function sanitizePackageName(rawName?: string): string {
  const slug = (rawName ?? 'meinter-app')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'meinter-app';
}

/**
 * Builds archive entries for all 3 export modes (`offline`, `cdn`, `vite-react`)
 * and packages optional binary/dataUrl assets under `assets/`.
 */
export function buildExportArchiveFiles(
  files: Record<string, string>,
  opts: BuildExportOptions,
): Record<string, string | Uint8Array> {
  const out: Record<string, string | Uint8Array> = {};

  if (opts.mode === 'cdn') {
    Object.assign(out, prepareExportFiles(files, { includeTailwindCdn: true }));
  } else if (opts.mode === 'offline') {
    const hasRuntime = Boolean(opts.tailwindRuntimeScript && opts.tailwindRuntimeScript.trim().length > 0);
    const hasViteConfig = Object.keys(files).some((k) => k === 'package.json' || k.startsWith('vite.config'));
    for (const [filePath, content] of Object.entries(files)) {
      if (hasRuntime && !hasViteConfig && /\.html?$/i.test(filePath)) {
        out[filePath] = injectOfflineTailwindScript(content);
      } else {
        out[filePath] = content;
      }
    }
    if (hasRuntime && opts.tailwindRuntimeScript) {
      out[TAILWIND_OFFLINE_PATH] = opts.tailwindRuntimeScript;
    }
  } else {
    // 'vite-react'
    for (const [filePath, content] of Object.entries(files)) {
      out[filePath] = content;
    }
    const pkgName = sanitizePackageName(opts.projectName);
    if (!('package.json' in out)) {
      out['package.json'] = JSON.stringify(
        {
          name: pkgName,
          private: true,
          version: '0.1.0',
          type: 'module',
          scripts: {
            dev: 'vite',
            build: 'tsc -b && vite build',
            preview: 'vite preview',
          },
          dependencies: {
            react: '^19.0.0',
            'react-dom': '^19.0.0',
          },
          devDependencies: {
            '@tailwindcss/vite': '^4.0.0',
            '@types/react': '^19.0.0',
            '@types/react-dom': '^19.0.0',
            '@vitejs/plugin-react': '^4.3.0',
            tailwindcss: '^4.0.0',
            typescript: '^5.7.0',
            vite: '^6.0.0',
          },
          meinter: {
            note: 'Optional dev-only live visual sync: install @meinter/vite-plugin in devDependencies and enable it only in serve mode.',
          },
        },
        null,
        2,
      );
    }
    if (!('vite.config.ts' in out) && !('vite.config.js' in out)) {
      out['vite.config.ts'] = [
        "import { defineConfig } from 'vite';",
        "import react from '@vitejs/plugin-react';",
        "import tailwindcss from '@tailwindcss/vite';",
        '',
        '// Optional dev-only meInter live instrumentation:',
        "// import { meinterVitePlugin } from '@meinter/vite-plugin';",
        '',
        'export default defineConfig({',
        '  plugins: [react(), tailwindcss()],',
        '});',
        '',
      ].join('\n');
    }
    if (!('tsconfig.json' in out)) {
      out['tsconfig.json'] = JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            lib: ['ES2022', 'DOM', 'DOM.Iterable'],
            module: 'ESNext',
            moduleResolution: 'bundler',
            jsx: 'react-jsx',
            strict: true,
            noEmit: true,
            skipLibCheck: true,
          },
          include: ['src'],
        },
        null,
        2,
      );
    }
  }

  if (opts.assets && opts.assets.length > 0) {
    for (const asset of opts.assets) {
      const archivePath = safeAssetArchivePath(asset.name);
      if (!archivePath) continue;
      if (asset.bytes && asset.bytes.length > 0) {
        out[archivePath] = asset.bytes;
      } else if (asset.dataUrl) {
        const decoded = decodeDataUrlToBytes(asset.dataUrl);
        if (decoded && decoded.length > 0) {
          out[archivePath] = decoded;
        }
      }
    }
  }

  return out;
}
