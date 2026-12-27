/**
 * @meinter/mcp — Zero-dependency local stdio MCP server (JSON-RPC 2.0).
 *
 * Tools:
 * - `meinter_get_selection`: Read live selected element from the running meInter daemon.
 * - `meinter_apply_patch`: Apply surgical HTML/JSX/CSS range patches (classes, text, css-var, jsx-prop, delete, duplicate)
 *   with optimistic `expectedBefore` conflict checks and strict sandbox path validation.
 * - `meinter_audit_viewport`: Return live viewport AuditReport from the daemon or lint a stylesheet file statically.
 *
 * Security invariants:
 * - `stdout` carries strictly JSON-RPC frames; diagnostic logs go exclusively to `stderr`.
 * - Never prints bearer tokens; restricts daemon URLs strictly to loopback (`validateLoopbackTargetUrl`).
 * - Blocks path traversal, symlink escapes (`resolveSafePath`), and `dangerouslySetInnerHTML`.
 */

import crypto from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { resolveSafePath, validateLoopbackTargetUrl } from '../daemon/security.ts';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface McpServerOptions {
  daemonUrl?: string;
  daemonToken?: string;
  workspaceRoot?: string;
}

const TOOL_DEFINITIONS = [
  {
    name: 'meinter_get_selection',
    description: 'Return the currently selected UI element (file, line, col, tag, classes, computedStyles, snippet) from the running meInter Studio daemon.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'meinter_apply_patch',
    description: 'Apply a surgical UTF-16 range patch directly to HTML, JSX/TSX, or CSS source files with optimistic conflict protection.',
    inputSchema: {
      type: 'object',
      required: ['file', 'op'],
      properties: {
        file: { type: 'string', description: 'Workspace-relative file path' },
        op: {
          type: 'string',
          enum: ['classes', 'text', 'css-var', 'jsx-prop', 'delete', 'duplicate'],
        },
        line: { type: 'integer', minimum: 1 },
        col: { type: 'integer', minimum: 1 },
        additions: { type: 'array', items: { type: 'string' } },
        removals: { type: 'array', items: { type: 'string' } },
        text: { type: 'string' },
        varName: { type: 'string' },
        varValue: { type: 'string' },
        scope: { type: 'string' },
        propName: { type: 'string' },
        propKind: { type: 'string', enum: ['string', 'number', 'boolean', 'remove'] },
        propValue: {},
        expectedBefore: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'meinter_audit_viewport',
    description: 'Return the latest live WCAG/Anti-Slop AuditReport from meInter Studio, or scan a CSS file statically when `file` is passed.',
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'Optional workspace-relative CSS file for static motion lint' },
      },
      additionalProperties: false,
    },
  },
] as const;

function logErr(entryPoint: string, message: string, correlationId?: string): void {
  const rec = {
    level: 'info',
    entryPoint,
    correlationId: correlationId ?? crypto.randomUUID(),
    message,
    ts: Date.now(),
  };
  process.stderr.write(`${JSON.stringify(rec)}\n`);
}

function toolOk(payload: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}

function toolErr(message: string): { isError: true; content: Array<{ type: 'text'; text: string }> } {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function validateSafeRelFile(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.includes('\0')) {
    throw new Error('Invalid relative file path');
  }
  const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (path.isAbsolute(raw) || /^[a-zA-Z]:/.test(raw) || normalized.split('/').includes('..')) {
    throw new Error('Path traversal outside workspace root blocked');
  }
  return normalized;
}

function detectFileKind(file: string): 'html' | 'tsx' | 'jsx' | 'css' | 'other' {
  const lower = file.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.css')) return 'css';
  return 'other';
}

