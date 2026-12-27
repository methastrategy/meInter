/**
 * Loopback Reverse Proxy + Zero-Touch HTML/Bridge Injector for meInter Daemon.
 * Supports:
 * - Static Builder local folder serving (with in-memory `data-meinter-id` + bridge script)
 * - Live dev-server HTTP reverse proxy (strips X-Frame-Options/CSP frame-ancestors on loopback)
 * - WebSocket upgrade tunneling for Vite HMR inside the isolated iframe
 */

import http from 'node:http';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { escapeHtmlAttr, resolveSafePath, validateLoopbackTargetUrl } from './security.ts';

export const PROXY_SESSION_COOKIE = 'meinter_proxy_session';

function buildUpstreamHeaders(
  headers: http.IncomingHttpHeaders,
  targetHost: string,
  extra: Record<string, string> = {},
): http.OutgoingHttpHeaders {
  const out: http.OutgoingHttpHeaders = { ...headers, host: targetHost, ...extra };
  delete out['x-meinter-token'];
  if (typeof out.cookie === 'string') {
    const filtered = out.cookie
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part && !part.startsWith(`${PROXY_SESSION_COOKIE}=`))
      .join('; ');
    if (filtered) out.cookie = filtered;
    else delete out.cookie;
  }
  return out;
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
]);
const SKIP_TAGS = new Set([
  'html', 'head', 'meta', 'link', 'title', 'script', 'style', 'noscript', 'base', 'br', 'hr',
]);

function offsetToLineCol(source: string, offset: number): { line: number; col: number } {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < offset; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, col: offset - lastNl };
}

function injectHtmlIds(source: string, filePath: string): string {
  const edits: Array<{ start: number; end: number; text: string }> = [];
  let i = 0;
  while (i < source.length) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith('<!', lt) || source.startsWith('<?', lt) || source[lt + 1] === '/') {
      const end = source.indexOf('>', lt + 1);
      i = end === -1 ? source.length : end + 1;
      continue;
    }
    const nameMatch = /^<([a-zA-Z][a-zA-Z0-9-]*)/.exec(source.slice(lt, lt + 40));
    if (!nameMatch) {
      i = lt + 1;
      continue;
    }
    const tag = nameMatch[1].toLowerCase();
    let quote: string | null = null;
    let gt = -1;
    for (let j = lt + nameMatch[0].length; j < source.length; j++) {
      const ch = source[j];
      if (quote) {
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') {
        gt = j;
        break;
      }
    }
    if (gt === -1) break;
    const tagText = source.slice(lt, gt + 1);
    if (!SKIP_TAGS.has(tag) && !/\bdata-meinter-id\s*=/.test(tagText)) {
      const { line, col } = offsetToLineCol(source, lt);
      const id = `${filePath.replace(/\\/g, '/')}:${line}:${col}`;
      const selfClosing = tagText.endsWith('/>') || VOID_TAGS.has(tag);
      const insertAt = selfClosing && source.slice(gt - 1, gt + 1) === '/>' ? gt - 1 : gt;
      edits.push({ start: insertAt, end: insertAt, text: ` data-meinter-id="${escapeHtmlAttr(id)}"` });
    }
    if (tag === 'script' || tag === 'style') {
      const rest = source.slice(gt + 1);
      const cm = new RegExp(`</${tag}\\s*>`, 'i').exec(rest);
      i = cm ? gt + 1 + cm.index + cm[0].length : source.length;
      continue;
    }
    i = gt + 1;
  }

  edits.sort((a, b) => b.start - a.start);
  let out = source;
  for (const e of edits) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  return out;
}

function injectBridge(html: string, bridgeScript: string): string {
  const tag = `<script data-meinter-bridge>${bridgeScript}</script>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, () => `${tag}\n</body>`);
  return `${html}\n${tag}`;
}

export async function serveStaticWorkspaceHtml(
  res: http.ServerResponse,
  rootDir: string,
  reqPath: string,
  bridgeScript: string,
): Promise<void> {
  const cleanRel = reqPath === '/' || reqPath === '' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const fullPath = resolveSafePath(rootDir, cleanRel);
  const data = await readFile(fullPath);
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_MAP[ext] ?? 'application/octet-stream';

  if (ext === '.html' || ext === '.htm') {
    const raw = data.toString('utf8');
    const injected = injectBridge(injectHtmlIds(raw, cleanRel), bridgeScript);
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(injected);
    return;
  }

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(data);
}

export function proxyHttpToDevServer(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  targetBase: string,
  upstreamPath: string,
  bridgeScript: string,
): void {
  const target = validateLoopbackTargetUrl(targetBase);
  const client = target.protocol === 'https:' ? https : http;
  const proxyReq = client.request(
    {
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: upstreamPath,
      headers: buildUpstreamHeaders(req.headers, target.host, {
        'accept-encoding': 'identity',
      }),
    },
    (proxyRes) => {
      const headers = { ...proxyRes.headers };
      delete headers['x-frame-options'];
      delete headers['content-security-policy'];
      delete headers['content-security-policy-report-only'];

      const contentType = String(headers['content-type'] ?? '').toLowerCase();
      if (contentType.includes('text/html')) {
        const chunks: Buffer[] = [];
        proxyRes.on('data', (chunk: Buffer) => chunks.push(chunk));
        proxyRes.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          const injected = injectBridge(injectHtmlIds(raw, 'index.html'), bridgeScript);
          delete headers['content-length'];
          res.writeHead(proxyRes.statusCode ?? 200, {
            ...headers,
            'cache-control': 'no-store',
            'referrer-policy': 'no-referrer',
          });
          res.end(injected);
        });
        return;
      }

      res.writeHead(proxyRes.statusCode ?? 200, {
        ...headers,
        'referrer-policy': 'no-referrer',
      });
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Proxy upstream error: ${err.message}` }));
    } else {
      res.destroy(err);
    }
  });

  req.pipe(proxyReq);
}

export function proxyWebSocketUpgrade(
  req: http.IncomingMessage,
  socket: Duplex,
  head: Buffer,
  targetBase: string,
): void {
  const target = validateLoopbackTargetUrl(targetBase);
  const client = target.protocol === 'https:' ? https : http;
  const proxyReq = client.request({
    hostname: target.hostname,
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    method: 'GET',
    path: (req.url ?? '/').replace(/^\/proxy/, '') || '/',
    headers: buildUpstreamHeaders(req.headers, target.host),
  });

  proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
    socket.on('error', () => proxySocket.destroy());
    proxySocket.on('error', () => socket.destroy());
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\n` +
        Object.entries(proxyRes.headers)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}\r\n`)
          .join('') +
        `\r\n`,
    );
    if (proxyHead.length) socket.write(proxyHead);
    if (head.length) proxySocket.write(head);
    proxySocket.pipe(socket);
    socket.pipe(proxySocket);
  });

  proxyReq.on('error', () => socket.destroy());
  proxyReq.end();
}
