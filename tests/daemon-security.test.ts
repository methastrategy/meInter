import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  escapeHtmlAttr,
  isAllowedOrigin,
  parseCookies,
  resolveSafePath,
  validateLoopbackTargetUrl,
  verifyToken,
} from '../daemon/security.ts';
import { createDaemonServer } from '../daemon/server.ts';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function rawUpgrade(port: number, reqPath: string, headers: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: reqPath,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version': '13',
        ...headers,
      },
    });
    req.on('response', (res) => {
      resolve(`HTTP ${res.statusCode}`);
      res.resume();
    });
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      resolve('UPGRADED');
    });
    req.on('error', reject);
    req.end();
  });
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('daemon security boundaries', () => {
  it('blocks path traversal, absolute paths, and null bytes', () => {
    const root = path.resolve('d:\\METHA\\meRepos\\MeAppsProject\\meInter');
    expect(() => resolveSafePath(root, '../secrets.txt', false)).toThrow();
    expect(() => resolveSafePath(root, 'C:\\Windows\\System32\\cmd.exe', false)).toThrow();
    expect(() => resolveSafePath(root, 'src/a\0b.ts', false)).toThrow();
    expect(resolveSafePath(root, 'src/main.ts', false)).toContain(path.join('src', 'main.ts'));
  });

  it('blocks symlinked parent directories when resolving non-existent target files', () => {
    const root = makeTempDir('meinter-root-');
    const outside = makeTempDir('meinter-out-');
    const linkPath = path.join(root, 'linked-out');
    symlinkSync(outside, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
    expect(() => resolveSafePath(root, 'linked-out/new-file.ts', true)).toThrow(/Symlink escape/i);
  });

  it('verifies daemon bearer tokens in constant time and checks Origin allowlist', () => {
    expect(verifyToken('secret-123', 'secret-123')).toBe(true);
    expect(verifyToken('secret-123', 'wrong')).toBe(false);
    expect(verifyToken('secret-123', undefined)).toBe(false);

    expect(isAllowedOrigin('http://localhost:5184')).toBe(true);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isAllowedOrigin('null')).toBe(false);
  });

  it('parses cookies and escapes HTML attribute values', () => {
    expect(parseCookies('a=1; meinter_proxy_session=tok%3D123; empty=')).toEqual({
      a: '1',
      meinter_proxy_session: 'tok=123',
      empty: '',
    });
    expect(escapeHtmlAttr(`a"b'c<d>&e`)).toBe('a&quot;b&#39;c&lt;d&gt;&amp;e');
  });

  it('restricts reverse-proxy targets strictly to loopback hosts', () => {
    expect(validateLoopbackTargetUrl('http://localhost:5173').hostname).toBe('localhost');
    expect(validateLoopbackTargetUrl('http://127.0.0.1:3000').hostname).toBe('127.0.0.1');
    expect(() => validateLoopbackTargetUrl('https://evil.example/api')).toThrow();
    expect(() => validateLoopbackTargetUrl('file:///etc/passwd')).toThrow();
  });

  it('enforces auth on /proxy/* subpaths, upgrade requests, and omits wildcard OPTIONS CORS', async () => {
    const workspace = makeTempDir('meinter-ws-');
    mkdirSync(path.join(workspace, 'src'), { recursive: true });
    writeFileSync(path.join(workspace, 'index.html'), '<html><body><h1>Hello</h1></body></html>', 'utf8');
    writeFileSync(path.join(workspace, 'src', 'app.js'), 'console.log("ok");', 'utf8');

    const { server, token } = createDaemonServer({ token: 'test-token-123', port: 0 });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Attach workspace
      const openRes = await fetch(`${base}/api/workspace/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-MeInter-Token': token },
        body: JSON.stringify({ rootDir: workspace, mode: 'builder' }),
      });
      expect(openRes.status).toBe(200);

      // OPTIONS without Origin must not emit wildcard ACAO
      const optRes = await fetch(`${base}/api/health`, { method: 'OPTIONS' });
      expect(optRes.status).toBe(204);
      expect(optRes.headers.get('access-control-allow-origin')).toBeNull();

      // Unauthenticated proxy subpath must be rejected
      const unauthSub = await fetch(`${base}/proxy/src/app.js`);
      expect(unauthSub.status).toBe(401);

      // Initial token-verified /proxy/ mints HttpOnly session cookie
      const proxyRoot = await fetch(`${base}/proxy/?token=${token}&nonce=n1`);
      expect(proxyRoot.status).toBe(200);
      const setCookie = proxyRoot.headers.get('set-cookie') ?? '';
      expect(setCookie).toContain('meinter_proxy_session=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Strict');
      const cookiePair = setCookie.split(';')[0];

      // Subpath succeeds with session cookie (no query token needed)
      const authSub = await fetch(`${base}/proxy/src/app.js`, { headers: { Cookie: cookiePair } });
      expect(authSub.status).toBe(200);
      expect(await authSub.text()).toContain('console.log("ok")');

      // Unauthenticated WS upgrade must return 401
      const wsStatus = await rawUpgrade(port, '/proxy/');
      expect(wsStatus).toBe('HTTP 401');

      // /api/events, /api/selection, /api/audit-result must reject unauthenticated requests
      expect((await fetch(`${base}/api/events`)).status).toBe(401);
      expect((await fetch(`${base}/api/selection`)).status).toBe(401);
      expect((await fetch(`${base}/api/audit-result`)).status).toBe(401);

      // Authenticated SSE /api/events streams fs.watch external disk changes
      const sseController = new AbortController();
      const sseRes = await fetch(`${base}/api/events`, {
        headers: { 'X-MeInter-Token': token },
        signal: sseController.signal,
      });
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
      const reader = sseRes.body!.getReader();
      const decoder = new TextDecoder();
      let streamText = '';
      const readUntil = async (needle: string, timeoutMs = 4000) => {
        const deadline = Date.now() + timeoutMs;
        while (!streamText.includes(needle) && Date.now() < deadline) {
          const { value, done } = await reader.read();
          if (done) break;
          streamText += decoder.decode(value, { stream: true });
        }
      };
      await readUntil('event: ready');
      expect(streamText).toContain('event: ready');
      writeFileSync(path.join(workspace, 'index.html'), '<html><body><h1>External</h1></body></html>', 'utf8');
      await readUntil('event: file-change');
      sseController.abort();
      expect(streamText).toContain('index.html');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
