/**
 * Full-canvas Keyboard Shortcuts reference view (matching meIDE rail view pattern).
 */

const SHORTCUT_GROUPS: ReadonlyArray<{ title: string; items: ReadonlyArray<[string, string]> }> = [
  {
    title: 'Tools',
    items: [
      ['Select Tool', 'V'],
      ['Frame / Artboard', 'F'],
      ['Rectangle', 'R'],
      ['Ellipse', 'O'],
      ['Text Layer', 'T'],
      ['Insert Image Layer', 'I'],
      ['Toggle Auto-Layout (Frame)', 'A'],
    ],
  },
  {
    title: 'Camera & Navigation',
    items: [
      ['Pan Canvas', 'Space + Drag / Wheel'],
      ['Zoom at Cursor', 'Ctrl + Wheel'],
      ['Zoom to Fit Page', 'Shift + 1'],
      ['Zoom to Selection', 'Shift + 2'],
      ['Reset Zoom (100%)', 'Shift + 0'],
      ['Command Palette', 'Ctrl + K'],
    ],
  },
  {
    title: 'Editing & History',
    items: [
      ['Undo', 'Ctrl + Z'],
      ['Redo', 'Ctrl + Shift + Z / Ctrl + Y'],
      ['Delete Selected', 'Delete / Backspace'],
      ['Edit Text Inline', 'Double-Click'],
      ['Commit Text Edit', 'Ctrl + Enter / Blur'],
      ['Clear Selection / Tool', 'Escape'],
    ],
  },
  {
    title: 'Files & Export',
    items: [
      ['Open .meinter File', 'Ctrl + O'],
      ['Save', 'Ctrl + S'],
      ['Save As…', 'Ctrl + Shift + S'],
      ['Export (SVG / PNG / HTML / Tailwind)', 'Ctrl + Shift + E'],
      ['Import Image onto Canvas', 'Drop PNG / JPG / WebP'],
      ['Toggle Layers Panel', 'Ctrl + \\'],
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
    <p class="mi-home-subtitle">Press <kbd style="font-family: var(--font-mono); border: 1px solid var(--border-strong); padding: 1px 5px; border-radius: 3px;">Ctrl+K</kbd> anywhere to search and execute commands instantly.</p>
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
