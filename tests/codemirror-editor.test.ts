import { describe, expect, it } from 'vitest';
import { checkBasicSyntax, detectCodeLanguage } from '../src/editor/codemirror-editor.js';

describe('codemirror-editor helpers', () => {
  it('maps file extensions to CodeMirror languages accurately', () => {
    expect(detectCodeLanguage('index.html')).toBe('html');
    expect(detectCodeLanguage('src/theme.css')).toBe('css');
    expect(detectCodeLanguage('src/App.tsx')).toBe('tsx');
    expect(detectCodeLanguage('src/Card.jsx')).toBe('jsx');
    expect(detectCodeLanguage('src/utils.ts')).toBe('ts');
    expect(detectCodeLanguage('scripts/build.mjs')).toBe('js');
    expect(detectCodeLanguage('README.md')).toBe('plain');
  });

  it('guards half-typed broken HTML, CSS, and JSON before syncing preview', () => {
    expect(checkBasicSyntax('<div class="p-4">ok</div>', 'index.html').ok).toBe(true);
    expect(checkBasicSyntax('<!-- a < b > c --><div title="x > y">ok</div>', 'index.html').ok).toBe(true);
    expect(checkBasicSyntax('<script>const ok = a < b && c > d;</script><div>hi</div>', 'index.html').ok).toBe(true);
    expect(checkBasicSyntax('<div class="p-4">oops', 'index.html').ok).toBe(false);
    expect(checkBasicSyntax('<div class="p-4"', 'index.html').ok).toBe(false);

    expect(checkBasicSyntax(':root { --accent: #a3e635; }', 'styles.css').ok).toBe(true);
    expect(checkBasicSyntax(':root { --accent: #a3e635;', 'styles.css').ok).toBe(false);
    expect(checkBasicSyntax('/* unclosed comment', 'styles.css').ok).toBe(false);

    expect(checkBasicSyntax('{"ok":true}', 'package.json').ok).toBe(true);
    expect(checkBasicSyntax('{"ok":', 'package.json').ok).toBe(false);
  });
});
