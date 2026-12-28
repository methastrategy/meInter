/**
 * Lazy-loaded Theme / Template Live Preview Showroom Modal.
 * Features: responsive viewport switcher (1280 / 768 / 390) with true scaled framing,
 * Prev/Next keyboard browsing (ArrowLeft / ArrowRight), 10-template thumbnail strip,
 * loading/error states, and primary "Use Template" action.
 * Security: sandboxed iframe (`allow-scripts`, no `allow-same-origin`), DOM-only rendering.
 */

import type { LibraryTemplateSpec } from '../code-engine/library-catalog.js';
import { createDeviceFrame, DEVICE_SPECS, getDeviceSpec, type DeviceId } from './device-frame.js';

export type PreviewViewportId = DeviceId;

function withPreviewScrollbar(srcdoc: string, isLight: boolean): string {
  const css = isLight
    ? ':root{color-scheme:light;}::-webkit-scrollbar{width:7px;height:7px;}::-webkit-scrollbar-track{background:#f4f4f5;}::-webkit-scrollbar-thumb{background:#d4d4d8;border-radius:4px;}'
    : ':root{color-scheme:dark;}::-webkit-scrollbar{width:7px;height:7px;}::-webkit-scrollbar-track{background:#09090b;}::-webkit-scrollbar-thumb{background:#383a42;border-radius:4px;}::-webkit-scrollbar-thumb:hover{background:#52525b;}';
  const tag = `<style id="mi-preview-scrollbar">${css}</style>`;
  return /<\/head>/i.test(srcdoc) ? srcdoc.replace(/<\/head>/i, `${tag}</head>`) : `${tag}${srcdoc}`;
}

const ICON_CLOSE =
  '<svg aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg>';
const ICON_PREV =
  '<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>';
const ICON_NEXT =
  '<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';

export interface TemplatePreviewModalOptions {
  templates: readonly LibraryTemplateSpec[];
  initialTemplate: LibraryTemplateSpec;
  buildSrcDoc: (spec: LibraryTemplateSpec) => Promise<string>;
  renderSchematic: (svgString: string) => SVGSVGElement | null;
  onUseTemplate: (spec: LibraryTemplateSpec) => void;
}

