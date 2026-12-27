import { describe, expect, it } from 'vitest';
import {
  createUnifiedDiff,
  deleteHtmlNode,
  deleteJsxNode,
  duplicateHtmlNode,
  duplicateJsxNode,
  insertHtmlBlock,
  insertJsxBlock,
  inspectJsxProps,
  patchHtmlClasses,
  patchHtmlText,
  patchJsxClasses,
  patchJsxProp,
  patchJsxText,
  reorderHtmlNode,
  reorderJsxNode,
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

  it('duplicates and deletes HTML elements cleanly while protecting html/head/body', () => {
    const html = `<body>\n  <section>\n    <p>Keep</p>\n    <p>Target</p>\n  </section>\n</body>\n`;
    const dup = duplicateHtmlNode(html, 'index.html', 4, 5);
    expect(dup.changed).toBe(true);
    expect(dup.after.match(/<p>Target<\/p>/g)).toHaveLength(2);

    const del = deleteHtmlNode(html, 'index.html', 4, 5);
    expect(del.changed).toBe(true);
    expect(del.after).not.toContain('Target');
    expect(del.after).toContain('<p>Keep</p>');

    const protectBody = deleteHtmlNode(html, 'index.html', 1, 1);
    expect(protectBody.changed).toBe(false);
    expect(protectBody.skippedReason).toBe('root-element');
  });

  it('duplicates and deletes JSX elements cleanly while protecting return root', () => {
    const dup = duplicateJsxNode(sampleTsx, 'src/Card.tsx', 5, 7);
    expect(dup.changed).toBe(true);
    expect(dup.after.match(/<h1 className="text-xl text-white">Hello<\/h1>/g)).toHaveLength(2);

    const del = deleteJsxNode(sampleTsx, 'src/Card.tsx', 5, 7);
    expect(del.changed).toBe(true);
    expect(del.after).not.toContain('>Hello</h1>');
    expect(del.after).toContain('<div className={cn("px-2", "py-2")}>Chip</div>');

    const rootDel = deleteJsxNode(sampleTsx, 'src/Card.tsx', 4, 5);
    expect(rootDel.changed).toBe(false);
    expect(rootDel.skippedReason).toBe('root-element');

    const rootDup = duplicateJsxNode(sampleTsx, 'src/Card.tsx', 4, 5);
    expect(rootDup.changed).toBe(false);
    expect(rootDup.skippedReason).toBe('root-element');
  });

  it('reorders sibling HTML and JSX elements cleanly and blocks invalid ancestor drops', () => {
    const html = `<body>\n  <main>\n    <p>First</p>\n    <p>Second</p>\n  </main>\n</body>\n`;
    const movedDown = reorderHtmlNode(html, 'index.html', 3, 5, 4, 5, 'after');
    expect(movedDown.changed).toBe(true);
    expect(movedDown.after.indexOf('Second')).toBeLessThan(movedDown.after.indexOf('First'));

    const movedUp = reorderHtmlNode(html, 'index.html', 4, 5, 3, 5, 'before');
    expect(movedUp.changed).toBe(true);
    expect(movedUp.after.indexOf('Second')).toBeLessThan(movedUp.after.indexOf('First'));

    const badHtml = reorderHtmlNode(html, 'index.html', 2, 3, 3, 5, 'after');
    expect(badHtml.changed).toBe(false);
    expect(badHtml.skippedReason).toBe('invalid-target');

    const jsxMoved = reorderJsxNode(sampleTsx, 'src/Card.tsx', 5, 7, 6, 7, 'after');
    expect(jsxMoved.changed).toBe(true);
    expect(jsxMoved.after.indexOf('Chip')).toBeLessThan(jsxMoved.after.indexOf('Hello'));

    const badJsx = reorderJsxNode(sampleTsx, 'src/Card.tsx', 4, 5, 5, 7, 'after');
    expect(badJsx.changed).toBe(false);
    expect(badJsx.skippedReason).toBe('root-element');
  });

  it('inspects and patches React JSX props (string, number, boolean, add, remove) and blocks dangerouslySetInnerHTML', () => {
    const propsTsx = `export function Demo() {\n  return <Button variant='primary' size={16} disabled data-id={dynId}>Go</Button>;\n}\n`;
    const props = inspectJsxProps(propsTsx, 'src/Demo.tsx', 2, 10);
    expect(props.map((p) => `${p.name}:${p.kind}:${p.editable}`)).toEqual([
      'variant:string:true',
      'size:number:true',
      'disabled:boolean:true',
      'data-id:expression:false',
    ]);

    const strRes = patchJsxProp(propsTsx, 'src/Demo.tsx', 2, 10, 'variant', { kind: 'string', value: 'ghost' });
    expect(strRes.changed).toBe(true);
    expect(strRes.after).toContain("variant='ghost'");

    const numRes = patchJsxProp(strRes.after, 'src/Demo.tsx', 2, 10, 'size', { kind: 'number', value: 24 });
    expect(numRes.after).toContain('size={24}');

    const boolOff = patchJsxProp(numRes.after, 'src/Demo.tsx', 2, 10, 'disabled', { kind: 'boolean', value: false });
    expect(boolOff.after).toContain('disabled={false}');

    const added = patchJsxProp(boolOff.after, 'src/Demo.tsx', 2, 10, 'aria-label', { kind: 'string', value: 'Submit' });
    expect(added.after).toContain('aria-label="Submit"');

    const removed = patchJsxProp(added.after, 'src/Demo.tsx', 2, 10, 'size', { kind: 'remove' });
    expect(removed.after).not.toContain('size={24}');

    const dynBlocked = patchJsxProp(propsTsx, 'src/Demo.tsx', 2, 10, 'data-id', { kind: 'string', value: 'x' });
    expect(dynBlocked.changed).toBe(false);
    expect(dynBlocked.skippedReason).toBe('dynamic-expression');

    const dangerous = patchJsxProp(propsTsx, 'src/Demo.tsx', 2, 10, 'dangerouslySetInnerHTML', { kind: 'string', value: 'x' });
    expect(dangerous.changed).toBe(false);
    expect(dangerous.skippedReason).toBe('invalid-target');
  });
});
