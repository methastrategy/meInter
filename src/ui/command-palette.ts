/**
 * Ctrl+K Fuzzy-Searchable Command Palette (Milestone B — matching meIDE ergonomics).
 */

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

export function filterPaletteCommands(commands: readonly PaletteCommand[], query: string): PaletteCommand[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...commands];
  const scored: Array<{ cmd: PaletteCommand; score: number }> = [];
  for (const cmd of commands) {
    const haystack = `${cmd.label} ${cmd.group} ${cmd.keywords ?? ''}`.toLowerCase();
    const directIdx = haystack.indexOf(needle);
    if (directIdx !== -1) {
      const labelIdx = cmd.label.toLowerCase().indexOf(needle);
      scored.push({ cmd, score: labelIdx === 0 ? 100 : labelIdx > 0 ? 70 - Math.min(labelIdx, 20) : 40 });
      continue;
    }
    // Lightweight ordered subsequence fuzzy match
    let qi = 0;
    let gaps = 0;
    const target = cmd.label.toLowerCase();
    for (let ti = 0; ti < target.length && qi < needle.length; ti++) {
      if (target[ti] === needle[qi]) qi++;
      else if (qi > 0) gaps++;
    }
    if (qi === needle.length) {
      scored.push({ cmd, score: Math.max(1, 25 - gaps) });
    }
  }
  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.cmd);
}

export function openCommandPalette(getCommands: () => PaletteCommand[]): { close: () => void } {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const allCommands = getCommands();
  let filtered = [...allCommands];
  let selectedIdx = 0;

  const backdrop = document.createElement('div');
  backdrop.className = 'mi-palette-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Command Palette');

  const panel = document.createElement('div');
  panel.className = 'mi-palette';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'mi-palette-input';
  input.placeholder = 'Type a command, preset, tool, or view…';
  input.setAttribute('aria-label', 'Search commands');

  const list = document.createElement('div');
  list.className = 'mi-palette-list';
  list.setAttribute('role', 'listbox');

  panel.append(input, list);
  backdrop.append(panel);
  document.body.append(backdrop);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onGlobalKey);
    backdrop.remove();
    previousFocus?.focus?.({ preventScroll: true });
  };

  const execute = (cmd: PaletteCommand | undefined) => {
    if (!cmd) return;
    close();
    cmd.run();
  };

  const renderList = () => {
    list.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mi-empty-box';
      empty.textContent = 'No matching commands.';
      list.append(empty);
      return;
    }
    selectedIdx = Math.max(0, Math.min(selectedIdx, filtered.length - 1));
    filtered.forEach((cmd, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `mi-palette-item${idx === selectedIdx ? ' is-selected' : ''}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(idx === selectedIdx));

      const left = document.createElement('span');
      left.className = 'mi-palette-item-left';
      const title = document.createElement('strong');
      title.textContent = cmd.label;
      const group = document.createElement('small');
      group.textContent = cmd.group;
      left.append(title, group);
      item.append(left);

      if (cmd.shortcut) {
        const kbd = document.createElement('kbd');
        kbd.textContent = cmd.shortcut;
        item.append(kbd);
      }

      item.addEventListener('mouseenter', () => {
        selectedIdx = idx;
        list.querySelectorAll('.mi-palette-item').forEach((el, i) => {
          el.classList.toggle('is-selected', i === idx);
        });
      });
      item.addEventListener('click', () => execute(cmd));
      list.append(item);
    });
    const active = list.children[selectedIdx] as HTMLElement | undefined;
    active?.scrollIntoView?.({ block: 'nearest' });
  };

  const onGlobalKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length) selectedIdx = (selectedIdx + 1) % filtered.length;
      renderList();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length) selectedIdx = (selectedIdx - 1 + filtered.length) % filtered.length;
      renderList();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      execute(filtered[selectedIdx]);
    }
  };

  input.addEventListener('input', () => {
    filtered = filterPaletteCommands(allCommands, input.value);
    selectedIdx = 0;
    renderList();
  });
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  window.addEventListener('keydown', onGlobalKey);

  renderList();
  input.focus({ preventScroll: true });
  return { close };
}
