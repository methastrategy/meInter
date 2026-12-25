/**
 * Zone 2: 44px Left Activity Rail (matching meIDE & meAnima navigation rhythm).
 * Switches Home, Canvas, Tokens, and Shortcuts views + toggles Layers dock.
 */

export type WorkspaceRoute = 'home' | 'canvas' | 'tokens' | 'shortcuts';

const ICON_HOME =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 9.2 10 3l7 6.2V16a1 1 0 0 1-1 1h-4v-4.5H8V17H4a1 1 0 0 1-1-1z"/></svg>';
const ICON_CANVAS =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><path d="M11 14h6m-3-3v6"/></svg>';
const ICON_TOKENS =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="3"/><circle cx="13.5" cy="8.5" r="2.5"/><path d="M4 15.5c0-1.9 1.6-3.2 3.5-3.2s3.5 1.3 3.5 3.2M11 16h6"/></svg>';
const ICON_SHORTCUTS =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2.5" y="5" width="15" height="10" rx="1.5"/><path d="M6 8.5h1m2.5 0h1m2.5 0h1M6 11.8h8"/></svg>';
const ICON_LAYERS =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="m10 3.2 7 3.8-7 3.8L3 7z"/><path d="m3 10.5 7 3.8 7-3.8M3 13.8l7 3.8 7-3.8"/></svg>';

export interface ActivityRailHandle {
  element: HTMLElement;
  setActive: (route: WorkspaceRoute) => void;
  setLayersOpen: (open: boolean) => void;
}

export function createActivityRail(opts: {
  onNavigate: (route: WorkspaceRoute) => void;
  onToggleLayers: () => void;
}): ActivityRailHandle {
  const rail = document.createElement('nav');
  rail.className = 'mi-rail';
  rail.setAttribute('aria-label', 'Workspace views');

  const routeItems: Array<{ route: WorkspaceRoute; label: string; icon: string }> = [
    { route: 'home', label: 'Home & Templates', icon: ICON_HOME },
    { route: 'canvas', label: 'Canvas Workbench', icon: ICON_CANVAS },
    { route: 'tokens', label: 'Design Tokens', icon: ICON_TOKENS },
  ];

  const buttons = new Map<WorkspaceRoute, HTMLButtonElement>();
  for (const item of routeItems) {
    const btn = makeRailBtn(item.icon, item.label, () => opts.onNavigate(item.route));
    buttons.set(item.route, btn);
    rail.append(btn);
  }

  const layersBtn = makeRailBtn(ICON_LAYERS, 'Toggle Layers & Pages panel', opts.onToggleLayers);
  rail.append(layersBtn);

  const spacer = document.createElement('div');
  spacer.className = 'mi-rail-spacer';
  rail.append(spacer);

  const helpBtn = makeRailBtn(ICON_SHORTCUTS, 'Keyboard Shortcuts', () => opts.onNavigate('shortcuts'));
  buttons.set('shortcuts', helpBtn);
  rail.append(helpBtn);

  return {
    element: rail,
    setActive(route) {
      for (const [key, btn] of buttons) {
        const isActive = key === route;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-current', isActive ? 'page' : 'false');
      }
    },
    setLayersOpen(open) {
      layersBtn.setAttribute('aria-pressed', String(open));
    },
  };
}

function makeRailBtn(svg: string, title: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mi-rail-btn';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.innerHTML = svg;
  btn.addEventListener('click', onClick);
  return btn;
}
