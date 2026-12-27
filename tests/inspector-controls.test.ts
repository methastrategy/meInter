import { describe, expect, it } from 'vitest';
import { listCssVariables, patchCssVariable } from '../src/code-engine/css-patcher.js';
import { inspectJsxProps, patchJsxProp } from '../src/code-engine/ast-patcher.js';
import { classUpdateForControl, mergeClasses } from '../src/code-engine/tailwind-patch.js';

describe('inspector controls integration', () => {
  it('lists and patches @theme and :root CSS custom properties cleanly', () => {
    const css = `@theme {\n  --color-accent: #a3e635;\n}\n:root {\n  --radius-card: 12px;\n}\n`;
    const vars = listCssVariables(css);
    expect(vars.map((v) => v.name)).toEqual(['--color-accent', '--radius-card']);
    const patched = patchCssVariable(css, 'src/theme.css', '--color-accent', '#22d3ee', { scope: '@theme' });
    expect(patched.changed).toBe(true);
    expect(patched.after).toContain('--color-accent: #22d3ee;');
    expect(patched.after).toContain('--radius-card: 12px;');
  });

  it('inspects and patches static JSX props while locking dynamic expressions', () => {
    const tsx = `export function Card({ onClick }: { onClick: () => void }) {\n  return <Button title="Save" count={3} disabled onClick={onClick} />;\n}\n`;
    const props = inspectJsxProps(tsx, 'src/Card.tsx', 2, 10);
    expect(props.find((p) => p.name === 'title')?.editable).toBe(true);
    expect(props.find((p) => p.name === 'count')?.kind).toBe('number');
    expect(props.find((p) => p.name === 'disabled')?.kind).toBe('boolean');
    expect(props.find((p) => p.name === 'onClick')?.editable).toBe(false);

    const next = patchJsxProp(tsx, 'src/Card.tsx', 2, 10, 'title', { kind: 'string', value: 'Publish' });
    expect(next.changed).toBe(true);
    expect(next.after).toContain('title="Publish"');
    expect(patchJsxProp(tsx, 'src/Card.tsx', 2, 10, 'dangerouslySetInnerHTML', { kind: 'string', value: 'x' }).changed).toBe(false);
  });

  it('preserves base classes when updating md: breakpoint utilities', () => {
    const upd = classUpdateForControl('display', 'grid', 'md:');
    expect(mergeClasses('flex flex-col md:flex gap-4', upd.add, upd.remove)).toBe(
      'flex flex-col gap-4 md:grid',
    );
  });
});
