import { describe, expect, it } from 'vitest';
import { getFrameBridgeScript } from '../src/code-engine/frame-bridge-script.js';
import { buildHtmlSrcDoc, escapeHtmlAttr, instrumentHtml } from '../src/code-engine/instrumentation.js';
import { buildReactVfsSrcDoc, instrumentJsxModule } from '../src/code-engine/instrumentation-jsx.js';

describe('instrumentation', () => {
  it('injects data-meinter-id onto HTML elements without touching script/style/head tags', () => {
    const html = `<!doctype html><html><head><title>T</title></head><body><main class="p-4"><h1>Hi</h1></main></body></html>`;
    const out = instrumentHtml(html, 'index.html');
    expect(out).toContain('<body data-meinter-id="index.html:');
    expect(out).toContain('<main class="p-4" data-meinter-id="index.html:');
    expect(out).not.toContain('<title data-meinter-id');
    expect(escapeHtmlAttr(`a"b<c>`)).toBe('a&quot;b&lt;c&gt;');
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

  it('injects Tailwind v4 browser runtime script safely inside @layer base without expanding $ patterns', () => {
    const htmlDoc = buildHtmlSrcDoc(
      '<head><title>TW</title></head><body><div class="bg-[#123456]">Hi</div></body>',
      'index.html',
      'nonce-tw',
      `window.__tw="</script>$'$&$$";`,
    );
    expect(htmlDoc).toContain('data-meinter-tw');
    expect(htmlDoc).toContain('@layer base');
    expect(htmlDoc).toContain('<\\/script');
    expect(htmlDoc).toContain(`$'$&$$`);
    expect(htmlDoc).not.toContain('.p-4{padding:16px}');
  });

  it('emits syntactically valid frame bridge script with rAF hover, WAAPI, state pin, and audit hooks', () => {
    const script = getFrameBridgeScript('nonce-raf', 'http://127.0.0.1:5184');
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('requestAnimationFrame(flushHover)');
    expect(script).toContain('nextId === lastHoverId && altKey === lastAltKey');
    expect(script).toContain('cancelPendingHover()');
    expect(script).toContain('mi:preview-motion');
    expect(script).toContain('mi:waapi-control');
    expect(script).toContain('mi:state-pin');
    expect(script).toContain('mi:request-audit');
    expect(script).toContain('mi:keydown');
    expect(script).toContain('document.getAnimations');
  });
});
