import { describe, expect, it } from 'vitest';
import { meInterVitePlugin } from '../plugins/vite-plugin-meinter.js';

describe('@meinter/vite-plugin (dev-only JSX source-ID tagging)', () => {
  it('runs strictly during serve mode and ignores node_modules, virtual modules, and non-JSX files', () => {
    const plugin = meInterVitePlugin({ root: 'M:/demo' });
    expect(plugin.apply).toBe('serve');
    plugin.configResolved?.({ root: 'M:/demo' });

    expect(plugin.transform?.('const x = 1;', 'M:/demo/src/util.ts')).toBeNull();
    expect(plugin.transform?.('export function A(){ return <div />; }', 'M:/demo/node_modules/pkg/index.tsx')).toBeNull();
    expect(plugin.transform?.('export function A(){ return <div />; }', '\0virtual:entry.tsx')).toBeNull();
    expect(plugin.transform?.('export function A(){ return <div />; }', 'M:/demo/src/App.tsx?raw')).toBeNull();
  });

  it('injects workspace-relative data-meinter-id without shifting line numbers or touching Fragments', () => {
    const plugin = meInterVitePlugin({ root: 'M:/demo' });
    plugin.configResolved?.({ root: 'M:/demo' });

    const code = `export function Hero() {
  return (
    <>
      <section className="p-8">
        <h1>Title</h1>
      </section>
    </>
  );
}
`;
    const result = plugin.transform?.(code, 'M:/demo/src/Hero.tsx');
    expect(result).not.toBeNull();
    const out = result!.code;
    expect(out).toContain('data-meinter-id="src/Hero.tsx:4:7"');
    expect(out).toContain('data-meinter-id="src/Hero.tsx:5:9"');
    expect(out.split('\n').length).toBe(code.split('\n').length);
  });

  it('can be disabled cleanly via enabled: false', () => {
    const plugin = meInterVitePlugin({ enabled: false, root: 'M:/demo' });
    expect(plugin.transform?.('export default () => <div />;', 'M:/demo/src/A.tsx')).toBeNull();
  });
});
