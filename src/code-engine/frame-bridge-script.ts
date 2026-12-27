/**
 * Self-contained lightweight bridge script injected into isolated preview iframes.
 * Supports: DOM tree sync, hover highlight, click-to-select, insert-target click,
 * optimistic inline style preview, and double-click inline text editing (commit on Enter/Blur).
 */

export function getFrameBridgeScript(nonce: string, hostOrigin = '*'): string {
  const safeNonce = JSON.stringify(nonce);
  const safeHostOrigin = JSON.stringify(hostOrigin);
  return `(() => {
  if (window.__meinterBridgeInstalled) return;
  window.__meinterBridgeInstalled = true;
  const NONCE = ${safeNonce};
  const HOST_ORIGIN = ${safeHostOrigin};
  const CHANNEL = 'meinter-bridge';
  let mode = 'select';
  let selectedId = null;
  let editingEl = null;
  let editingOriginalText = '';
  let previewSavedStyles = new Map();
  let lastHoverId = null;
  let lastAltKey = false;
  let pendingHoverTarget = null;
  let pendingHoverAlt = false;
  let hoverRaf = 0;

  function cancelPendingHover() {
    if (hoverRaf) {
      cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    pendingHoverTarget = null;
  }

  function flushHover() {
    hoverRaf = 0;
    const target = pendingHoverTarget;
    const altKey = pendingHoverAlt;
    pendingHoverTarget = null;
    if (mode === 'preview' || editingEl) return;
    const nextId = target && target.isConnected ? target.getAttribute('data-meinter-id') : null;
    if (nextId === lastHoverId && altKey === lastAltKey) return;
    lastHoverId = nextId;
    lastAltKey = altKey;
    if (!nextId || !target) {
      post({ type: 'mi:hover', id: null, altKey: false });
      return;
    }
    post({ type: 'mi:hover', id: nextId, tag: target.tagName.toLowerCase(), rect: rectOf(target), altKey });
  }

  function post(msg) {
    window.parent.postMessage({ channel: CHANNEL, nonce: NONCE, ...msg }, HOST_ORIGIN);
  }

  function parseLoc(id) {
    const last = id.lastIndexOf(':');
    const prev = id.lastIndexOf(':', last - 1);
    if (last <= 0 || prev <= 0) return { file: id, line: 1, col: 1 };
    return {
      file: id.slice(0, prev),
      line: parseInt(id.slice(prev + 1, last), 10) || 1,
      col: parseInt(id.slice(last + 1), 10) || 1,
    };
  }

  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }

  function getComputedSubset(el) {
    const cs = getComputedStyle(el);
    return {
      display: cs.display,
      flexDirection: cs.flexDirection,
      gap: cs.gap,
      paddingTop: cs.paddingTop,
      paddingRight: cs.paddingRight,
      paddingBottom: cs.paddingBottom,
      paddingLeft: cs.paddingLeft,
      marginTop: cs.marginTop,
      marginRight: cs.marginRight,
      marginBottom: cs.marginBottom,
      marginLeft: cs.marginLeft,
      width: cs.width,
      height: cs.height,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      color: cs.color,
      backgroundColor: cs.backgroundColor,
      borderRadius: cs.borderRadius,
      opacity: cs.opacity,
    };
  }

  function hasOnlyText(el) {
    if (el.children.length > 0) return false;
    return true;
  }

  function nodeInfo(el) {
    const id = el.getAttribute('data-meinter-id');
    if (!id) return null;
    const parent = el.parentElement;
    const parentDisplay = parent ? getComputedStyle(parent).display : 'block';
    const classMode = el.getAttribute('data-meinter-cmode') || 'static';
    const rawHtml = el.outerHTML || '';
    const snippet = rawHtml.length > 1800 ? rawHtml.slice(0, 1800) + '...' : rawHtml;
    const text = hasOnlyText(el) ? (el.textContent || '').trim() : '';
    return {
      id,
      tag: el.tagName.toLowerCase(),
      text,
      loc: parseLoc(id),
      className: (el.getAttribute('class') || '').trim(),
      classMode,
      computedStyles: getComputedSubset(el),
      rect: rectOf(el),
      parentTag: parent ? parent.tagName.toLowerCase() : 'document',
      parentDisplay,
      outerHtmlSnippet: snippet,
      childrenCount: el.children.length,
      hasTextOnly: hasOnlyText(el),
    };
  }

  function buildTree(root) {
    const out = [];
    for (const child of root.children) {
      const id = child.getAttribute('data-meinter-id');
      if (id) {
        const tag = child.tagName.toLowerCase();
        const text = hasOnlyText(child) ? (child.textContent || '').trim().slice(0, 26) : '';
        out.push({
          id,
          tag,
          label: text ? tag + ' "' + text + '"' : tag,
          loc: parseLoc(id),
          classMode: child.getAttribute('data-meinter-cmode') || 'static',
          children: buildTree(child),
        });
      } else {
        out.push(...buildTree(child));
      }
    }
    return out;
  }

  function emitTree() {
    post({ type: 'mi:tree', tree: buildTree(document.body || document.documentElement) });
  }

  function findTarget(e) {
    if (!e.target || !(e.target instanceof Element)) return null;
    return e.target.closest('[data-meinter-id]');
  }

  function finishInlineEdit(commit) {
    if (!editingEl) return;
    const el = editingEl;
    const id = el.getAttribute('data-meinter-id');
    const nextText = (el.textContent || '').trim();
    el.removeAttribute('contenteditable');
    el.style.outline = '';
    editingEl = null;
    if (commit && id && nextText !== editingOriginalText) {
      post({ type: 'mi:inline-commit', id, text: nextText });
    } else if (!commit) {
      el.textContent = editingOriginalText;
    }
    if (id) post({ type: 'mi:rect-update', id, rect: rectOf(el) });
  }

  document.addEventListener('mousemove', (e) => {
    if (mode === 'preview' || editingEl) return;
    pendingHoverTarget = findTarget(e);
    pendingHoverAlt = Boolean(e.altKey);
    if (!hoverRaf) {
      hoverRaf = requestAnimationFrame(flushHover);
    }
  }, { passive: true });

  document.addEventListener('mouseleave', () => {
    cancelPendingHover();
    if (lastHoverId !== null) {
      lastHoverId = null;
      lastAltKey = false;
      post({ type: 'mi:hover', id: null, altKey: false });
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Alt' && lastAltKey) {
      lastAltKey = false;
      if (lastHoverId) {
        const el = document.querySelector('[data-meinter-id="' + CSS.escape(lastHoverId) + '"]');
        if (el) post({ type: 'mi:hover', id: lastHoverId, tag: el.tagName.toLowerCase(), rect: rectOf(el), altKey: false });
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (mode === 'preview') return;
    if (editingEl && editingEl.contains(e.target)) return;
    const target = findTarget(e);
    if (!target) {
      selectedId = null;
      post({ type: 'mi:select', node: null });
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const info = nodeInfo(target);
    if (!info) return;
    selectedId = info.id;
    post({ type: mode === 'insert' ? 'mi:insert-target' : 'mi:select', node: info });
  }, true);

  document.addEventListener('dblclick', (e) => {
    if (mode !== 'select') return;
    const target = findTarget(e);
    if (!target || !hasOnlyText(target)) return;
    e.preventDefault();
    e.stopPropagation();
    cancelPendingHover();
    lastHoverId = null;
    finishInlineEdit(true);
    editingEl = target;
    editingOriginalText = (target.textContent || '').trim();
    target.setAttribute('contenteditable', 'true');
    target.style.outline = '2px solid #a3e635';
    target.focus();
    try {
      const range = document.createRange();
      range.selectNodeContents(target);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {}
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!editingEl) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      finishInlineEdit(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finishInlineEdit(false);
    }
  }, true);

  document.addEventListener('blur', (e) => {
    if (editingEl && e.target === editingEl) finishInlineEdit(true);
  }, true);

  function emitSelectedRect() {
    if (!selectedId) return;
    const el = document.querySelector('[data-meinter-id="' + CSS.escape(selectedId) + '"]');
    if (el) post({ type: 'mi:rect-update', id: selectedId, rect: rectOf(el) });
  }

  window.addEventListener('scroll', emitSelectedRect, { passive: true, capture: true });
  window.addEventListener('resize', emitSelectedRect, { passive: true });

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    if (HOST_ORIGIN !== '*' && event.origin !== HOST_ORIGIN) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL || data.nonce !== NONCE) return;
    if (data.type === 'mi:mode') {
      if (data.mode !== 'select') finishInlineEdit(true);
      if (data.mode === 'preview') {
        cancelPendingHover();
        lastHoverId = null;
      }
      mode = data.mode;
    } else if (data.type === 'mi:select-id') {
      selectedId = data.id;
      if (!data.id) { post({ type: 'mi:select', node: null }); return; }
      const el = document.querySelector('[data-meinter-id="' + CSS.escape(data.id) + '"]');
      if (el) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        post({ type: 'mi:select', node: nodeInfo(el) });
      }
    } else if (data.type === 'mi:preview-style') {
      if (!data.styles || typeof data.styles !== 'object') return;
      const el = document.querySelector('[data-meinter-id="' + CSS.escape(data.id) + '"]');
      if (!el) return;
      if (!previewSavedStyles.has(data.id)) previewSavedStyles.set(data.id, el.getAttribute('style') || '');
      Object.assign(el.style, data.styles);
      emitSelectedRect();
    } else if (data.type === 'mi:clear-preview') {
      const ids = data.id ? [data.id] : [...previewSavedStyles.keys()];
      for (const id of ids) {
        const el = document.querySelector('[data-meinter-id="' + CSS.escape(id) + '"]');
        const prev = previewSavedStyles.get(id);
        if (el && prev !== undefined) el.setAttribute('style', prev);
        previewSavedStyles.delete(id);
      }
      emitSelectedRect();
    } else if (data.type === 'mi:request-tree') {
      emitTree();
    } else if (data.type === 'mi:ping') {
      post({ type: 'mi:ready' });
    }
  });

  let treeTimer = null;
  const obs = new MutationObserver(() => {
    clearTimeout(treeTimer);
    treeTimer = setTimeout(() => { emitTree(); emitSelectedRect(); }, 120);
  });

  function start() {
    if (document.body) obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    emitTree();
    post({ type: 'mi:ready' });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();`;
}
