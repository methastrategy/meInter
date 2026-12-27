/**
 * meInter v2 Local Loopback Daemon (Node 24 — zero external dependencies).
 * Run: `npm run daemon`
 *
 * Security invariants:
 * - Binds strictly to `127.0.0.1`
 * - Requires ephemeral random `X-MeInter-Token` (or `token` query param on proxy/iframe)
 * - Enforces Origin allowlist and sandboxed workspace-root file paths
 * - Never executes shell commands
 */

import http from 'node:http';
import crypto from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ALLOWED_ORIGINS,
  isAllowedOrigin,
  parseCookies,
  resolveSafePath,
  validateLoopbackTargetUrl,
  verifyToken,
} from './security.ts';
import {
  PROXY_SESSION_COOKIE,
  proxyHttpToDevServer,
  proxyWebSocketUpgrade,
  serveStaticWorkspaceHtml,
} from './proxy.ts';
import { getFrameBridgeScript } from '../src/code-engine/frame-bridge-script.ts';

const PORT = Number.parseInt(process.env.MEINTER_DAEMON_PORT ?? '5185', 10);
const HOST = '127.0.0.1';
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'target', '.next', '.turbo']);

interface ActiveWorkspace {
  mode: 'builder' | 'code-first';
  rootDir: string;
  targetUrl?: string;
  entryFile: string;
  name: string;
}

export interface DaemonServerOptions {
  token?: string;
  port?: number;
  host?: string;
  allowedOrigins?: Set<string>;
}

function detectKind(p: string): string {
  const lower = p.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  return 'other';
}

async function listWorkspaceFiles(rootDir: string, prefix = '', out: Array<{ path: string; kind: string; size: number }> = []) {
  if (out.length >= 250) return out;
  const entries = await readdir(path.join(rootDir, prefix), { withFileTypes: true });
  for (const entry of entries) {
    if (out.length >= 250) break;
    if (SKIP_DIRS.has(entry.name)) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      await listWorkspaceFiles(rootDir, rel, out);
    } else if (entry.isFile()) {
      const info = await stat(path.join(rootDir, rel));
      out.push({ path: rel.replace(/\\/g, '/'), kind: detectKind(rel), size: info.size });
    }
  }
  return out;
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 8 * 1024 * 1024) throw new Error('Payload too large');
    chunks.push(buf);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>;
}

