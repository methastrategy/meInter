/**
 * Asset Manager (v2.4.0) — pure filename/SVG/file validators + compact safe DOM panel.
 *
 * Security invariants:
 * - Allowed extensions: .png, .jpg, .jpeg, .webp, .svg, .gif (<= 2 MB per asset).
 * - SVG sanitization strips <script>, <foreignObject>, on*= handlers, and dangerous URIs.
 * - Zero raw innerHTML sinks — strictly createElement / textContent / replaceChildren.
 */

export const MAX_ASSET_BYTES = 2 * 1024 * 1024;
export const ALLOWED_ASSET_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'] as const;

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
};

const ALLOWED_MIMES = new Set(Object.values(EXT_TO_MIME));

export interface AssetItem {
  name: string;
  path: string;
  mime: string;
  dataUrl: string;
  size: number;
}

export interface AssetValidationInput {
  name: string;
  mime?: string;
  size: number;
}

export type AssetValidationResult =
  | { ok: true; sanitizedName: string; ext: string; mime: string }
  | { ok: false; error: string };

export interface AssetUploadPayload {
  name: string;
  path: string;
  mime: string;
  dataUrl: string;
  size: number;
}

export interface AssetManagerCallbacks {
  onUpload: (asset: AssetUploadPayload) => void | Promise<void>;
  onCopyPath?: (relativePath: string) => void;
  onInsertImage?: (asset: AssetItem) => void;
  onDelete?: (asset: AssetItem) => void;
  onError?: (message: string) => void;
}

function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) return '';
  return filename.slice(dot).toLowerCase();
}

/**
 * Normalizes an arbitrary filename into a safe, flat asset filename (no directories, no traversal).
 */
export function sanitizeAssetFilename(name: string): string {
  const base = name.replace(/[\0\r\n]/g, '').split(/[\\/]/).pop() ?? '';
  const trimmed = base.trim();
  if (!trimmed) return 'asset';

  const ext = getFileExtension(trimmed);
  const rawStem = ext ? trimmed.slice(0, -ext.length) : trimmed;
  const cleanStem = rawStem
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 64);

  const safeStem = cleanStem || 'asset';
  const cleanExt = ext.replace(/[^a-z0-9.]/g, '');
  return cleanExt ? `${safeStem}${cleanExt}` : safeStem;
}

/**
 * Validates file name, extension, MIME type, and byte size (<= 2 MB).
 */
export function validateAssetFile(file: AssetValidationInput): AssetValidationResult {
  const rawBase = file.name.replace(/[\0\r\n]/g, '').split(/[\\/]/).pop()?.trim() ?? '';
  if (!rawBase) {
    return { ok: false, error: 'Asset filename is empty.' };
  }

  const sanitizedName = sanitizeAssetFilename(rawBase);
  const ext = getFileExtension(sanitizedName);
  const expectedMime = EXT_TO_MIME[ext];
  if (!expectedMime) {
    return {
      ok: false,
      error: `Unsupported asset type "${ext || '(none)'}". Allowed: ${ALLOWED_ASSET_EXTENSIONS.join(', ')}.`,
    };
  }

  const providedMime = (file.mime ?? '').trim().toLowerCase();
  if (providedMime && !ALLOWED_MIMES.has(providedMime)) {
    return { ok: false, error: `Unsupported MIME type "${providedMime}".` };
  }
  // Guard against mismatched SVG/raster claims when MIME is explicitly given.
  if (providedMime && providedMime !== expectedMime && !(ext === '.jpg' && providedMime === 'image/jpeg')) {
    return { ok: false, error: `MIME type "${providedMime}" does not match extension "${ext}".` };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Asset file is empty.' };
  }
  if (file.size > MAX_ASSET_BYTES) {
    return {
      ok: false,
      error: `Asset exceeds 2 MB limit (${Math.ceil(file.size / 1024)} KB).`,
    };
  }

  return { ok: true, sanitizedName, ext, mime: expectedMime };
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function isDangerousUri(value: string): boolean {
  const decoded = decodeBasicEntities(value).replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
  return (
    decoded.startsWith('javascript:') ||
    decoded.startsWith('vbscript:') ||
    decoded.startsWith('data:text/html') ||
    decoded.startsWith('data:application/xhtml')
  );
}

/**
 * Strips executable markup, event handlers, and dangerous URIs from SVG source.
 * Safe to run identically in Node.js (tests) and Browser runtimes.
 */
export function sanitizeSvgContent(svg: string): string {
  let out = svg.replace(/\0/g, '');

  // Remove DOCTYPE / ENTITY declarations and processing instructions (except optional <?xml ...?>)
  out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  out = out.replace(/<!ENTITY[\s\S]*?>/gi, '');
  out = out.replace(/<\?(?!xml\b)[\s\S]*?\?>/gi, '');

  const dangerousPaired = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'link', 'meta', 'base'];
  const dangerousVoid = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'link', 'meta', 'base'];

  // Bounded fixed-point loop to neutralize nested tag obfuscation like <scr<script>ipt>
  for (let pass = 0; pass < 4; pass++) {
    const prev = out;
    for (const tag of dangerousPaired) {
      const pairedRe = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      out = out.replace(pairedRe, '');
    }
    for (const tag of dangerousVoid) {
      const openOrSelfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
      const closeRe = new RegExp(`<\\/${tag}\\s*>`, 'gi');
      out = out.replace(openOrSelfRe, '');
      out = out.replace(closeRe, '');
    }

    // Neutralize dangerous constructs inside <style> blocks
    out = out.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (_, attrs: string, css: string) => {
      const cleanedCss = css
        .replace(/@import[^;]*;?/gi, '')
        .replace(/expression\s*\([^)]*\)/gi, '')
        .replace(/url\s*\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (full, _q: string, target: string) =>
          isDangerousUri(target) ? 'none' : full,
        );
      return `<style${attrs}>${cleanedCss}</style>`;
    });

    // Strip all on*= event handlers and dangerous URI attributes
    out = out.replace(
      /\s+([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g,
      (full, attrName: string, dq: string | undefined, sq: string | undefined, uq: string | undefined) => {
        const lowerAttr = attrName.toLowerCase();
        if (lowerAttr.startsWith('on')) return '';
        const value = dq ?? sq ?? uq ?? '';
        if (
          lowerAttr === 'href' ||
          lowerAttr === 'xlink:href' ||
          lowerAttr === 'src' ||
          lowerAttr === 'action' ||
          lowerAttr === 'formaction'
        ) {
          if (isDangerousUri(value)) return '';
        }
        if (lowerAttr === 'style') {
          const safeStyle = value
            .replace(/expression\s*\([^)]*\)/gi, '')
            .replace(/url\s*\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (m, _q: string, target: string) =>
              isDangerousUri(target) ? 'none' : m,
            );
          if (isDangerousUri(safeStyle)) return '';
          if (safeStyle !== value) return ` ${attrName}="${safeStyle.replace(/"/g, '&quot;')}"`;
        }
        return full;
      },
    );

    if (out === prev) break;
  }

  return out.trim();
}

