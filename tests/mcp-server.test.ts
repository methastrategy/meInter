import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createDaemonServer } from '../daemon/server.js';
import { createMcpHandler } from '../mcp/server.js';

const tempDirs: string[] = [];
const closers: Array<() => Promise<void>> = [];

afterAll(async () => {
  for (const close of closers) await close();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('@meinter/mcp (stdio JSON-RPC 2.0 handler)', () => {
  it('supports initialize, tools/list, meinter_get_selection, meinter_apply_patch, and meinter_audit_viewport against live daemon', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'meinter-mcp-'));
    tempDirs.push(dir);
    const htmlPath = path.join(dir, 'index.html');
    const initialHtml = `<!doctype html>
<html>
<body>
  <h1 class="text-2xl text-white">Hello</h1>
</body>
</html>
`;
    writeFileSync(htmlPath, initialHtml, 'utf8');

    const { server, token } = createDaemonServer({ port: 0, host: '127.0.0.1' });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Open workspace & push selection + audit telemetry through authenticated daemon API
    const openRes = await fetch(`${baseUrl}/api/workspace/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-MeInter-Token': token },
      body: JSON.stringify({ rootDir: dir, mode: 'code-first' }),
    });
    expect(openRes.status).toBe(200);

    await fetch(`${baseUrl}/api/selection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-MeInter-Token': token },
      body: JSON.stringify({
        id: 'index.html:4:3',
        tag: 'h1',
        text: 'Hello',
        loc: { file: 'index.html', line: 4, col: 3 },
        className: 'text-2xl text-white',
        classMode: 'static',
      }),
    });

    await fetch(`${baseUrl}/api/audit-result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-MeInter-Token': token },
      body: JSON.stringify({ score: 95, errorCount: 0, warnCount: 1, domNodes: 12, overflowPx: 0, findings: [] }),
    });

    const handle = createMcpHandler({ daemonUrl: baseUrl, daemonToken: token, workspaceRoot: dir });

    const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    expect((init?.result as { serverInfo: { name: string } }).serverInfo.name).toBe('meinter-mcp');

    const listed = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const names = (listed?.result as { tools: Array<{ name: string }> }).tools.map((t) => t.name);
    expect(names).toEqual(['meinter_get_selection', 'meinter_apply_patch', 'meinter_audit_viewport']);

    const selRes = await handle({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'meinter_get_selection', arguments: {} },
    });
    const selPayload = JSON.parse((selRes?.result as { content: Array<{ text: string }> }).content[0].text);
    expect(selPayload.loc).toEqual({ file: 'index.html', line: 4, col: 3 });

    const patchRes = await handle({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'meinter_apply_patch',
        arguments: {
          file: 'index.html',
          op: 'classes',
          line: 4,
          col: 3,
          additions: ['text-4xl'],
          removals: ['text-2xl'],
        },
      },
    });
    const patchPayload = JSON.parse((patchRes?.result as { content: Array<{ text: string }> }).content[0].text);
    expect(patchPayload.changed).toBe(true);
    expect(readFileSync(htmlPath, 'utf8')).toContain('class="text-white text-4xl"');

    const auditRes = await handle({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'meinter_audit_viewport', arguments: {} },
    });
    const auditPayload = JSON.parse((auditRes?.result as { content: Array<{ text: string }> }).content[0].text);
    expect(auditPayload.score).toBe(95);

    // Block path traversal cleanly
    const badRes = await handle({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'meinter_apply_patch',
        arguments: { file: '../secret.html', op: 'text', line: 1, col: 1, text: 'pwn' },
      },
    });
    expect((badRes?.result as { isError?: boolean }).isError).toBe(true);
  });
});
