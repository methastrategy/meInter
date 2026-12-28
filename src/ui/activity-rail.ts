/**
 * Zone 2: 44px Left Activity Rail (matching meIDE & meAnima navigation rhythm).
 * Switches Home, Editor, Diff, and Shortcuts views + toggles Left dock.
 */

export type WorkspaceRoute = 'home' | 'editor' | 'diff' | 'shortcuts';

const ICON_HOME =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 9.2 10 3l7 6.2V16a1 1 0 0 1-1 1h-4v-4.5H8V17H4a1 1 0 0 1-1-1z"/></svg>';
const ICON_EDITOR =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><path d="M11 14h6m-3-3v6"/></svg>';
const ICON_DIFF =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 4v12M3.5 6.5h5M11 6h5.5M11 10h5.5M11 14h4"/></svg>';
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
    { route: 'home', label: 'Home & Starters', icon: ICON_HOME },
    { route: 'editor', label: 'Code-First Editor', icon: ICON_EDITOR },
    { route: 'diff', label: 'Source Diff & AI Context', icon: ICON_DIFF },
  ];

  const buttons = new Map<WorkspaceRoute, HTMLButtonElement>();
  for (const item of routeItems) {
    const btn = makeRailBtn(item.icon, item.label, () => opts.onNavigate(item.route));
    buttons.set(item.route, btn);
    rail.append(btn);
  }

  const layersBtn = makeRailBtn(ICON_LAYERS, 'Toggle Layers & Files panel', opts.onToggleLayers);
  layersBtn.hidden = true;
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
      layersBtn.hidden = route !== 'editor';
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