function sendJson(res: http.ServerResponse, status: number, body: unknown, origin?: string): void {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'Content-Type, X-MeInter-Token';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function inferEntryFile(files: Array<{ path: string }>): string {
  const preferred = ['src/App.tsx', 'src/App.jsx', 'app/page.tsx', 'index.html'];
  for (const p of preferred) {
    if (files.some((f) => f.path === p)) return p;
  }
  return files[0]?.path ?? 'index.html';
}

export function createDaemonServer(options: DaemonServerOptions = {}) {
  const token = options.token ?? (process.env.MEINTER_DAEMON_TOKEN?.trim() || crypto.randomBytes(24).toString('hex'));
  const proxySessionSecret = crypto.randomBytes(24).toString('hex');
  const host = options.host ?? HOST;
  const port = options.port ?? PORT;
  const allowedOrigins = options.allowedOrigins ?? DEFAULT_ALLOWED_ORIGINS;
  let activeWorkspace: ActiveWorkspace | null = null;
  let lastNonce = 'meinter-default';
  let lastHostOrigin = '*';

  function isProxyAuthorized(req: http.IncomingMessage, providedToken: string | null | undefined): boolean {
    if (verifyToken(token, providedToken)) return true;
    const cookies = parseCookies(req.headers.cookie);
    return verifyToken(proxySessionSecret, cookies[PROXY_SESSION_COOKIE]);
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!isAllowedOrigin(origin, allowedOrigins)) {
      sendJson(res, 403, { error: 'Origin not allowed' });
      return;
    }

    if (req.method === 'OPTIONS') {
      const corsHeaders: Record<string, string> = {
        'Access-Control-Allow-Headers': 'Content-Type, X-MeInter-Token',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      };
      if (origin && isAllowedOrigin(origin, allowedOrigins)) {
        corsHeaders['Access-Control-Allow-Origin'] = origin;
      }
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url ?? '/', `http://${host}:${port}`);
    const headerToken = req.headers['x-meinter-token'];
    const queryToken = parsedUrl.searchParams.get('token');
    const providedToken = typeof headerToken === 'string' ? headerToken : queryToken;

    // Require valid daemon token or HttpOnly proxy session cookie on ALL /proxy/* routes
    if (parsedUrl.pathname === '/proxy' || parsedUrl.pathname.startsWith('/proxy/')) {
      if (!isProxyAuthorized(req, providedToken)) {
        sendJson(res, 401, { error: 'Invalid daemon token or proxy session' }, origin);
        return;
      }
      if (!activeWorkspace) {
        sendJson(res, 404, { error: 'No workspace attached' }, origin);
        return;
      }
      const isProxyRoot = parsedUrl.pathname === '/proxy' || parsedUrl.pathname === '/proxy/';
      const nonce = parsedUrl.searchParams.get('nonce') || lastNonce;
      if (isProxyRoot) {
        lastNonce = nonce;
        if (origin && isAllowedOrigin(origin, allowedOrigins)) lastHostOrigin = origin;
        if (verifyToken(token, providedToken)) {
          res.setHeader(
            'Set-Cookie',
            `${PROXY_SESSION_COOKIE}=${proxySessionSecret}; HttpOnly; SameSite=Strict; Path=/proxy`,
          );
        }
      }
      const bridgeScript = getFrameBridgeScript(lastNonce, lastHostOrigin);
      const subPath = parsedUrl.pathname.replace(/^\/proxy/, '') || '/';
      try {
        if (activeWorkspace.targetUrl) {
          const cleanSearch = new URLSearchParams(parsedUrl.searchParams);
          cleanSearch.delete('token');
          cleanSearch.delete('nonce');
          const qs = cleanSearch.toString();
          proxyHttpToDevServer(req, res, activeWorkspace.targetUrl, qs ? `${subPath}?${qs}` : subPath, bridgeScript);
        } else {
          await serveStaticWorkspaceHtml(res, activeWorkspace.rootDir, subPath, bridgeScript);
        }
      } catch (err) {
        if (!res.headersSent) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : 'Proxy error' }, origin);
        } else {
          res.destroy();
        }
      }
      return;
    }

    if (!verifyToken(token, providedToken)) {
      sendJson(res, 401, { error: 'Unauthorized: missing or invalid X-MeInter-Token' }, origin);
      return;
    }

    try {
      if (req.method === 'GET' && parsedUrl.pathname === '/api/health') {
        sendJson(res, 200, { ok: true, version: '2.0.0', hasWorkspace: Boolean(activeWorkspace) }, origin);
        return;
      }

      if (req.method === 'POST' && parsedUrl.pathname === '/api/workspace/open') {
        const body = await readJsonBody(req);
        const rootDir = String(body.rootDir ?? '').trim();
        const mode = body.mode === 'builder' ? 'builder' : 'code-first';
        const targetUrl = body.targetUrl ? String(body.targetUrl).trim() : undefined;
        if (!rootDir) {
          sendJson(res, 400, { error: 'rootDir is required' }, origin);
          return;
        }
        if (targetUrl) validateLoopbackTargetUrl(targetUrl);
        const resolvedRoot = path.resolve(rootDir);
        const files = await listWorkspaceFiles(resolvedRoot);
        const entryFile = inferEntryFile(files);
        activeWorkspace = {
          mode,
          rootDir: resolvedRoot,
          targetUrl,
          entryFile,
          name: path.basename(resolvedRoot),
        };
        sendJson(res, 200, {
          mode,
          backend: 'daemon',
          name: activeWorkspace.name,
          entryFile,
          files,
          rootDir: activeWorkspace.rootDir,
          targetUrl,
        }, origin);
        return;
      }

      if (req.method === 'POST' && parsedUrl.pathname === '/api/workspace/scaffold') {
        const body = await readJsonBody(req);
        const rawRoot = String(body.rootDir ?? '').trim();
        const entryFile = String(body.entryFile ?? 'index.html');
        const name = String(body.name ?? path.basename(rawRoot));
        const filesMap = body.files as Record<string, string> | undefined;
        if (!rawRoot || !filesMap || typeof filesMap !== 'object' || Array.isArray(filesMap)) {
          sendJson(res, 400, { error: 'rootDir and files are required' }, origin);
          return;
        }
        const rootDir = path.resolve(rawRoot);
        await mkdir(rootDir, { recursive: true });
        for (const [rel, content] of Object.entries(filesMap)) {
          const dest = resolveSafePath(rootDir, rel, true);
          await mkdir(path.dirname(dest), { recursive: true });
          await writeFile(dest, String(content), 'utf8');
        }
        const files = await listWorkspaceFiles(rootDir);
        activeWorkspace = { mode: 'builder', rootDir, entryFile, name };
        sendJson(res, 200, {
          mode: 'builder',
          backend: 'daemon',
          name,
          entryFile,
          files,
          rootDir,
        }, origin);
        return;
      }

      if (!activeWorkspace) {
        sendJson(res, 400, { error: 'No active workspace' }, origin);
        return;
      }

      if (req.method === 'GET' && parsedUrl.pathname === '/api/files') {
        const files = await listWorkspaceFiles(activeWorkspace.rootDir);
        sendJson(res, 200, { files }, origin);
        return;
      }

      if (req.method === 'GET' && parsedUrl.pathname === '/api/file') {
        const rel = parsedUrl.searchParams.get('path') ?? '';
        const safe = resolveSafePath(activeWorkspace.rootDir, rel);
        const content = await readFile(safe, 'utf8');
        sendJson(res, 200, { path: rel, content }, origin);
        return;
      }

      if (req.method === 'POST' && parsedUrl.pathname === '/api/patch') {
        const body = await readJsonBody(req);
        const rel = String(body.file ?? '');
        const after = String(body.after ?? '');
        const expectedBefore = typeof body.expectedBefore === 'string' ? body.expectedBefore : undefined;
        const safe = resolveSafePath(activeWorkspace.rootDir, rel);
        if (expectedBefore !== undefined) {
          const current = await readFile(safe, 'utf8');
          if (current !== expectedBefore) {
            sendJson(res, 409, { error: 'File changed on disk since last read; reload before patching' }, origin);
            return;
          }
        }
        await writeFile(safe, after, 'utf8');
        sendJson(res, 200, { ok: true, file: rel }, origin);
        return;
      }

      sendJson(res, 404, { error: 'Not found' }, origin);
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal daemon error' }, origin);
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    const parsedUrl = new URL(req.url ?? '/', `http://${host}:${port}`);
    const headerToken = req.headers['x-meinter-token'];
    const queryToken = parsedUrl.searchParams.get('token');
    const providedToken = typeof headerToken === 'string' ? headerToken : queryToken;

    if (!isAllowedOrigin(origin, allowedOrigins) || !isProxyAuthorized(req, providedToken)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    if (!activeWorkspace?.targetUrl) {
      socket.destroy();
      return;
    }
    proxyWebSocketUpgrade(req, socket, head, activeWorkspace.targetUrl);
  });

  return { server, token, proxySessionSecret, host, port };
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const { server, token, host, port } = createDaemonServer();
  server.listen(port, host, () => {
    console.log(`[meInter daemon] Listening on http://${host}:${port}`);
    console.log(`[meInter daemon] Token: ${token}`);
  });
}