function isSafePreviewDataUrl(dataUrl: string): boolean {
  const lower = dataUrl.trim().toLowerCase();
  return (
    lower.startsWith('data:image/png;') ||
    lower.startsWith('data:image/jpeg;') ||
    lower.startsWith('data:image/webp;') ||
    lower.startsWith('data:image/gif;') ||
    lower.startsWith('data:image/svg+xml;')
  );
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read asset data URL.'));
    };
    reader.onerror = () => reject(new Error('Failed to read asset file.'));
    reader.readAsDataURL(file);
  });
}

function encodeSvgDataUrl(sanitizedSvg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizedSvg)}`;
}

/**
 * Compact Asset Manager panel for drag-and-drop uploads, safe thumbnails,
 * copy relative path (`./assets/...`), insert `<img>`, and delete actions.
 */
export class AssetManagerPanel {
  readonly element = document.createElement('div');
  readonly #dropZone = document.createElement('div');
  readonly #fileInput = document.createElement('input');
  readonly #statusEl = document.createElement('p');
  readonly #gridEl = document.createElement('div');
  readonly #callbacks: AssetManagerCallbacks;

  #assets: AssetItem[] = [];

  constructor(callbacks: AssetManagerCallbacks) {
    this.#callbacks = callbacks;
    this.element.className = 'mi-asset-panel';

    this.#dropZone.className = 'mi-asset-dropzone';
    this.#dropZone.tabIndex = 0;
    this.#dropZone.setAttribute('role', 'button');
    this.#dropZone.setAttribute('aria-label', 'Upload image or SVG assets');

    const title = document.createElement('strong');
    title.textContent = 'Drop images / SVGs';
    const sub = document.createElement('span');
    sub.className = 'mi-asset-hint';
    sub.textContent = 'PNG, JPG, WebP, SVG, GIF · max 2 MB';
    this.#dropZone.append(title, sub);

    this.#fileInput.type = 'file';
    this.#fileInput.multiple = true;
    this.#fileInput.accept = ALLOWED_ASSET_EXTENSIONS.join(',');
    this.#fileInput.hidden = true;

    this.#statusEl.className = 'mi-asset-status';
    this.#statusEl.setAttribute('role', 'status');
    this.#statusEl.hidden = true;

    this.#gridEl.className = 'mi-asset-grid';

    this.#bindEvents();
    this.element.append(this.#dropZone, this.#fileInput, this.#statusEl, this.#gridEl);
    this.#render();
  }

  setAssets(assets: AssetItem[]): void {
    this.#assets = [...assets];
    this.#render();
  }

  #setStatus(message: string, isError = false): void {
    this.#statusEl.textContent = message;
    this.#statusEl.classList.toggle('is-error', isError);
    this.#statusEl.setAttribute('role', isError ? 'alert' : 'status');
    this.#statusEl.hidden = !message;
  }

  #bindEvents(): void {
    this.#dropZone.addEventListener('click', () => this.#fileInput.click());
    this.#dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.#fileInput.click();
      }
    });

    this.#fileInput.addEventListener('change', () => {
      const files = this.#fileInput.files;
      if (files && files.length > 0) {
        void this.#handleFiles(Array.from(files));
      }
      this.#fileInput.value = '';
    });

    this.#dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.#dropZone.classList.add('is-dragover');
    });
    this.#dropZone.addEventListener('dragleave', () => {
      this.#dropZone.classList.remove('is-dragover');
    });
    this.#dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.#dropZone.classList.remove('is-dragover');
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        void this.#handleFiles(Array.from(files));
      }
    });
  }

  async #handleFiles(files: File[]): Promise<void> {
    this.#setStatus('');
    for (const file of files) {
      const check = validateAssetFile({ name: file.name, mime: file.type, size: file.size });
      if (!check.ok) {
        this.#setStatus(check.error, true);
        this.#callbacks.onError?.(check.error);
        continue;
      }

      try {
        let dataUrl: string;
        let finalSize = file.size;
        if (check.ext === '.svg') {
          const rawSvg = await file.text();
          const sanitized = sanitizeSvgContent(rawSvg);
          if (!sanitized || !/<svg\b/i.test(sanitized)) {
            const msg = `SVG "${check.sanitizedName}" does not contain a valid <svg> root after sanitization.`;
            this.#setStatus(msg, true);
            this.#callbacks.onError?.(msg);
            continue;
          }
          dataUrl = encodeSvgDataUrl(sanitized);
          finalSize = new TextEncoder().encode(sanitized).length;
        } else {
          dataUrl = await readFileAsDataUrl(file);
        }

        await this.#callbacks.onUpload({
          name: check.sanitizedName,
          path: `./assets/${check.sanitizedName}`,
          mime: check.mime,
          dataUrl,
          size: finalSize,
        });
        this.#setStatus(`Added ${check.sanitizedName}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Failed to process "${check.sanitizedName}".`;
        this.#setStatus(msg, true);
        this.#callbacks.onError?.(msg);
      }
    }
  }

  #render(): void {
    this.#gridEl.replaceChildren();
    if (this.#assets.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'mi-empty-hint';
      empty.textContent = 'No assets in assets/ yet.';
      this.#gridEl.append(empty);
      return;
    }

    for (const asset of this.#assets) {
      const card = document.createElement('div');
      card.className = 'mi-asset-card';

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'mi-asset-thumb';
      if (isSafePreviewDataUrl(asset.dataUrl)) {
        const img = document.createElement('img');
        img.src = asset.dataUrl;
        img.alt = asset.name;
        img.loading = 'lazy';
        thumbWrap.append(img);
      } else {
        const fallback = document.createElement('span');
        fallback.textContent = 'IMG';
        thumbWrap.append(fallback);
      }

      const meta = document.createElement('div');
      meta.className = 'mi-asset-meta';
      const nameEl = document.createElement('span');
      nameEl.className = 'mi-asset-name';
      nameEl.textContent = asset.name;
      nameEl.title = asset.path;
      const sizeEl = document.createElement('span');
      sizeEl.className = 'mi-asset-size';
      sizeEl.textContent = formatByteSize(asset.size);
      meta.append(nameEl, sizeEl);

      const actions = document.createElement('div');
      actions.className = 'mi-asset-actions';

      const relPath = `./assets/${sanitizeAssetFilename(asset.name)}`;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'mi-mini-btn';
      copyBtn.textContent = 'Copy Path';
      copyBtn.addEventListener('click', () => {
        if (this.#callbacks.onCopyPath) {
          this.#callbacks.onCopyPath(relPath);
        } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(relPath);
        }
        this.#setStatus(`Copied ${relPath}`);
      });

      const insertBtn = document.createElement('button');
      insertBtn.type = 'button';
      insertBtn.className = 'mi-mini-btn';
      insertBtn.textContent = 'Insert <img>';
      insertBtn.addEventListener('click', () => {
        this.#callbacks.onInsertImage?.(asset);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mi-mini-btn is-danger';
      delBtn.textContent = 'Delete';
      delBtn.setAttribute('aria-label', `Delete ${asset.name}`);
      delBtn.addEventListener('click', () => {
        this.#callbacks.onDelete?.(asset);
      });

      actions.append(copyBtn, insertBtn, delBtn);
      card.append(thumbWrap, meta, actions);
      this.#gridEl.append(card);
    }
  }
}
