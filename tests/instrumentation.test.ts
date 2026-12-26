import { describe, expect, it } from 'vitest';
import { buildHtmlSrcDoc, buildReactVfsSrcDoc, instrumentHtml, instrumentJsxModule } from '../src/code-engine/instrumentation.js';

describe('instrumentation', () => {
  it('injects data-meinter-id onto HTML elements without touching script/style/head tags', () => {
    const html = `<!doctype html><html><head><title>T</title></head><body><main class="p-4"><h1>Hi</h1></main></body></html>`;
    const out = instrumentHtml(html, 'index.html');
    expect(out).toContain('<body data-meinter-id="index.html:');
    expect(out).toContain('<main class="p-4" data-meinter-id="index.html:');
    expect(out).not.toContain('<title data-meinter-id');
  });

  it('instruments JSXOpeningElements and skips React Fragments', () => {
    const tsx = `export default function A() { return <Fragment><div className="p-2">Hi</div></Fragment>; }`;
    const out = instrumentJsxModule(tsx, 'src/A.tsx');
    expect(out).toContain('<div data-meinter-id="src/A.tsx:');
    expect(out).not.toContain('<Fragment data-meinter-id');
  });

  it('builds self-contained srcdoc previews for both HTML and React starters', () => {
    const htmlDoc = buildHtmlSrcDoc('<body><h1>Hi</h1></body>', 'index.html', 'nonce-1');
    expect(htmlDoc).toContain('data-meinter-preview');
    expect(htmlDoc).toContain('data-meinter-bridge');
    expect(htmlDoc).toContain('nonce-1');

    const reactDoc = buildReactVfsSrcDoc(
      `export default function App() { return <main className="p-4"><h1>Yo</h1></main>; }`,
      'src/App.tsx',
      'nonce-2',
    );
    expect(reactDoc).toContain('class="p-4"');
    expect(reactDoc).toContain('data-meinter-id="src/App.tsx:');
    expect(reactDoc).toContain('nonce-2');
  });
});
