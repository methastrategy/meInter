import { describe, expect, it } from 'vitest';
import {
  createUnifiedDiff,
  insertHtmlBlock,
  insertJsxBlock,
  patchHtmlClasses,
  patchHtmlText,
  patchJsxClasses,
  patchJsxText,
} from '../src/code-engine/ast-patcher.js';

describe('ast-patcher (surgical range edits)', () => {
  const sampleTsx = `// keep comment intact
export function Card() {
  return (
    <section className='flex p-4 bg-zinc-900'>
      <h1 className="text-xl text-white">Hello</h1>
      <div className={cn("px-2", "py-2")}>Chip</div>
      <p className={styles[active]}>Dynamic</p>
    </section>
  );
}
`;

  it('patches static single-quoted JSX className while keeping untouched lines byte-identical', () => {
    const res = patchJsxClasses(sampleTsx, 'src/Card.tsx', 4, 5, ['p-8', 'bg-lime-400']);
    expect(res.changed).toBe(true);
    expect(res.after).toContain("// keep comment intact");
    expect(res.after).toContain("className='flex p-8 bg-lime-400'");
    expect(res.after).toContain('<h1 className="text-xl text-white">Hello</h1>');
    expect(res.diff).toContain('-    <section');
    expect(res.diff).toContain('+    <section');
  });

  it('merges simple cn("...") literal arguments cleanly', () => {
    const res = patchJsxClasses(sampleTsx, 'src/Card.tsx', 6, 7, ['px-4']);
    expect(res.changed).toBe(true);
    expect(res.after).toContain('className={cn("py-2 px-4")}');
  });

  it('skips dynamic JSX expressions safely without mutating source', () => {
    const res = patchJsxClasses(sampleTsx, 'src/Card.tsx', 7, 7, ['p-4']);
    expect(res.changed).toBe(false);
    expect(res.skippedReason).toBe('dynamic-expression');
    expect(res.after).toBe(sampleTsx);
  });

  it('patches JSX text content and inserts child blocks', () => {
    const t = patchJsxText(sampleTsx, 'src/Card.tsx', 5, 7, 'Updated');
    expect(t.changed).toBe(true);
    expect(t.after).toContain('>Updated</h1>');

    const ins = insertJsxBlock(sampleTsx, 'src/Card.tsx', 4, 5, '<button>Click</button>');
    expect(ins.changed).toBe(true);
    expect(ins.after).toContain('<button>Click</button>');
  });

  it('patches HTML classes, text, and inserts HTML blocks', () => {
    const html = `<main class="p-2 flex">\n  <h1 class="text-white">Old</h1>\n</main>\n`;
    const c = patchHtmlClasses(html, 'index.html', 1, 1, ['p-6']);
    expect(c.changed).toBe(true);
    expect(c.after).toContain('class="flex p-6"');

    const txt = patchHtmlText(html, 'index.html', 2, 3, 'New Title');
    expect(txt.changed).toBe(true);
    expect(txt.after).toContain('>New Title</h1>');

    const ins = insertHtmlBlock(html, 'index.html', 1, 1, '<p>Added</p>');
    expect(ins.changed).toBe(true);
    expect(ins.after).toContain('<p>Added</p>');
  });

  it('produces compact unified diffs', () => {
    const diff = createUnifiedDiff('a.html', 'line1\nold\nline3', 'line1\nnew\nline3');
    expect(diff).toContain('--- a/a.html');
    expect(diff).toContain('-old');
    expect(diff).toContain('+new');
  });
});
