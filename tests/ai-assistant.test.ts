import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildEnhancedAiContext,
  buildMcpConfigSnippet,
  clearMemoryApiKey,
  getMemoryApiKey,
  runByokPrompt,
  setMemoryApiKey,
  validateAiEndpoint,
  validateAiPatchResponse,
} from '../src/code-engine/ai-assistant.js';
import type { SelectedNodeInfo } from '../src/code-engine/types.js';

const sampleNode: SelectedNodeInfo = {
  id: 'index.html:12:4',
  tag: 'button',
  text: 'Get Started',
  loc: { file: 'index.html', line: 12, col: 4 },
  className: 'px-4 py-2 bg-lime-400 text-zinc-950 rounded-md',
  classMode: 'static',
  computedStyles: { color: '#09090b', backgroundColor: '#a3e635' },
  rect: { x: 10, y: 20, width: 104, height: 36 },
  parentTag: 'section',
  parentDisplay: 'flex',
  outerHtmlSnippet: '<button class="px-4 py-2 bg-lime-400 text-zinc-950 rounded-md">Get Started</button>',
  childrenCount: 0,
};

afterEach(() => {
  clearMemoryApiKey();
});

describe('ai-assistant memory key & endpoint SSRF guard', () => {
  it('stores API key strictly in memory', () => {
    expect(getMemoryApiKey()).toBe('');
    setMemoryApiKey('  sk-test-secret-123  ');
    expect(getMemoryApiKey()).toBe('sk-test-secret-123');
    clearMemoryApiKey();
    expect(getMemoryApiKey()).toBe('');
  });

  it('allows remote https and loopback http/https while blocking SSRF targets', () => {
    expect(validateAiEndpoint('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent').ok).toBe(true);
    expect(validateAiEndpoint('https://api.openai.com/v1/chat/completions').ok).toBe(true);
    expect(validateAiEndpoint('http://127.0.0.1:11434/v1/chat/completions').ok).toBe(true);
    expect(validateAiEndpoint('http://localhost:1234/v1/chat/completions').ok).toBe(true);
    expect(validateAiEndpoint('http://[::1]:11434/v1/chat/completions').ok).toBe(true);

    // Blocked SSRF / insecure schemes
    expect(validateAiEndpoint('http://api.openai.com/v1/chat/completions').ok).toBe(false);
    expect(validateAiEndpoint('http://192.168.1.10:8080/v1/chat/completions').ok).toBe(false);
    expect(validateAiEndpoint('http://10.0.0.1/internal').ok).toBe(false);
    expect(validateAiEndpoint('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateAiEndpoint('https://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateAiEndpoint('https://[::ffff:169.254.169.254]/latest/meta-data/').ok).toBe(false);
    expect(validateAiEndpoint('https://[::ffff:127.0.0.1]/v1').ok).toBe(false);
    expect(validateAiEndpoint('https://[::ffff:a9fe:a9fe]/latest/meta-data/').ok).toBe(false);
    expect(validateAiEndpoint('file:///etc/passwd').ok).toBe(false);
    expect(validateAiEndpoint('javascript:alert(1)').ok).toBe(false);
    expect(validateAiEndpoint('https://user:pass@api.example.com/v1').ok).toBe(false);
  });
});

describe('ai-assistant enhanced context & MCP snippet', () => {
  it('builds compact markdown including viewport, cssVars, and audit findings', () => {
    const md = buildEnhancedAiContext(sampleNode, {
      diff: '- py-2\n+ min-h-11',
      cssVars: [{ name: '--accent-lime', value: '#a3e635', scope: '@theme' }],
      auditFindings: [
        {
          rule: 'TOUCH',
          severity: 'warn',
          message: 'Button height below 44px',
          metric: '104x36px',
          fixHint: 'Add min-h-11',
          tag: 'button',
        },
      ],
      viewport: { width: 390, height: 844 },
      parentChain: ['body', 'main', 'section'],
    });

    expect(md).toContain('index.html:12:4');
    expect(md).toContain('390×844px');
    expect(md).toContain('--accent-lime');
    expect(md).toContain('TOUCH');
    expect(md).toContain('`body` → `main` → `section`');
    expect(md).toContain('+ min-h-11');
  });

  it('generates MCP snippet without embedding bearer tokens', () => {
    const snippet = buildMcpConfigSnippet({
      daemonUrl: 'http://127.0.0.1:5185',
      mcpPath: 'M:/meInter/dist/mcp-server.mjs',
    });
    const parsed = JSON.parse(snippet);
    expect(parsed.mcpServers.meinter.command).toBe('node');
    expect(parsed.mcpServers.meinter.args).toEqual(['M:/meInter/dist/mcp-server.mjs']);
    expect(parsed.mcpServers.meinter.env.MEINTER_DAEMON_URL).toBe('http://127.0.0.1:5185');
    expect(snippet).not.toContain('MEINTER_DAEMON_TOKEN');
  });
});

describe('ai-assistant strict JSON patch validator', () => {
  it('accepts valid classes, text, css-var, and jsx-prop ops (including fenced JSON)', () => {
    const raw = [
      '```json',
      JSON.stringify({
        summary: 'Improve CTA touch target and accent token',
        ops: [
          { op: 'classes', file: 'index.html', line: 12, col: 4, add: ['min-h-11', 'px-5'], remove: ['py-2'] },
          { op: 'text', file: 'index.html', line: 12, col: 4, text: 'Start Building' },
          { op: 'css-var', file: 'src/styles.css', name: '--accent-lime', value: '#bef264', scope: '@theme' },
          { op: 'jsx-prop', file: 'src/Card.tsx', line: 8, col: 6, prop: 'disabled', value: false },
        ],
      }),
      '```',
    ].join('\n');

    const res = validateAiPatchResponse(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ops).toHaveLength(4);
      expect(res.summary).toBe('Improve CTA touch target and accent token');
    }
  });

  it('rejects unsafe ops, script injection, path traversal, dangerouslySetInnerHTML, and __proto__', () => {
    expect(validateAiPatchResponse('{"ops":[{"op":"delete","file":"index.html"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"text","file":"index.html","text":"<script>alert(1)</script>"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"text","file":"../../secret.txt","text":"hi"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"text","file":"/etc/passwd","text":"hi"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"jsx-prop","file":"src/A.tsx","prop":"dangerouslySetInnerHTML","value":"x"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"jsx-prop","file":"src/A.tsx","prop":"onClick","value":"alert(1)"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"jsx-prop","file":"src/A.tsx","prop":"href","value":"javascript:alert(1)"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"__proto__":{"polluted":true},"ops":[]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"css-var","file":"src/a.css","name":"--x","value":"red; background:url(javascript:1)"}]}').ok).toBe(false);
    expect(validateAiPatchResponse('{"ops":[{"op":"classes","file":"index.html","add":["<img/onerror=1>"]}]}').ok).toBe(false);
  });
});

describe('runByokPrompt provider adapters', () => {
  it('calls Gemini adapter using x-goog-api-key header (never query param) and validates output', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    ops: [{ op: 'classes', file: 'index.html', add: ['min-h-11'] }],
                  }),
                },
              ],
            },
          },
        ],
      }),
    } as Response);

    setMemoryApiKey('gm-test-key');
    const result = await runByokPrompt({
      provider: 'gemini',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      model: 'gemini-2.5-flash',
      prompt: 'Make button taller',
      context: 'context',
      fetchImpl: fetchMock,
    });

    expect(result.ok).toBe(true);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(String(calledUrl)).not.toContain('gm-test-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('gm-test-key');
  });

  it('allows keyless loopback OpenAI-compatible calls and rejects SSRF before fetch', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                ops: [{ op: 'text', file: 'index.html', text: 'Launch Now' }],
              }),
            },
          },
        ],
      }),
    } as Response);

    const localRes = await runByokPrompt({
      provider: 'openai-compat',
      endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
      model: 'qwen2.5-coder',
      prompt: 'Shorten CTA text',
      context: 'ctx',
      fetchImpl: fetchMock,
    });
    expect(localRes.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const ssrfRes = await runByokPrompt({
      provider: 'openai-compat',
      endpoint: 'http://169.254.169.254/latest/meta-data/',
      model: 'x',
      prompt: 'p',
      context: 'c',
      fetchImpl: fetchMock,
    });
    expect(ssrfRes.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
