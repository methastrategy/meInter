/**
 * Zone 4: 26px Hairline Status Bar displaying GPU backend, zoom %, selection, active page, and RAM privacy.
 */

export interface StatusBarHandle {
  element: HTMLElement;
  setState: (state: {
    backend: string;
    zoomPct: number;
    selectionCount: number;
    pageName: string;
    statusText?: string;
  }) => void;
}

export function createStatusBar(): StatusBarHandle {
  const bar = document.createElement('footer');
  bar.className = 'mi-status-bar';
  bar.setAttribute('aria-label', 'Workspace status');

  bar.innerHTML = `
    <div class="mi-status-left">
      <span class="mi-status-chip">
        <span class="mi-status-dot" data-role="dot"></span>
        <strong data-role="backend">Initializing…</strong>
      </span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip" data-role="page">Page 1</span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip" data-role="selection">0 selected</span>
      <span class="mi-status-chip" data-role="extra" hidden></span>
    </div>
    <div class="mi-status-right">
      <span class="mi-status-chip"><strong data-role="zoom">100%</strong></span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip">100% Local RAM · Zero Cloud</span>
    </div>
  `;

  const dotEl = bar.querySelector('[data-role="dot"]') as HTMLElement;
  const backendEl = bar.querySelector('[data-role="backend"]') as HTMLElement;
  const pageEl = bar.querySelector('[data-role="page"]') as HTMLElement;
  const selEl = bar.querySelector('[data-role="selection"]') as HTMLElement;
  const zoomEl = bar.querySelector('[data-role="zoom"]') as HTMLElement;
  const extraEl = bar.querySelector('[data-role="extra"]') as HTMLElement;

  return {
    element: bar,
    setState({ backend, zoomPct, selectionCount, pageName, statusText }) {
      backendEl.textContent = backend;
      dotEl.classList.toggle('is-offline', backend.toLowerCase() === 'offline');
      pageEl.textContent = pageName;
      selEl.textContent = `${selectionCount} selected`;
      zoomEl.textContent = `${zoomPct}%`;
      if (statusText) {
        extraEl.textContent = statusText;
        extraEl.hidden = false;
      } else {
        extraEl.hidden = true;
      }
    },
  };
}