export function openTemplatePreviewModal(options: TemplatePreviewModalOptions): { close: () => void } {
  const { templates, buildSrcDoc, renderSchematic, onUseTemplate } = options;
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let currentIdx = Math.max(0, templates.findIndex((t) => t.id === options.initialTemplate.id));
  let viewport: PreviewViewportId = 'desktop';
  let loadSeq = 0;
  let closed = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'mi-modal-backdrop mi-showroom-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const modal = document.createElement('div');
  modal.className = 'mi-modal mi-showroom';

  // --- Header ---
  const header = document.createElement('div');
  header.className = 'mi-showroom-header';

  const headLeft = document.createElement('div');
  headLeft.className = 'mi-showroom-head-left';

  const titleEl = document.createElement('h2');
  titleEl.className = 'mi-showroom-title';

  const catPill = document.createElement('span');
  catPill.className = 'mi-showroom-cat';

  const countEl = document.createElement('span');
  countEl.className = 'mi-showroom-count';

  headLeft.append(titleEl, catPill, countEl);

  const vpGroup = document.createElement('div');
  vpGroup.className = 'mi-showroom-vp-group';
  vpGroup.setAttribute('role', 'group');
  vpGroup.setAttribute('aria-label', 'Preview device');
  const vpBtns = new Map<PreviewViewportId, HTMLButtonElement>();
  for (const spec of DEVICE_SPECS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mi-showroom-vp-btn';
    btn.innerHTML = spec.icon;
    btn.title = `${spec.label} (${spec.width}×${spec.height})`;
    btn.setAttribute('aria-label', `${spec.label} (${spec.width}×${spec.height})`);
    btn.setAttribute('aria-pressed', String(spec.id === viewport));
    btn.addEventListener('click', () => {
      viewport = spec.id;
      syncViewportUi();
      applyFrameScale();
    });
    vpBtns.set(spec.id, btn);
    vpGroup.append(btn);
  }

  const headRight = document.createElement('div');
  headRight.className = 'mi-showroom-head-right';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'mi-btn mi-btn-secondary mi-btn-icon';
  prevBtn.title = 'Previous template (←)';
  prevBtn.setAttribute('aria-label', 'Previous template');
  prevBtn.innerHTML = ICON_PREV;
  prevBtn.addEventListener('click', () => stepTemplate(-1));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'mi-btn mi-btn-secondary mi-btn-icon';
  nextBtn.title = 'Next template (→)';
  nextBtn.setAttribute('aria-label', 'Next template');
  nextBtn.innerHTML = ICON_NEXT;
  nextBtn.addEventListener('click', () => stepTemplate(1));

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mi-btn mi-btn-ghost mi-btn-icon';
  closeBtn.title = 'Close preview (Esc)';
  closeBtn.setAttribute('aria-label', 'Close preview');
  closeBtn.innerHTML = ICON_CLOSE;

  headRight.append(prevBtn, nextBtn, closeBtn);
  header.append(headLeft, vpGroup, headRight);

  // --- Stage ---
  const stage = document.createElement('div');
  stage.className = 'mi-showroom-stage';

  const scaler = document.createElement('div');
  scaler.className = 'mi-showroom-scaler';

  const frame = document.createElement('iframe');
  frame.className = 'mi-showroom-frame';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');

  const statusOverlay = document.createElement('div');
  statusOverlay.className = 'mi-showroom-status';
  statusOverlay.hidden = true;

  scaler.append(frame, statusOverlay);

  const deviceFrame = createDeviceFrame({
    content: scaler,
    initialDevice: viewport,
    theme: 'dark',
    bezelEnabled: true,
    showDesktopChrome: true,
  });

  const readoutEl = document.createElement('div');
  readoutEl.className = 'mi-showroom-readout';

  stage.append(deviceFrame.element, readoutEl);

  // --- Footer (Thumbnail Strip + Actions) ---
  const footer = document.createElement('div');
  footer.className = 'mi-showroom-footer';

  const strip = document.createElement('div');
  strip.className = 'mi-showroom-strip';
  strip.setAttribute('role', 'listbox');
  strip.setAttribute('aria-label', 'Choose template theme');
  const thumbBtns: HTMLButtonElement[] = [];

  templates.forEach((tpl, idx) => {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'mi-showroom-thumb';
    tb.title = tpl.title;
    tb.setAttribute('role', 'option');
    tb.setAttribute('aria-label', tpl.title);
    const svg = renderSchematic(tpl.schematicSvg);
    if (svg) {
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      tb.append(svg);
    }
    const lbl = document.createElement('span');
    lbl.className = 'mi-showroom-thumb-label';
    lbl.textContent = tpl.title;
    tb.append(lbl);
    tb.addEventListener('click', () => {
      if (idx === currentIdx) return;
      currentIdx = idx;
      void renderCurrent();
    });
    thumbBtns.push(tb);
    strip.append(tb);
  });

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'mi-showroom-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'mi-btn mi-btn-secondary';
  cancelBtn.textContent = 'Close';

  const useBtn = document.createElement('button');
  useBtn.type = 'button';
  useBtn.className = 'mi-btn mi-btn-primary';
  useBtn.textContent = 'Use Template';
  useBtn.addEventListener('click', () => {
    const active = templates[currentIdx];
    close();
    if (active) onUseTemplate(active);
  });

  actionsWrap.append(cancelBtn, useBtn);
  footer.append(strip, actionsWrap);

  modal.append(header, stage, footer);
  backdrop.append(modal);
  document.body.append(backdrop);

  const syncViewportUi = () => {
    for (const [id, btn] of vpBtns) {
      const active = id === viewport;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  };

  const applyFrameScale = () => {
    const spec = getDeviceSpec(viewport);
    deviceFrame.setDevice(spec.id);

    const readoutReserve = 24;
    const availW = Math.max(200, stage.clientWidth - 48 - spec.bezelX);
    const availH = Math.max(220, stage.clientHeight - 28 - readoutReserve - spec.bezelY);
    const scaleW = availW / spec.width;
    const scaleH = availH / spec.height;
    const scale = Math.max(0.24, Math.min(1, Math.floor(Math.min(scaleW, scaleH) * 100) / 100));

    const dispW = Math.round(spec.width * scale);
    const dispH = Math.round(spec.height * scale);

    deviceFrame.setContentSize(dispW);
    scaler.style.width = `${dispW}px`;
    scaler.style.height = `${dispH}px`;
    frame.style.width = `${spec.width}px`;
    frame.style.height = `${spec.height}px`;
    frame.style.transform = scale === 1 ? '' : `scale(${scale})`;

    const pct = Math.round(scale * 100);
    readoutEl.textContent = `${spec.label} · ${spec.width} × ${spec.height} · ${pct}%`;
    const activeTpl = templates[currentIdx];
    if (activeTpl) {
      deviceFrame.setChromeText(`meinter://preview/${activeTpl.id}`, `${spec.width}×${spec.height}`);
    }
  };

  const stepTemplate = (delta: number) => {
    if (templates.length <= 1) return;
    currentIdx = (currentIdx + delta + templates.length) % templates.length;
    void renderCurrent();
  };

  const renderCurrent = async () => {
    const tpl = templates[currentIdx];
    if (!tpl) return;
    const seq = ++loadSeq;

    backdrop.setAttribute('aria-label', `${tpl.title} · Live Preview`);
    titleEl.textContent = tpl.title;
    titleEl.title = tpl.subtitle;
    catPill.textContent = tpl.category.toUpperCase();
    countEl.textContent = `${currentIdx + 1} / ${templates.length}`;
    const isLight = tpl.category === 'light';
    deviceFrame.setTheme(isLight ? 'light' : 'dark');
    useBtn.textContent = `Use ${tpl.title}`;
    frame.title = `Preview: ${tpl.title}`;
    frame.style.background = isLight ? '#fafafa' : '#09090b';
    frame.style.colorScheme = isLight ? 'light' : 'dark';

    thumbBtns.forEach((btn, i) => {
      const active = i === currentIdx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
      if (active) btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });

    prevBtn.disabled = templates.length <= 1;
    nextBtn.disabled = templates.length <= 1;

    statusOverlay.textContent = 'Rendering preview…';
    statusOverlay.classList.remove('is-error');
    statusOverlay.hidden = false;

    applyFrameScale();

    try {
      const srcdoc = await buildSrcDoc(tpl);
      if (closed || seq !== loadSeq) return;
      frame.srcdoc = withPreviewScrollbar(srcdoc, tpl.category === 'light');
      statusOverlay.hidden = true;
    } catch (err) {
      if (closed || seq !== loadSeq) return;
      statusOverlay.textContent = err instanceof Error ? err.message : 'Preview failed to render.';
      statusOverlay.classList.add('is-error');
      statusOverlay.hidden = false;
    }
  };

  let resizeRaf = 0;
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          applyFrameScale();
        });
      })
    : null;
  ro?.observe(stage);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepTemplate(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepTemplate(1);
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    ro?.disconnect();
    window.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    previousFocus?.focus?.({ preventScroll: true });
  };

  closeBtn.addEventListener('click', close);
  cancelBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  window.addEventListener('keydown', onKeyDown, true);

  syncViewportUi();
  void renderCurrent();
  useBtn.focus({ preventScroll: true });

  return { close };
}
