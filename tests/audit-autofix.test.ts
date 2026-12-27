import { describe, expect, it } from 'vitest';
import {
  adviseSelectedNode,
  autoFixCssFinding,
  autoFixHtmlFinding,
  canAutoFix,
  pickWcagBoostClass,
} from '../src/code-engine/audit-autofix.js';
import { contrastRatio } from '../src/code-engine/craft-auditor.js';
import { getStarterTemplate } from '../src/code-engine/templates.js';
import type { AuditReport, SelectedNodeInfo } from '../src/code-engine/types.js';

describe('audit-autofix & starter touch targets', () => {
  it('ensures html-hero starter buttons include min-h-11 (>= 44px)', () => {
    const tpl = getStarterTemplate('html-hero');
    const html = tpl.files[tpl.entryFile];
    const buttons = html.match(/<button\b[^>]*>[^<]*<\/button>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    for (const btn of buttons) {
      expect(btn).toContain('min-h-11');
    }
  });

  it('auto-fixes TOUCH, THAI, WCAG, ALT, MD306, OVERFLOW, and MD002 deterministically', () => {
    const html = [
      '<html>',
      '<head><title>Fix</title></head>',
      '<body>',
      '  <button class="h-8 px-3">Go</button>',
      '  <p class="tracking-wide text-zinc-600">สวัสดี</p>',
      '  <img src="./pic.png">',
      '  <div class="flex transition-all">Box</div>',
      '</body>',
      '</html>',
    ].join('\n');

    const touchFix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'TOUCH',
      severity: 'error',
      message: 'Small button',
      metric: '60×32px',
      fixHint: 'min-h-11',
      targetId: 'index.html:4:3',
    });
    expect(touchFix.changed).toBe(true);
    expect(touchFix.after).toContain('min-h-11');
    expect(touchFix.after).toContain('min-w-11');
    expect(touchFix.after).not.toContain('h-8');

    const thaiFix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'THAI',
      severity: 'warn',
      message: 'Thai tracking',
      metric: '0.05em',
      fixHint: 'tracking-normal',
      targetId: 'index.html:5:3',
    });
    expect(thaiFix.changed).toBe(true);
    expect(thaiFix.after).toContain('tracking-normal');
    expect(thaiFix.after).not.toContain('tracking-wide');

    const wcagDark = pickWcagBoostClass({ surfaceIsLight: false, backgroundColor: '#18181b' });
    expect(wcagDark.ratio).toBeGreaterThanOrEqual(4.5);
    const wcagLight = pickWcagBoostClass({ surfaceIsLight: true, backgroundColor: '#ffffff' });
    expect(wcagLight.ratio).toBeGreaterThanOrEqual(4.5);

    const wcagFix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'WCAG',
      severity: 'error',
      message: 'Low contrast',
      metric: '2.1:1',
      fixHint: 'raise contrast',
      targetId: 'index.html:5:3',
    });
    expect(wcagFix.changed).toBe(true);
    expect(wcagFix.after).toContain('text-zinc-100');
    expect(contrastRatio('#f4f4f5', '#18181b')).toBeGreaterThanOrEqual(4.5);

    const altFix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'ALT',
      severity: 'warn',
      message: 'Missing alt',
      metric: '1/1',
      fixHint: 'add alt',
    });
    expect(altFix.changed).toBe(true);
    expect(altFix.after).toContain('alt=""');

    const md306Fix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'MD306',
      severity: 'warn',
      message: 'transition-all',
      metric: '1',
      fixHint: 'use transform',
    });
    expect(md306Fix.changed).toBe(true);
    expect(md306Fix.after).toContain('transition-transform');
    expect(md306Fix.after).toContain('duration-200');
    expect(md306Fix.after).not.toContain('transition-all');

    const overflowFix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'OVERFLOW',
      severity: 'error',
      message: 'Overflow',
      metric: '+20px',
      fixHint: 'min-w-0',
      targetId: 'index.html:7:3',
    });
    expect(overflowFix.changed).toBe(true);
    expect(overflowFix.after).toContain('min-w-0');

    const md002Fix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'MD002',
      severity: 'warn',
      message: 'No reduced motion',
      metric: 'absent',
      fixHint: 'add media query',
    });
    expect(md002Fix.changed).toBe(true);
    expect(md002Fix.after).toContain('prefers-reduced-motion: reduce');

    // CSS autofix
    const css = '.card { transition: all 150ms ease; }\n';
    const css306 = autoFixCssFinding(css, 'app.css', {
      rule: 'MD306',
      severity: 'warn',
      message: 'transition: all',
      metric: '1',
      fixHint: 'transform',
    });
    expect(css306.changed).toBe(true);
    expect(css306.after).not.toContain('transition: all');

    expect(canAutoFix({ rule: 'TOUCH', severity: 'warn', message: '', metric: '', fixHint: '' })).toBe(true);
    expect(canAutoFix({ rule: 'UNKNOWN', severity: 'warn', message: '', metric: '', fixHint: '' })).toBe(false);
  });

  it('returns at most 3 actionable chips from adviseSelectedNode', () => {
    const node: SelectedNodeInfo = {
      id: 'index.html:4:3',
      tag: 'button',
      text: 'เริ่มต้นใช้งาน',
      loc: { file: 'index.html', line: 4, col: 3 },
      className: 'grid grid-cols-3 tracking-wide transition-all text-zinc-500',
      classMode: 'static',
      computedStyles: { color: '#71717a' },
      rect: { x: 0, y: 0, width: 80, height: 32 },
      parentTag: 'div',
      parentDisplay: 'flex',
      outerHtmlSnippet: '<button></button>',
      childrenCount: 0,
      effectiveBg: '#18181b',
    };
    const report: AuditReport = {
      score: 60,
      errorCount: 2,
      warnCount: 2,
      domNodes: 20,
      overflowPx: 12,
      findings: [
        {
          rule: 'WCAG',
          severity: 'error',
          message: 'Low contrast',
          metric: '3.2:1 (FAIL)',
          fixHint: 'boost',
          targetId: node.id,
          tag: 'button',
        },
      ],
    };

    const tips = adviseSelectedNode(node, report);
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.length).toBeLessThanOrEqual(3);
    expect(tips.map((t) => t.rule)).toContain('TOUCH');
    expect(tips.map((t) => t.rule)).toContain('THAI');
    expect(adviseSelectedNode(null, report)).toEqual([]);
  });

  it('preserves text-6xl/wrap/ellipsis utilities on WCAG fix and picks dark ink on light bg', () => {
    const html = '<h1 class="text-6xl text-balance text-ellipsis text-zinc-500">Big</h1>';
    const fix = autoFixHtmlFinding(html, 'index.html', {
      rule: 'WCAG',
      severity: 'error',
      message: 'Low contrast',
      metric: '2.2:1',
      fixHint: 'boost',
      targetId: 'index.html:1:1',
    }, { surfaceIsLight: true, backgroundColor: '#ffffff' });
    expect(fix.changed).toBe(true);
    expect(fix.after).toContain('text-6xl');
    expect(fix.after).toContain('text-balance');
    expect(fix.after).toContain('text-ellipsis');
    expect(fix.after).toContain('text-zinc-900');
    expect(fix.after).not.toContain('text-zinc-500');

    const lightNode: SelectedNodeInfo = {
      id: 'index.html:1:1',
      tag: 'p',
      text: 'Hello',
      loc: { file: 'index.html', line: 1, col: 1 },
      className: 'text-zinc-400',
      classMode: 'static',
      computedStyles: { color: '#a1a1aa' },
      rect: { x: 0, y: 0, width: 120, height: 24 },
      parentTag: 'div',
      parentDisplay: 'block',
      outerHtmlSnippet: '<p>Hello</p>',
      childrenCount: 0,
      effectiveBg: '#ffffff',
    };
    const lightTips = adviseSelectedNode(lightNode, {
      score: 88,
      errorCount: 1,
      warnCount: 0,
      domNodes: 5,
      overflowPx: 0,
      findings: [
        {
          rule: 'WCAG',
          severity: 'error',
          message: 'Low contrast',
          metric: '2.5:1 (FAIL)',
          fixHint: 'boost',
          targetId: 'index.html:1:1',
          tag: 'p',
        },
      ],
    });
    expect(lightTips[0]?.id).toBe('wcag-boost');
    expect(lightTips[0]?.classesToAdd).toEqual(['text-zinc-900']);
  });
});
