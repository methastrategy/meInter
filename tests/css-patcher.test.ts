import { describe, expect, it } from 'vitest';
import {
  listCssVariables,
  patchCssVariable,
  removeCssKeyframes,
  upsertCssKeyframes,
} from '../src/code-engine/css-patcher.js';

describe('css-patcher (@theme, :root tokens & @keyframes)', () => {
  const sampleCss = `/* keep comment intact */
@theme {
  --color-accent: #a3e635;
  --font-display: "Plus Jakarta Sans", sans-serif;
}

:root {
  --bg-stage: #0b0c0e;
}

@keyframes pulse-soft {
  from { opacity: 0.7; }
  to { opacity: 1; }
}
`;

  it('lists custom properties with exact scope and value ranges', () => {
    const vars = listCssVariables(sampleCss);
    expect(vars.map((v) => `${v.scope}:${v.name}=${v.value}`)).toEqual([
      '@theme:--color-accent=#a3e635',
      '@theme:--font-display="Plus Jakarta Sans", sans-serif',
      ':root:--bg-stage=#0b0c0e',
    ]);
  });

  it('updates an existing @theme variable in-place without touching comments or siblings', () => {
    const res = patchCssVariable(sampleCss, 'src/theme.css', '--color-accent', '#22c55e', { scope: '@theme' });
    expect(res.changed).toBe(true);
    expect(res.after).toContain('/* keep comment intact */');
    expect(res.after).toContain('--color-accent: #22c55e;');
    expect(res.after).toContain('--bg-stage: #0b0c0e;');
    expect(res.diff).toContain('-  --color-accent: #a3e635;');
    expect(res.diff).toContain('+  --color-accent: #22c55e;');
  });

  it('inserts a new variable inside target @theme scope or creates :root block when absent', () => {
    const inserted = patchCssVariable(sampleCss, 'src/theme.css', '--radius-card', '12px', { scope: '@theme' });
    expect(inserted.changed).toBe(true);
    expect(inserted.after).toContain('--radius-card: 12px;');

    const created = patchCssVariable('body { margin: 0; }\n', 'src/app.css', '--ink', '#e4e4e7', {
      scope: ':root',
      createBlock: true,
    });
    expect(created.changed).toBe(true);
    expect(created.after).toContain(':root {\n  --ink: #e4e4e7;\n}');
  });

  it('rejects invalid variable names or CSS injection characters', () => {
    const badName = patchCssVariable(sampleCss, 'src/theme.css', 'not-a-var', '10px');
    expect(badName.changed).toBe(false);
    expect(badName.skippedReason).toBe('invalid-target');

    const badVal = patchCssVariable(sampleCss, 'src/theme.css', '--bg-stage', '#000; } body { display: none');
    expect(badVal.changed).toBe(false);
    expect(badVal.skippedReason).toBe('invalid-target');

    const badScope = patchCssVariable(sampleCss, 'src/theme.css', '--x', '1px', { scope: ':root{}<script>', createBlock: true });
    expect(badScope.changed).toBe(false);
    expect(badScope.skippedReason).toBe('invalid-target');

    const badKf = upsertCssKeyframes(sampleCss, 'src/theme.css', 'x', 'from { opacity: 0; } </style><script>');
    expect(badKf.changed).toBe(false);
    expect(badKf.skippedReason).toBe('invalid-target');
  });

  it('upserts and removes @keyframes with nested braces and compositor-only guard', () => {
    const blocked = upsertCssKeyframes(sampleCss, 'src/theme.css', 'grow', 'from { width: 0; } to { width: 100px; }', {
      compositorOnly: true,
    });
    expect(blocked.changed).toBe(false);
    expect(blocked.skippedReason).toBe('invalid-target');

    const updated = upsertCssKeyframes(
      sampleCss,
      'src/theme.css',
      'pulse-soft',
      'from { opacity: 0.4; transform: scale(0.98); } to { opacity: 1; transform: scale(1); }',
      { compositorOnly: true },
    );
    expect(updated.changed).toBe(true);
    expect(updated.after.match(/@keyframes pulse-soft/g)?.length).toBe(1);
    expect(updated.after).toContain('transform: scale(0.98)');

    const removed = removeCssKeyframes(updated.after, 'src/theme.css', 'pulse-soft');
    expect(removed.changed).toBe(true);
    expect(removed.after).not.toContain('@keyframes pulse-soft');
  });
});
