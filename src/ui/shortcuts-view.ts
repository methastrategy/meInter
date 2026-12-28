/**
 * Full-canvas Keyboard Shortcuts reference view for meInter v2 Code-First Editor.
 */

const SHORTCUT_GROUPS: ReadonlyArray<{ title: string; items: ReadonlyArray<[string, string]> }> = [
  {
    title: 'Editor Modes & Studio',
    items: [
      ['Select & Inspect', 'V'],
      ['Insert Block Mode', 'I'],
      ['Interactive Preview Mode', 'P'],
      ['Style Shuffle (Curated Deck)', 'R'],
      ['Motion Studio Tab', 'Ctrl + Shift + M'],
      ['Live Audit HUD', 'Ctrl + Shift + A'],
      ['Split Mobile + Desktop Canvas', 'Ctrl+K → Split'],
      ['Close Menu / Deselect', 'Escape'],
      ['Command Palette', 'Ctrl + K'],
      ['Shortcuts Reference', '?'],
    ],
  },
  {
    title: 'Viewport & Zoom',
    items: [
      ['Mobile Viewport (390px)', 'Alt + 1'],
      ['Tablet Viewport (768px)', 'Alt + 2'],
      ['Desktop Viewport (1280px)', 'Alt + 3'],
      ['Full Width Viewport', 'Alt + 4'],
      ['Zoom In / Out', 'Ctrl + = / -'],
      ['Reset Zoom (100%)', 'Ctrl + 0 / Shift + 0'],
    ],
  },
  {
    title: 'Code Editing & History',
    items: [
      ['Inline Text Edit', 'Double-Click'],
      ['Commit Inline Edit', 'Enter / Blur'],
      ['Cancel Inline Edit', 'Escape'],
      ['Duplicate Selected Element', 'Ctrl + D'],
      ['Delete Selected Element', 'Del / Backspace'],
      ['Toggle Code & Diff Drawer', 'Ctrl + `'],
      ['Undo Last Patch (incl. Canvas)', 'Ctrl + Z'],
      ['Redo Patch (incl. Canvas)', 'Ctrl + Shift + Z / Ctrl + Y'],
    ],
  },
  {
    title: 'Workspace & AI Bridge',
    items: [
      ['Attach Local Repo…', 'Ctrl + O'],
      ['Export Project ZIP', 'Ctrl + Shift + E'],
      ['Copy AI Context (Selected Node)', 'Ctrl + Shift + C'],
      ['Save / Download Active File', 'Ctrl + S'],
      ['Toggle Left Dock', 'Ctrl + \\'],
    ],
  },
];

export function createShortcutsView(): HTMLElement {
  const wrap = document.createElement('section');
  wrap.className = 'mi-full-view';
  wrap.setAttribute('aria-label', 'Keyboard shortcuts');

  const inner = document.createElement('div');
  inner.className = 'mi-full-view-inner';

  const head = document.createElement('header');
  head.innerHTML = `
    <span class="mi-home-eyebrow">Reference</span>
    <h1 class="mi-home-title" style="font-size: 24px; margin-top: 4px;">Keyboard Shortcuts</h1>
    <p class="mi-home-subtitle">Press <kbd style="font-family: var(--font-mono); border: 1px solid var(--border-strong); padding: 1px 5px; border-radius: 3px;">Ctrl+K</kbd> anywhere to run commands or switch viewports.</p>
  `;
  inner.append(head);

  const grid = document.createElement('div');
  grid.className = 'mi-shortcuts-grid';
  for (const group of SHORTCUT_GROUPS) {
    const card = document.createElement('section');
    card.className = 'mi-card';
    const title = document.createElement('h2');
    title.className = 'mi-home-section-title';
    title.textContent = group.title;
    card.append(title);
    for (const [label, keys] of group.items) {
      const row = document.createElement('div');
      row.className = 'mi-shortcut-row';
      const lbl = document.createElement('span');
      lbl.textContent = label;
      const kbd = document.createElement('kbd');
      kbd.textContent = keys;
      row.append(lbl, kbd);
      card.append(row);
    }
    grid.append(card);
  }
  inner.append(grid);
  wrap.append(inner);
  return wrap;
}