export function createMcpHandler(options: McpServerOptions = {}) {
  const rawDaemonUrl = options.daemonUrl ?? process.env.MEINTER_DAEMON_URL?.trim() ?? '';
  const daemonToken = options.daemonToken ?? process.env.MEINTER_DAEMON_TOKEN?.trim() ?? '';
  const workspaceRoot = options.workspaceRoot ?? process.env.MEINTER_WORKSPACE_ROOT?.trim() ?? '';
  const daemonUrl = rawDaemonUrl ? validateLoopbackTargetUrl(rawDaemonUrl).origin : '';

  async function daemonFetch(route: string, init: RequestInit = {}): Promise<Response> {
    if (!daemonUrl || !daemonToken) {
      throw new Error('MEINTER_DAEMON_URL and MEINTER_DAEMON_TOKEN are required to contact the running daemon');
    }
    return fetch(`${daemonUrl}${route}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'X-MeInter-Token': daemonToken,
        ...(init.headers ?? {}),
      },
    });
  }

  async function readWorkspaceFile(rel: string): Promise<string> {
    if (daemonUrl && daemonToken) {
      const res = await daemonFetch(`/api/file?path=${encodeURIComponent(rel)}`);
      if (!res.ok) throw new Error(`Failed to read ${rel} from daemon (HTTP ${res.status})`);
      const data = (await res.json()) as { content: string };
      return data.content;
    }
    if (!workspaceRoot) {
      throw new Error('Configure MEINTER_DAEMON_URL + MEINTER_DAEMON_TOKEN or MEINTER_WORKSPACE_ROOT');
    }
    const safe = resolveSafePath(workspaceRoot, rel);
    return readFile(safe, 'utf8');
  }

  async function writeWorkspaceFile(rel: string, after: string, expectedBefore?: string): Promise<void> {
    if (daemonUrl && daemonToken) {
      const res = await daemonFetch('/api/patch', {
        method: 'POST',
        body: JSON.stringify({ file: rel, after, expectedBefore }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Patch write failed (HTTP ${res.status})`);
      }
      return;
    }
    if (!workspaceRoot) {
      throw new Error('Configure MEINTER_DAEMON_URL + MEINTER_DAEMON_TOKEN or MEINTER_WORKSPACE_ROOT');
    }
    const safe = resolveSafePath(workspaceRoot, rel);
    if (expectedBefore !== undefined) {
      const cur = await readFile(safe, 'utf8');
      if (cur !== expectedBefore) {
        throw new Error('File changed on disk since last read; reload before patching');
      }
    }
    await writeFile(safe, after, 'utf8');
  }

  async function runTool(name: string, args: Record<string, unknown>) {
    if (name === 'meinter_get_selection') {
      const res = await daemonFetch('/api/selection');
      if (!res.ok) throw new Error(`Daemon returned HTTP ${res.status} on /api/selection`);
      const data = (await res.json()) as { selection: unknown };
      if (!data.selection) return toolOk({ selection: null, message: 'No element currently selected in meInter Studio.' });
      return toolOk(data.selection);
    }

    if (name === 'meinter_audit_viewport') {
      if (typeof args.file === 'string' && args.file.trim()) {
        const rel = validateSafeRelFile(args.file);
        const css = await readWorkspaceFile(rel);
        const { detectMotionViolations } = await import('../src/code-engine/motion-compiler.js');
        const violations = detectMotionViolations({ css });
        return toolOk({ file: rel, violations });
      }
      const res = await daemonFetch('/api/audit-result');
      if (!res.ok) throw new Error(`Daemon returned HTTP ${res.status} on /api/audit-result`);
      const data = (await res.json()) as { report: unknown };
      if (!data.report) return toolOk({ report: null, message: 'No live audit report recorded yet.' });
      return toolOk(data.report);
    }

    if (name === 'meinter_apply_patch') {
      const rel = validateSafeRelFile(args.file);
      const op = String(args.op ?? '');
      const expectedBefore = typeof args.expectedBefore === 'string' ? args.expectedBefore : undefined;
      const before = await readWorkspaceFile(rel);
      const kind = detectFileKind(rel);

      let result: { file: string; after: string; diff: string; changed: boolean; skippedReason?: string };
      if (op === 'css-var') {
        const varName = String(args.varName ?? '');
        const varValue = String(args.varValue ?? '');
        const scope = typeof args.scope === 'string' ? args.scope : undefined;
        const { patchCssVariable } = await import('../src/code-engine/css-patcher.js');
        result = patchCssVariable(before, rel, varName, varValue, { scope, createBlock: true });
      } else {
        const line = Number(args.line);
        const col = Number(args.col);
        if (!Number.isInteger(line) || line < 1 || !Number.isInteger(col) || col < 1) {
          return toolErr('Integer `line` >= 1 and `col` >= 1 are required for DOM/JSX patches.');
        }

        if (kind === 'html') {
          const htmlPatcher = await import('../src/code-engine/html-patcher.js');
          if (op === 'classes') {
            const additions = Array.isArray(args.additions) ? args.additions.map(String) : [];
            const removals = Array.isArray(args.removals) ? args.removals.map(String) : [];
            result = htmlPatcher.patchHtmlClasses(before, rel, line, col, additions, removals);
          } else if (op === 'text') {
            result = htmlPatcher.patchHtmlText(before, rel, line, col, String(args.text ?? ''));
          } else if (op === 'delete') {
            result = htmlPatcher.deleteHtmlNode(before, rel, line, col);
          } else if (op === 'duplicate') {
            result = htmlPatcher.duplicateHtmlNode(before, rel, line, col);
          } else {
            return toolErr(`Operation "${op}" is not supported on HTML files.`);
          }
        } else if (kind === 'tsx' || kind === 'jsx') {
          const astPatcher = await import('../src/code-engine/ast-patcher.js');
          if (op === 'classes') {
            const additions = Array.isArray(args.additions) ? args.additions.map(String) : [];
            const removals = Array.isArray(args.removals) ? args.removals.map(String) : [];
            result = astPatcher.patchJsxClasses(before, rel, line, col, additions, removals);
          } else if (op === 'text') {
            result = astPatcher.patchJsxText(before, rel, line, col, String(args.text ?? ''));
          } else if (op === 'jsx-prop') {
            const propName = String(args.propName ?? '');
            const propKind = String(args.propKind ?? 'string');
            if (propKind === 'remove') {
              result = astPatcher.patchJsxProp(before, rel, line, col, propName, { kind: 'remove' });
            } else if (propKind === 'number') {
              result = astPatcher.patchJsxProp(before, rel, line, col, propName, { kind: 'number', value: Number(args.propValue) });
            } else if (propKind === 'boolean') {
              result = astPatcher.patchJsxProp(before, rel, line, col, propName, { kind: 'boolean', value: Boolean(args.propValue) });
            } else {
              result = astPatcher.patchJsxProp(before, rel, line, col, propName, { kind: 'string', value: String(args.propValue ?? '') });
            }
          } else if (op === 'delete') {
            result = astPatcher.deleteJsxNode(before, rel, line, col);
          } else if (op === 'duplicate') {
            result = astPatcher.duplicateJsxNode(before, rel, line, col);
          } else {
            return toolErr(`Operation "${op}" is not supported on JSX/TSX files.`);
          }
        } else {
          return toolErr(`Unsupported file kind for op "${op}": ${rel}`);
        }
      }

      if (result.changed) {
        await writeWorkspaceFile(rel, result.after, expectedBefore ?? before);
      }
      return toolOk({
        ok: true,
        file: result.file,
        changed: result.changed,
        skippedReason: result.skippedReason,
        diff: result.diff,
      });
    }

    return toolErr(`Unknown tool: ${name}`);
  }

  return async function handleMessage(msg: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return {
        jsonrpc: '2.0',
        id: msg?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
      };
    }

    // Notifications carry no id and expect no response
    if (msg.id === undefined) return null;

    if (msg.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'meinter-mcp', version: '2.2.0' },
        },
      };
    }

    if (msg.method === 'ping') {
      return { jsonrpc: '2.0', id: msg.id, result: {} };
    }

    if (msg.method === 'tools/list') {
      return { jsonrpc: '2.0', id: msg.id, result: { tools: TOOL_DEFINITIONS } };
    }

    if (msg.method === 'tools/call') {
      const toolName = String(msg.params?.name ?? '');
      const toolArgs = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = await runTool(toolName, toolArgs);
        return { jsonrpc: '2.0', id: msg.id, result };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: toolErr(err instanceof Error ? err.message : 'Tool execution error'),
        };
      }
    }

    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `Method not found: ${msg.method}` },
    };
  };
}

export function startMcpStdioServer(options: McpServerOptions = {}): void {
  const handle = createMcpHandler(options);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  logErr('mcp-stdio', 'meinter-mcp stdio server ready');

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: JsonRpcRequest;
    try {
      parsed = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
      return;
    }
    void handle(parsed).then((resp) => {
      if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
    });
  });
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  startMcpStdioServer();
}
