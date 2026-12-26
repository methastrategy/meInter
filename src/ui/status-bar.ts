/**
 * Zone 4: 26px Hairline Status Bar displaying engine mode (VFS / Daemon),
 * active file, selection, viewport/zoom, and local privacy guarantee.
 */

export interface StatusBarHandle {
  element: HTMLElement;
  setState: (state: {
    backendLabel: string;
    offline?: boolean;
    fileLabel: string;
    selectionLabel: string;
    viewportLabel: string;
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
        <strong data-role="backend">VFS Builder</strong>
      </span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip" data-role="file">index.html</span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip" data-role="selection">No selection</span>
      <span class="mi-status-chip" data-role="extra" hidden></span>
    </div>
    <div class="mi-status-right">
      <span class="mi-status-chip"><strong data-role="viewport">1280px · 100%</strong></span>
      <span class="mi-status-divider"></span>
      <span class="mi-status-chip">100% Local · Zero Cloud</span>
    </div>
  `;

  const dotEl = bar.querySelector('[data-role="dot"]') as HTMLElement;
  const backendEl = bar.querySelector('[data-role="backend"]') as HTMLElement;
  const fileEl = bar.querySelector('[data-role="file"]') as HTMLElement;
  const selEl = bar.querySelector('[data-role="selection"]') as HTMLElement;
  const vpEl = bar.querySelector('[data-role="viewport"]') as HTMLElement;
  const extraEl = bar.querySelector('[data-role="extra"]') as HTMLElement;

  return {
    element: bar,
    setState({ backendLabel, offline, fileLabel, selectionLabel, viewportLabel, statusText }) {
      backendEl.textContent = backendLabel;
      dotEl.classList.toggle('is-offline', Boolean(offline));
      fileEl.textContent = fileLabel;
      selEl.textContent = selectionLabel;
      vpEl.textContent = viewportLabel;
      if (statusText) {
        extraEl.textContent = statusText;
        extraEl.hidden = false;
      } else {
        extraEl.hidden = true;
      }
    },
  };
}
