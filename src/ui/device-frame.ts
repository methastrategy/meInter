/**
 * Shared Darkroom metallic hardware device frame component (Desktop / iPad / iPhone).
 * Reused by both Template Preview Showroom Modal and Builder CanvasStage (toggleable).
 * Status bar, Dynamic Island, front camera dot, and Home Indicator sit outside the
 * content slot so template navbars and gizmo overlay coordinates are never overlapped.
 */

export type DeviceId = 'desktop' | 'tablet' | 'mobile';
export type DeviceTheme = 'dark' | 'light';

export interface DeviceSpec {
  id: DeviceId;
  label: string;
  width: number;
  height: number;
  /** Total horizontal bezel padding (px) outside screen slot. */
  bezelX: number;
  /** Total vertical bezel + chrome height (px) outside screen slot when enabled. */
  bezelY: number;
  icon: string;
}

const icon16 = (body: string) =>
  `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const DEVICE_SPECS: ReadonlyArray<DeviceSpec> = [
  {
    id: 'desktop',
    label: 'Desktop',
    width: 1280,
    height: 720,
    bezelX: 16,
    bezelY: 50, // 8px top bezel + 26px browser chrome + 10px bottom bezel + 6px lip
    icon: icon16('<rect x="1.75" y="2.5" width="12.5" height="8.5" rx="1.4"/><path d="M5.5 13.5h5M8 11v2.5"/>'),
  },
  {
    id: 'tablet',
    label: 'iPad',
    width: 768,
    height: 1024,
    bezelX: 24,
    bezelY: 64, // 14px top bezel (camera) + 24px status bar + 12px home bar + 14px bottom bezel
    icon: icon16('<rect x="2.75" y="1.75" width="10.5" height="12.5" rx="1.8"/><circle cx="8" cy="11.9" r="0.6" fill="currentColor" stroke="none"/>'),
  },
  {
    id: 'mobile',
    label: 'iPhone',
    width: 390,
    height: 844,
    bezelX: 20,
    bezelY: 74, // 10px top bezel + 36px Dynamic Island bar + 18px home indicator + 10px bottom bezel
    icon: icon16('<rect x="4.25" y="1.5" width="7.5" height="13" rx="1.8"/><path d="M6.8 3.2h2.4"/>'),
  },
];

const ICON_STATUS_RIGHT =
  '<svg aria-hidden="true" viewBox="0 0 42 12" fill="currentColor">' +
  '<rect x="1" y="7" width="2.2" height="3.5" rx="0.6"/>' +
  '<rect x="4.5" y="5" width="2.2" height="5.5" rx="0.6"/>' +
  '<rect x="8" y="3" width="2.2" height="7.5" rx="0.6"/>' +
  '<rect x="11.5" y="1.5" width="2.2" height="9" rx="0.6" opacity="0.45"/>' +
  '<rect x="18" y="2" width="19" height="8" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.75"/>' +
  '<rect x="19.8" y="3.8" width="13.2" height="4.4" rx="1"/>' +
  '<path d="M38.2 4.3v3.4a1.2 1.2 0 0 0 0-3.4z" opacity="0.75"/>' +
  '</svg>';

export function getDeviceSpec(id: DeviceId): DeviceSpec {
  return DEVICE_SPECS.find((s) => s.id === id) ?? DEVICE_SPECS[0];
}

export interface DeviceFrameOptions {
  content: HTMLElement;
  initialDevice?: DeviceId;
  theme?: DeviceTheme;
  bezelEnabled?: boolean;
  /** Shows the slim browser URL bar inside Desktop mode (e.g., true in Showroom, false in Builder). */
  showDesktopChrome?: boolean;
}

export interface DeviceFrameHandle {
  element: HTMLElement;
  screen: HTMLElement;
  setDevice: (device: DeviceId) => void;
  setTheme: (theme: DeviceTheme) => void;
  setBezelEnabled: (enabled: boolean) => void;
  setChromeText: (url: string, meta?: string) => void;
  setContentSize: (widthPx: number) => void;
}

export function createDeviceFrame(options: DeviceFrameOptions): DeviceFrameHandle {
  let device: DeviceId = options.initialDevice ?? 'desktop';
  let theme: DeviceTheme = options.theme ?? 'dark';
  let bezelEnabled = options.bezelEnabled ?? true;
  const showDesktopChrome = options.showDesktopChrome ?? true;

  const root = document.createElement('div');
  root.className = 'mi-device-shell';
  root.dataset.device = device;
  root.dataset.theme = theme;
  root.classList.toggle('is-bezel-off', !bezelEnabled);

  // Subtle side hardware buttons (visible only in iPad/iPhone bezel modes via CSS)
  const sideBtns = document.createElement('span');
  sideBtns.className = 'mi-device-side-btns';
  sideBtns.setAttribute('aria-hidden', 'true');

  const body = document.createElement('div');
  body.className = 'mi-device-body';

  // Top outer bezel strip with webcam / front camera dot
  const topBezel = document.createElement('div');
  topBezel.className = 'mi-device-top-bezel';
  topBezel.setAttribute('aria-hidden', 'true');
  const camDot = document.createElement('span');
  camDot.className = 'mi-device-cam-dot';
  topBezel.append(camDot);

  // Screen surface (holds dedicated chrome/status bar + content slot + home bar)
  const screen = document.createElement('div');
  screen.className = 'mi-device-screen';

  // Desktop slim browser bar (optional)
  const desktopBar = document.createElement('div');
  desktopBar.className = 'mi-device-desktop-bar';
  const dots = document.createElement('div');
  dots.className = 'mi-device-dots';
  for (let i = 0; i < 3; i++) dots.append(document.createElement('span'));
  const urlEl = document.createElement('span');
  urlEl.className = 'mi-device-url';
  const metaEl = document.createElement('span');
  metaEl.className = 'mi-device-meta';
  desktopBar.append(dots, urlEl, metaEl);
  desktopBar.hidden = !showDesktopChrome;

  // iPad / iPhone dedicated status bar (never overlaps template navbar)
  const statusBar = document.createElement('div');
  statusBar.className = 'mi-device-status-bar';
  statusBar.setAttribute('aria-hidden', 'true');
  const timeEl = document.createElement('span');
  timeEl.className = 'mi-device-time';
  timeEl.textContent = '9:41';
  const island = document.createElement('span');
  island.className = 'mi-device-island';
  const islandLens = document.createElement('span');
  islandLens.className = 'mi-device-island-lens';
  island.append(islandLens);
  const sysIcons = document.createElement('span');
  sysIcons.className = 'mi-device-sys-icons';
  sysIcons.innerHTML = ICON_STATUS_RIGHT;
  statusBar.append(timeEl, island, sysIcons);

  // Content slot (caller places iframe or CanvasStage frameScaler here)
  const contentWrap = document.createElement('div');
  contentWrap.className = 'mi-device-content';
  contentWrap.append(options.content);

  // Bottom Home Indicator bar (iPad / iPhone)
  const homeBar = document.createElement('div');
  homeBar.className = 'mi-device-home-bar';
  homeBar.setAttribute('aria-hidden', 'true');
  homeBar.append(document.createElement('span'));

  screen.append(desktopBar, statusBar, contentWrap, homeBar);

  // Subtle bottom aluminum lip for Desktop MacBook/monitor hint (no bulky stand)
  const bottomLip = document.createElement('div');
  bottomLip.className = 'mi-device-bottom-lip';
  bottomLip.setAttribute('aria-hidden', 'true');

  body.append(topBezel, screen);
  root.append(sideBtns, body, bottomLip);

  const sync = () => {
    root.dataset.device = device;
    root.dataset.theme = theme;
    root.classList.toggle('is-bezel-off', !bezelEnabled);
    if (!bezelEnabled) screen.style.width = '';
    desktopBar.hidden = !bezelEnabled || device !== 'desktop' || !showDesktopChrome;
    statusBar.hidden = !bezelEnabled || device === 'desktop';
    homeBar.hidden = !bezelEnabled || device === 'desktop';
  };

  sync();

  return {
    element: root,
    screen,
    setDevice(next: DeviceId) {
      device = next;
      sync();
    },
    setTheme(next: DeviceTheme) {
      theme = next;
      sync();
    },
    setBezelEnabled(enabled: boolean) {
      bezelEnabled = enabled;
      sync();
    },
    setChromeText(url: string, meta = '') {
      urlEl.textContent = url;
      urlEl.title = url;
      metaEl.textContent = meta;
    },
    setContentSize(widthPx: number) {
      screen.style.width = bezelEnabled ? `${widthPx}px` : '';
    },
  };
}
