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
  let currentRate = 1;
  let savedColorScheme = null;
  let savedRootFontSize = null;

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

  function getEffectiveBg(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        const m = bg.match(/rgba?\\(([^)]+)\\)/i);
        if (m) {
          const parts = m[1].replace(/\\//g, ' ').split(/[\\s,]+/).filter(Boolean);
          const a = parts[3] === undefined ? 1 : parseFloat(parts[3]);
          if (a >= 0.85) return bg;
        } else {
          return bg;
        }
      }
      cur = cur.parentElement;
    }
    return 'rgb(9, 9, 11)';
  }

  function parseRgbaSimple(raw) {
    if (!raw || raw === 'transparent') return [0, 0, 0, 0];
    const s = raw.trim().toLowerCase();
    const m = s.match(/rgba?\\(([^)]+)\\)/i);
    if (m) {
      const p = m[1].replace(/\\//g, ' ').split(/[\\s,]+/).filter(Boolean);
      if (p.length < 3) return null;
      return [parseFloat(p[0]), parseFloat(p[1]), parseFloat(p[2]), p[3] === undefined ? 1 : parseFloat(p[3])];
    }
    const ok = s.match(/^oklch\\(([^)]+)\\)$/i);
    if (ok) {
      const p = ok[1].replace(/\\//g, ' ').split(/[\\s,]+/).filter(Boolean);
      if (p.length < 3) return null;
      const L = p[0].endsWith('%') ? parseFloat(p[0]) / 100 : parseFloat(p[0]);
      const C = parseFloat(p[1]);
      const hDeg = parseFloat(p[2]);
      const a = p[3] === undefined ? 1 : (p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]));
      if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(hDeg)) return null;
      const rad = (hDeg * Math.PI) / 180;
      const al = C * Math.cos(rad), bl = C * Math.sin(rad);
      const l_ = L + 0.3963377774 * al + 0.2158037573 * bl;
      const m_ = L - 0.1055613458 * al - 0.0638541728 * bl;
      const s_ = L - 0.0894841775 * al - 1.2914855480 * bl;
      const l3 = l_*l_*l_, m3 = m_*m_*m_, s3 = s_*s_*s_;
      const gam = (v) => { const c = Math.max(0, Math.min(1, v)); return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
      return [
        Math.round(gam(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3) * 255),
        Math.round(gam(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3) * 255),
        Math.round(gam(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3) * 255),
        Number.isFinite(a) ? a : 1,
      ];
    }
    return null;
  }

  function calcContrastSimple(fgRaw, bgRaw) {
    const bg = parseRgbaSimple(bgRaw) || [9, 9, 11, 1];
    const fg0 = parseRgbaSimple(fgRaw);
    if (!fg0) return 21;
    const a = fg0[3];
    const fg = [
      Math.round(fg0[0] * a + bg[0] * (1 - a)),
      Math.round(fg0[1] * a + bg[1] * (1 - a)),
      Math.round(fg0[2] * a + bg[2] * (1 - a)),
    ];
    const lum = (c) => {
      const toL = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * toL(c[0]) + 0.7152 * toL(c[1]) + 0.0722 * toL(c[2]);
    };
    const l1 = lum(fg);
    const l2 = lum(bg);
    return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
  }

  function ensureStyleTag(attr) {
    let el = document.querySelector('style[' + attr + ']');
    if (!el) {
      el = document.createElement('style');
      el.setAttribute(attr, '');
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  function mirrorPseudoRules(kind, active) {
    if (!active) return '';
    const out = [];
    const target = kind === 'hover' ? ':hover' : ':focus-visible';
    const re = new RegExp(target, 'g');
    const sheets = document.styleSheets;
    for (let i = 0; i < sheets.length; i++) {
      let rules;
      try { rules = sheets[i].cssRules; } catch { continue; }
      if (!rules) continue;
      for (let j = 0; j < rules.length; j++) {
        const r = rules[j];
        if (r && r.selectorText && r.selectorText.includes(target) && r.style && r.style.cssText) {
          out.push(r.selectorText.replace(re, '') + '[data-meinter-id] { ' + r.style.cssText + ' }');
          if (out.length >= 24) return out.join('\\n');
        }
      }
    }
    return out.join('\\n');
  }

  function applyStatePin(cfg) {
    const style = ensureStyleTag('data-meinter-state-pin');
    const chunks = [];
    if (cfg && cfg.hover) {
      const mirrored = mirrorPseudoRules('hover', true);
      if (mirrored) chunks.push(mirrored);
      else if (selectedId) chunks.push('[data-meinter-id="' + CSS.escape(selectedId) + '"] { filter: brightness(1.08); }');
    }
    if (cfg && cfg.focus) {
      const mirrored = mirrorPseudoRules('focus', true);
      if (mirrored) chunks.push(mirrored);
      chunks.push('button[data-meinter-id], a[data-meinter-id], input[data-meinter-id], select[data-meinter-id] { outline: 2px solid #a3e635 !important; outline-offset: 2px !important; }');
    }
    if (cfg && cfg.reducedMotion) {
      chunks.push('*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }');
    }
    if (cfg && cfg.theme === 'light') {
      if (savedColorScheme === null) savedColorScheme = document.documentElement.style.colorScheme;
      document.documentElement.style.colorScheme = 'light';
      chunks.push('html, body { background: #fafafa !important; color: #18181b !important; }');
    } else if (cfg && cfg.theme === 'dark') {
      if (savedColorScheme === null) savedColorScheme = document.documentElement.style.colorScheme;
      document.documentElement.style.colorScheme = 'dark';
      chunks.push('html, body { background: #09090b !important; color: #f4f4f5 !important; }');
    } else if (savedColorScheme !== null) {
      document.documentElement.style.colorScheme = savedColorScheme;
      savedColorScheme = null;
    }
    if (cfg && cfg.textZoom && cfg.textZoom !== 100) {
      if (savedRootFontSize === null) savedRootFontSize = document.documentElement.style.fontSize;
      document.documentElement.style.fontSize = cfg.textZoom + '%';
    } else if (savedRootFontSize !== null) {
      document.documentElement.style.fontSize = savedRootFontSize;
      savedRootFontSize = null;
    } else {
      document.documentElement.style.fontSize = '';
    }
    style.textContent = chunks.join('\\n');
    emitSelectedRect();
  }

  function getActiveAnimations() {
    if (typeof document.getAnimations !== 'function') return [];
    try { return document.getAnimations({ subtree: true }); } catch { return []; }
  }

  function emitWaapiState() {
    const anims = getActiveAnimations();
    let durationMs = 400;
    let playing = false;
    let progress = 0;
    if (anims.length > 0) {
      let maxEnd = 0;
      let sampleTime = 0;
      for (const a of anims) {
        if (a.playState === 'running') playing = true;
        const timing = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
        const end = timing && typeof timing.endTime === 'number' && Number.isFinite(timing.endTime) ? timing.endTime : 400;
        if (end > maxEnd) maxEnd = end;
        const ct = typeof a.currentTime === 'number' ? a.currentTime : 0;
        if (ct > sampleTime) sampleTime = ct;
      }
      durationMs = Math.max(100, Math.round(maxEnd));
      progress = Math.max(0, Math.min(1, sampleTime / durationMs));
    }
    const reducedMotion = Boolean(
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    post({
      type: 'mi:waapi-state',
      state: {
        count: anims.length,
        playing,
        rate: currentRate,
        progress: Math.round(progress * 100) / 100,
        durationMs,
        reducedMotion,
      },
    });
  }

  function collectAuditSnapshot() {
    const all = document.querySelectorAll('*');
    const limit = Math.min(all.length, 2500);
    const thaiRe = /[\\u0E00-\\u0E7F]/;
    const slopRe = /(from-purple-|from-indigo-|from-violet-|#6366f1|#8b5cf6|#a855f7|99,\\s*102,\\s*241|139,\\s*92,\\s*246|168,\\s*85,\\s*247)/i;
    let missingAltCount = 0;
    let imageCount = 0;
    let transitionAllCount = 0;
    let scrollRevealCount = 0;
    let slopGradientCount = 0;
    let neonHaloCount = 0;
    let maxNestedCardDepth = 0;
    let maxNestedBlurDepth = 0;
    const thaiTrackingIssues = [];
    const smallTouchTargets = [];
    const contrastIssues = [];
    const interactiveTags = { BUTTON: 1, A: 1, INPUT: 1, SELECT: 1, TEXTAREA: 1 };

    for (let i = 0; i < limit; i++) {
      const el = all[i];
      if (!el || el.nodeType !== 1) continue;
      const tag = el.tagName;
      if (tag === 'HTML' || tag === 'HEAD' || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'META' || tag === 'LINK' || tag === 'TITLE') continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const id = el.getAttribute('data-meinter-id') || '';
      const cls = el.getAttribute('class') || '';

      if (tag === 'IMG') {
        imageCount++;
        if (!el.hasAttribute('alt')) missingAltCount++;
      }
      if (cs.transitionProperty === 'all' && parseFloat(cs.transitionDuration) > 0) {
        transitionAllCount++;
      }
      if (el.hasAttribute('data-aos') || (cs.animationTimeline && (String(cs.animationTimeline).includes('scroll') || String(cs.animationTimeline).includes('view')))) {
        scrollRevealCount++;
      }
      if (slopRe.test(cls) || slopRe.test(cs.backgroundImage || '')) {
        slopGradientCount++;
      }
      if (cs.boxShadow && cs.boxShadow !== 'none') {
        const blurMatch = cs.boxShadow.match(/(\\d+(?:\\.\\d+)?)px\\s+(\\d+(?:\\.\\d+)?)px\\s+(\\d+(?:\\.\\d+)?)px/);
        if (blurMatch && parseFloat(blurMatch[3]) >= 22 && !/rgba?\\(0,\\s*0,\\s*0/.test(cs.boxShadow)) {
          neonHaloCount++;
        }
      }

      // Check nesting depth for card soup & stacked glassmorphism
      if (parseFloat(cs.borderTopWidth) >= 1 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') {
        let d = 1;
        let p = el.parentElement;
        while (p && p !== document.body) {
          const pcs = getComputedStyle(p);
          if (parseFloat(pcs.borderTopWidth) >= 1 && pcs.backgroundColor !== 'rgba(0, 0, 0, 0)' && pcs.backgroundColor !== 'transparent') d++;
          p = p.parentElement;
        }
        if (d > maxNestedCardDepth) maxNestedCardDepth = d;
      }
      if (cs.backdropFilter && cs.backdropFilter.includes('blur(')) {
        let bd = 1;
        let p = el.parentElement;
        while (p && p !== document.body) {
          const pcs = getComputedStyle(p);
          if (pcs.backdropFilter && pcs.backdropFilter.includes('blur(')) bd++;
          p = p.parentElement;
        }
        if (bd > maxNestedBlurDepth) maxNestedBlurDepth = bd;
      }

      const txt = el.children.length === 0 ? (el.textContent || '').trim() : '';
      if (txt && thaiRe.test(txt) && thaiTrackingIssues.length < 10) {
        const ls = parseFloat(cs.letterSpacing);
        if (Number.isFinite(ls) && Math.abs(ls) > 0.1) {
          thaiTrackingIssues.push({ id, tag: tag.toLowerCase(), letterSpacing: cs.letterSpacing });
        }
      }

      if (txt && contrastIssues.length < 16) {
        const effBg = getEffectiveBg(el);
        const ratio = calcContrastSimple(cs.color, effBg);
        const fs = parseFloat(cs.fontSize) || 14;
        const fw = parseInt(cs.fontWeight, 10) || 400;
        const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 700);
        const level = isLarge
          ? (ratio >= 4.5 ? 'AAA' : ratio >= 3 ? 'AA-large' : 'FAIL')
          : (ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'FAIL');
        if (level === 'FAIL') {
          contrastIssues.push({ id, tag: tag.toLowerCase(), color: cs.color, backgroundColor: effBg, fontSize: fs, fontWeight: fw, ratio, level });
        }
      }

      if ((interactiveTags[tag] || el.getAttribute('role') === 'button') && smallTouchTargets.length < 16) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44)) {
          smallTouchTargets.push({ id, tag: tag.toLowerCase(), width: r.width, height: r.height });
        }
      }
    }

    let hasReducedMotionRule = false;
    let overshootCount = 0;
    let nonCompositedAnimCount = 0;
    const sheets = document.styleSheets;
    for (let s = 0; s < sheets.length; s++) {
      let rules;
      try { rules = sheets[s].cssRules; } catch { continue; }
      if (!rules) continue;
      for (let r = 0; r < rules.length; r++) {
        const txt = rules[r].cssText || '';
        if (txt.includes('prefers-reduced-motion')) hasReducedMotionRule = true;
        const bez = txt.match(/cubic-bezier\\(\\s*[^,]+,\\s*([-\\d.]+)\\s*,\\s*[^,]+,\\s*([-\\d.]+)\\s*\\)/i);
        if (bez && (parseFloat(bez[1]) < 0 || parseFloat(bez[2]) > 1.05)) overshootCount++;
        if (txt.startsWith('@keyframes') && /\\b(width|height|top|left|right|bottom|margin|padding)\\s*:/i.test(txt)) {
          nonCompositedAnimCount++;
        }
      }
    }

    return {
      viewportWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      domNodes: all.length,
      imageCount,
      missingAltCount,
      hasReducedMotionRule,
      transitionAllCount,
      overshootCount,
      scrollRevealCount,
      maxNestedCardDepth,
      maxNestedBlurDepth,
      slopGradientCount,
      neonHaloCount,
      nonCompositedAnimCount,
      thaiTrackingIssues,
      smallTouchTargets,
      contrastIssues,
    };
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
      effectiveBg: getEffectiveBg(el),
      motionKey: el.getAttribute('data-mi-fx') || undefined,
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
    const fxEl = e.target && e.target instanceof Element ? e.target.closest('[data-mi-fx]') : null;
    if (fxEl) {
      const fr = fxEl.getBoundingClientRect();
      fxEl.style.setProperty('--mi-mx', Math.round(e.clientX - fr.left) + 'px');
      fxEl.style.setProperty('--mi-my', Math.round(e.clientY - fr.top) + 'px');
    }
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
    if (editingEl) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        finishInlineEdit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finishInlineEdit(false);
      }
      return;
    }
    const t = e.target;
    const isField = Boolean(t && t instanceof Element && (
      t.tagName === 'TEXTAREA' ||
      t.tagName === 'SELECT' ||
      (t.tagName === 'INPUT' && !/^(range|color|checkbox|radio|button)$/i.test(t.getAttribute('type') || 'text')) ||
      t.getAttribute('contenteditable') === 'true'
    ));
    const mod = e.ctrlKey || e.metaKey;
    const lower = (e.key || '').toLowerCase();
    const isBt = e.key === String.fromCharCode(96);
    const isHostMod = mod && (isBt || ['z', 'y', 's', 'k', 'o', 'd', '\\\\', '=', '+', '-', '0', 'c', 'e', 'a', 'm'].includes(lower));
    if (isHostMod) {
      if (isField && !(lower === 'k' || lower === 's' || isBt)) return;
      if (isBt || ['z', 'y', 's', 'k', 'o', 'd', '\\\\', '=', '+', '-', '0'].includes(lower)) e.preventDefault();
      if (e.shiftKey && ['c', 'e', 'a', 'm', 'z'].includes(lower)) e.preventDefault();
      post({ type: 'mi:keydown', key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey });
      return;
    }
    if (isField || mode === 'preview') return;
    if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape' || e.key === '?' ||
        ['v', 'i', 'p', 'r'].includes(lower) || (e.altKey && ['1', '2', '3', '4'].includes(e.key)) || (e.shiftKey && e.key === '0')) {
      if (e.key === 'Backspace' || e.key === 'Delete') e.preventDefault();
      post({ type: 'mi:keydown', key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey });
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
    } else if (data.type === 'mi:preview-motion') {
      if (typeof data.css !== 'string') return;
      const tag = ensureStyleTag('data-meinter-motion-preview');
      tag.textContent = data.css;
      if (data.targetId && data.key) {
        const prev = document.querySelectorAll('[data-mi-fx-preview]');
        for (const p of prev) p.removeAttribute('data-mi-fx-preview');
        const el = document.querySelector('[data-meinter-id="' + CSS.escape(data.targetId) + '"]');
        if (el) {
          el.setAttribute('data-mi-fx-preview', data.key);
          // Restart animation cleanly so preview replays immediately
          const oldAnim = el.style.animation;
          el.style.animation = 'none';
          void el.getBoundingClientRect();
          el.style.animation = oldAnim;
        }
      }
      setTimeout(emitWaapiState, 40);
    } else if (data.type === 'mi:clear-motion-preview') {
      const tag = document.querySelector('style[data-meinter-motion-preview]');
      if (tag) tag.remove();
      const prev = document.querySelectorAll('[data-mi-fx-preview]');
      for (const p of prev) p.removeAttribute('data-mi-fx-preview');
      emitWaapiState();
    } else if (data.type === 'mi:waapi-control') {
      const anims = getActiveAnimations();
      if (data.action === 'rate' && typeof data.rate === 'number') {
        currentRate = Math.max(0.1, Math.min(2, data.rate));
        for (const a of anims) { try { a.playbackRate = currentRate; } catch {} }
      } else if (data.action === 'pause') {
        for (const a of anims) { try { a.pause(); } catch {} }
      } else if (data.action === 'play') {
        for (const a of anims) { try { a.playbackRate = currentRate; a.play(); } catch {} }
      } else if (data.action === 'replay') {
        const targets = new Set();
        for (const n of document.querySelectorAll('[data-mi-fx], [data-mi-fx-preview]')) targets.add(n);
        if (selectedId) {
          const sel = document.querySelector('[data-meinter-id="' + CSS.escape(selectedId) + '"]');
          if (sel) targets.add(sel);
        }
        for (const el of targets) {
          const oldAnim = el.style.animation;
          el.style.animation = 'none';
          void el.getBoundingClientRect();
          el.style.animation = oldAnim;
        }
        requestAnimationFrame(() => {
          const fresh = getActiveAnimations();
          for (const a of fresh) {
            try { a.currentTime = 0; a.playbackRate = currentRate; a.play(); } catch {}
          }
          emitWaapiState();
        });
        return;
      } else if (data.action === 'seek' && typeof data.progress === 'number') {
        const clamped = Math.max(0, Math.min(1, data.progress));
        for (const a of anims) {
          try {
            const timing = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
            const end = timing && typeof timing.endTime === 'number' && Number.isFinite(timing.endTime) ? timing.endTime : 400;
            a.pause();
            a.currentTime = clamped * end;
          } catch {}
        }
      }
      setTimeout(emitWaapiState, 20);
    } else if (data.type === 'mi:state-pin') {
      applyStatePin(data.config || {});
    } else if (data.type === 'mi:request-audit') {
      post({ type: 'mi:audit-data', snapshot: collectAuditSnapshot() });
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
