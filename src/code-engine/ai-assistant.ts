/**
 * AI Assistant & MCP Connect Helpers (v2.4.0).
 *
 * Security invariants:
 * - BYOK API keys live strictly in JS memory (never localStorage/sessionStorage/URLs).
 * - Endpoint URLs allow strictly remote `https:` (blocking SSRF metadata/private hosts)
 *   or loopback `http:`/`https:` (`127.0.0.1`, `localhost`, `::1`).
 * - Model outputs are parsed and strictly validated as allowlisted JSON patch ops
 *   (`classes`, `text`, `css-var`, `jsx-prop`) and never executed or applied blindly.
 */

import { buildAiContext, formatAiContextMarkdown } from './ai-context.js';
import type { AuditFinding, SelectedNodeInfo } from './types.js';

export type AiProvider = 'gemini' | 'openai-compat';

export type AiPatchOp =
  | {
      op: 'classes';
      file: string;
      line?: number;
      col?: number;
      targetId?: string;
      add?: string[];
      remove?: string[];
      replace?: string;
    }
  | {
      op: 'text';
      file: string;
      line?: number;
      col?: number;
      targetId?: string;
      text: string;
    }
  | {
      op: 'css-var';
      file: string;
      name: string;
      value: string;
      scope?: string;
    }
  | {
      op: 'jsx-prop';
      file: string;
      line?: number;
      col?: number;
      targetId?: string;
      prop: string;
      value: string | number | boolean | null;
    };

export interface CssVarContextEntry {
  name: string;
  value: string;
  scope?: string;
}

export interface EnhancedAiContextOptions {
  diff?: string;
  cssVars?: CssVarContextEntry[];
  auditFindings?: AuditFinding[];
  viewport?: number | { width: number; height?: number };
  parentChain?: string[];
}

export interface EndpointValidationResult {
  ok: boolean;
  url?: URL;
  isLoopback?: boolean;
  error?: string;
}

export type PatchValidationResult =
  | { ok: true; ops: AiPatchOp[]; summary?: string }
  | { ok: false; errors: string[] };

export interface RunByokPromptOptions {
  provider: AiProvider;
  endpoint: string;
  model: string;
  prompt: string;
  context: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export type RunByokPromptResult =
  | { ok: true; ops: AiPatchOp[]; summary?: string; rawText: string }
  | { ok: false; error: string; errors?: string[] };

export interface McpSnippetOptions {
  daemonUrl: string;
  mcpPath: string;
  serverName?: string;
}

const MAX_PATCH_OPS = 50;
const MAX_CLASS_TOKENS = 120;
const DEFAULT_TIMEOUT_MS = 30_000;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORBIDDEN_JSX_PROPS = new Set([
  'dangerouslysetinnerhtml',
  'innerhtml',
  'outerhtml',
  'srcdoc',
  'formaction',
]);

const SYSTEM_INSTRUCTIONS = [
  'You are a UI engineering assistant for meInter.',
  'Respond ONLY with strict JSON matching this schema (no prose, no scripts, no HTML blocks):',
  '{"summary":"short summary","ops":[...]}',
  'Allowed ops:',
  '1) {"op":"classes","file":"path","line":1,"col":1,"targetId":"id","add":["..."],"remove":["..."],"replace":"optional full class string"}',
  '2) {"op":"text","file":"path","line":1,"col":1,"targetId":"id","text":"plain text only"}',
  '3) {"op":"css-var","file":"path","name":"--token-name","value":"safe css value","scope":"@theme or :root"}',
  '4) {"op":"jsx-prop","file":"path","line":1,"col":1,"targetId":"id","prop":"propName","value":"string|number|boolean|null"}',
  'Never output <script>, inline event handlers (on*), dangerouslySetInnerHTML, path traversal (..), or arbitrary HTML.',
].join('\n');

// ---------------------------------------------------------------------------
// Memory-only BYOK API Key Storage (NEVER persisted to Web Storage)
// ---------------------------------------------------------------------------

let memoryApiKey = '';

export function setMemoryApiKey(key: string): void {
  memoryApiKey = typeof key === 'string' ? key.trim() : '';
}

export function getMemoryApiKey(): string {
  return memoryApiKey;
}

export function clearMemoryApiKey(): void {
  memoryApiKey = '';
}

// ---------------------------------------------------------------------------
// Endpoint Validation (Anti-SSRF)
// ---------------------------------------------------------------------------

function normalizeHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

function isLoopbackHost(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function isBlockedPrivateOrMetadataHost(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (host === '0.0.0.0' || host === '::' || host === 'metadata.google.internal' || host === 'metadata') {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 0) return true;
    if (a === 127) return false; // handled separately via isLoopbackHost
  }
  if (/^(fe80|fc|fd)/i.test(host) && host.includes(':')) {
    return true;
  }
  // Block IPv4-mapped IPv6 addresses (e.g. ::ffff:169.254.169.254 or ::ffff:a9fe:a9fe)
  if (/^::ffff:/i.test(host) || /^0:0:0:0:0:ffff:/i.test(host)) {
    return true;
  }
  return false;
}

export function validateAiEndpoint(endpoint: string): EndpointValidationResult {
  const trimmed = endpoint.trim();
  if (!trimmed) {
    return { ok: false, error: 'Endpoint URL is required.' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return { ok: false, error: 'Endpoint URL contains invalid control characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Endpoint URL is invalid.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Endpoint URL must not embed credentials.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: `Unsupported endpoint protocol "${parsed.protocol}". Use https: or loopback http:.`,
    };
  }

  const loopback = isLoopbackHost(parsed.hostname);
  if (parsed.protocol === 'http:' && !loopback) {
    return {
      ok: false,
      error: 'HTTP endpoints are restricted to loopback (127.0.0.1, localhost, ::1). Use https: for remote endpoints.',
    };
  }

  if (!loopback && isBlockedPrivateOrMetadataHost(parsed.hostname)) {
    return {
      ok: false,
      error: 'Private, link-local, and cloud metadata hosts are blocked.',
    };
  }

  return { ok: true, url: parsed, isLoopback: loopback };
}

// ---------------------------------------------------------------------------
// Enhanced Context Formatter (Copy AI Context + MCP Wizard + BYOK)
// ---------------------------------------------------------------------------

export function buildEnhancedAiContext(
  node: SelectedNodeInfo,
  opts: EnhancedAiContextOptions = {},
): string {
  const basePayload = buildAiContext(node, opts.diff);
  const sections: string[] = [formatAiContextMarkdown(basePayload)];

  if (opts.viewport !== undefined) {
    const label =
      typeof opts.viewport === 'number'
        ? `${opts.viewport}px`
        : opts.viewport.height
          ? `${opts.viewport.width}×${opts.viewport.height}px`
          : `${opts.viewport.width}px`;
    sections.push(`\n### Viewport\n- Width: \`${label}\``);
  }

  if (opts.parentChain && opts.parentChain.length > 0) {
    const chain = opts.parentChain.map((entry) => `\`${entry}\``).join(' → ');
    sections.push(`\n### Parent Chain\n- ${chain}`);
  }

  if (opts.cssVars && opts.cssVars.length > 0) {
    const rows = opts.cssVars.slice(0, 40).map((v) => {
      const scope = v.scope ? ` (${v.scope})` : '';
      return `- \`${v.name}\`: \`${v.value}\`${scope}`;
    });
    sections.push(`\n### CSS Variables (\`@theme\` / \`:root\`)\n${rows.join('\n')}`);
  }

  if (opts.auditFindings && opts.auditFindings.length > 0) {
    const rows = opts.auditFindings.slice(0, 20).map((f) => {
      const target = f.tag ? ` on \`<${f.tag}>\`` : '';
      return `- **[${f.severity.toUpperCase()}] \`${f.rule}\`**${target}: ${f.message} (fix: ${f.fixHint})`;
    });
    sections.push(`\n### Active Audit Findings\n${rows.join('\n')}`);
  }

  return sections.join('\n');
}

// ---------------------------------------------------------------------------
// Strict JSON Patch Op Schema Validator
// ---------------------------------------------------------------------------

function stripJsonFence(input: string): string {
  const trimmed = input.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function hasForbiddenKeyRecursive(value: unknown, seen = new Set<unknown>()): string | null {
  if (typeof value !== 'object' || value === null) return null;
  if (seen.has(value)) return 'Circular structure is not allowed.';
  seen.add(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = hasForbiddenKeyRecursive(item, seen);
      if (found) return found;
    }
    return null;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return `Forbidden property "${key}" detected.`;
    }
    const child = (value as Record<string, unknown>)[key];
    const found = hasForbiddenKeyRecursive(child, seen);
    if (found) return found;
  }
  return null;
}

function isSafeRelativeFilePath(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (/[\0\r\n]/.test(trimmed)) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[a-zA-Z]:/.test(trimmed)) {
    return false;
  }
  const normalized = trimmed.replace(/\\/g, '/');
  if (normalized.includes('//')) return false;
  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '..' || seg === '.')) {
    return false;
  }
  return true;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function containsUnsafeMarkupOrUri(value: string): boolean {
  const lower = value.toLowerCase();
  if (/[\0]/.test(value)) return true;
  if (/<\/?(?:script|iframe|object|embed|foreignobject|style|link|meta|base)\b/i.test(value)) {
    return true;
  }
  if (/\bon[a-z]+\s*=/i.test(value)) return true;
  if (/(?:javascript|vbscript)\s*:/i.test(lower)) return true;
  if (/data\s*:\s*text\/html/i.test(lower)) return true;
  return false;
}

function isSafeClassString(value: string): boolean {
  if (/[\0\r\n<>"'`]/.test(value)) return false;
  if (/(?:javascript|vbscript|expression\s*\(|url\s*\()/i.test(value)) return false;
  const tokens = value.trim().split(/\s+/).filter(Boolean);
  if (tokens.length > MAX_CLASS_TOKENS) return false;
  return tokens.every((tok) => /^[a-zA-Z0-9_:.\-\[\]()\/%#!]+$/.test(tok));
}

function isSafeClassTokenArray(raw: unknown): raw is string[] {
  if (!Array.isArray(raw) || raw.length > MAX_CLASS_TOKENS) return false;
  return raw.every((tok) => typeof tok === 'string' && tok.trim().length > 0 && !/\s/.test(tok) && isSafeClassString(tok));
}

function isSafeCssVarValue(value: string): boolean {
  if (!value.trim() || value.length > 300) return false;
  if (/[\0\r\n;<>{}]/.test(value)) return false;
  if (/\/\*|\*\//.test(value)) return false;
  if (/(?:@import|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html)/i.test(value)) {
    return false;
  }
  return true;
}

function isSafeJsxPropName(name: string): boolean {
  if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(name)) return false;
  const lower = name.toLowerCase();
  if (FORBIDDEN_JSX_PROPS.has(lower)) return false;
  // Block DOM event handlers (e.g. onClick, onload, onError)
  if (/^on[A-Z]/.test(name)) return false;
  if (/^on(?:click|dblclick|load|error|focus|blur|change|input|submit|keydown|keyup|keypress|mouse\w+|pointer\w+|touch\w+|animation\w+|transition\w+)$/i.test(name)) {
    return false;
  }
  return true;
}

function isSafeUrlPropValue(prop: string, value: string): boolean {
  const lowerProp = prop.toLowerCase();
  if (lowerProp === 'href' || lowerProp === 'src' || lowerProp === 'action') {
    const stripped = value.trim().replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
    if (stripped.startsWith('javascript:') || stripped.startsWith('vbscript:') || stripped.startsWith('data:text/html')) {
      return false;
    }
  }
  return !containsUnsafeMarkupOrUri(value);
}

function validateSingleOp(entry: unknown, index: number, errors: string[]): AiPatchOp | null {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    errors.push(`ops[${index}]: must be an object.`);
    return null;
  }
  const obj = entry as Record<string, unknown>;
  const op = obj.op;
  if (op !== 'classes' && op !== 'text' && op !== 'css-var' && op !== 'jsx-prop') {
    errors.push(`ops[${index}]: unsupported op "${String(op)}".`);
    return null;
  }

  if (!isSafeRelativeFilePath(obj.file)) {
    errors.push(`ops[${index}]: invalid or unsafe file path "${String(obj.file ?? '')}".`);
    return null;
  }
  const file = (obj.file as string).trim().replace(/\\/g, '/');

  const line = obj.line;
  const col = obj.col;
  if (line !== undefined && !isPositiveInt(line)) {
    errors.push(`ops[${index}]: "line" must be a positive integer.`);
    return null;
  }
  if (col !== undefined && !isPositiveInt(col)) {
    errors.push(`ops[${index}]: "col" must be a positive integer.`);
    return null;
  }
  if (obj.targetId !== undefined && (typeof obj.targetId !== 'string' || /[\0\r\n<>]/.test(obj.targetId))) {
    errors.push(`ops[${index}]: invalid "targetId".`);
    return null;
  }
  const targetId = typeof obj.targetId === 'string' && obj.targetId.trim() ? obj.targetId.trim() : undefined;

  if (op === 'classes') {
    const hasAdd = obj.add !== undefined;
    const hasRemove = obj.remove !== undefined;
    const hasReplace = obj.replace !== undefined;
    if (!hasAdd && !hasRemove && !hasReplace) {
      errors.push(`ops[${index}]: "classes" op requires at least one of add, remove, or replace.`);
      return null;
    }
    if (hasAdd && !isSafeClassTokenArray(obj.add)) {
      errors.push(`ops[${index}]: "add" must be an array of safe class tokens.`);
      return null;
    }
    if (hasRemove && !isSafeClassTokenArray(obj.remove)) {
      errors.push(`ops[${index}]: "remove" must be an array of safe class tokens.`);
      return null;
    }
    if (hasReplace && (typeof obj.replace !== 'string' || !isSafeClassString(obj.replace))) {
      errors.push(`ops[${index}]: "replace" contains invalid class tokens.`);
      return null;
    }
    return {
      op: 'classes',
      file,
      ...(line !== undefined ? { line } : {}),
      ...(col !== undefined ? { col } : {}),
      ...(targetId ? { targetId } : {}),
      ...(hasAdd ? { add: obj.add as string[] } : {}),
      ...(hasRemove ? { remove: obj.remove as string[] } : {}),
      ...(hasReplace ? { replace: obj.replace as string } : {}),
    };
  }

  if (op === 'text') {
    if (typeof obj.text !== 'string') {
      errors.push(`ops[${index}]: "text" op requires a string "text" field.`);
      return null;
    }
    if (obj.text.length > 4000) {
      errors.push(`ops[${index}]: "text" exceeds 4000 characters.`);
      return null;
    }
    if (containsUnsafeMarkupOrUri(obj.text)) {
      errors.push(`ops[${index}]: "text" contains forbidden HTML/script/URI payload.`);
      return null;
    }
    return {
      op: 'text',
      file,
      ...(line !== undefined ? { line } : {}),
      ...(col !== undefined ? { col } : {}),
      ...(targetId ? { targetId } : {}),
      text: obj.text,
    };
  }

  if (op === 'css-var') {
    if (typeof obj.name !== 'string' || !/^--[a-zA-Z0-9_-]{1,80}$/.test(obj.name)) {
      errors.push(`ops[${index}]: "css-var" name must match --token-name.`);
      return null;
    }
    if (typeof obj.value !== 'string' || !isSafeCssVarValue(obj.value)) {
      errors.push(`ops[${index}]: "css-var" value is unsafe or invalid.`);
      return null;
    }
    if (obj.scope !== undefined && (typeof obj.scope !== 'string' || !/^(@theme|:root|html|body)$/.test(obj.scope.trim()))) {
      errors.push(`ops[${index}]: "css-var" scope must be @theme, :root, html, or body.`);
      return null;
    }
    return {
      op: 'css-var',
      file,
      name: obj.name,
      value: obj.value.trim(),
      ...(typeof obj.scope === 'string' ? { scope: obj.scope.trim() } : {}),
    };
  }

  // op === 'jsx-prop'
  if (typeof obj.prop !== 'string' || !isSafeJsxPropName(obj.prop)) {
    errors.push(`ops[${index}]: "jsx-prop" name "${String(obj.prop ?? '')}" is disallowed.`);
    return null;
  }
  const val = obj.value;
  const isPrimitive =
    val === null ||
    typeof val === 'boolean' ||
    (typeof val === 'number' && Number.isFinite(val)) ||
    typeof val === 'string';
  if (!isPrimitive) {
    errors.push(`ops[${index}]: "jsx-prop" value must be string, number, boolean, or null.`);
    return null;
  }
  if (typeof val === 'string' && !isSafeUrlPropValue(obj.prop, val)) {
    errors.push(`ops[${index}]: "jsx-prop" value contains forbidden markup or URI.`);
    return null;
  }

  return {
    op: 'jsx-prop',
    file,
    ...(line !== undefined ? { line } : {}),
    ...(col !== undefined ? { col } : {}),
    ...(targetId ? { targetId } : {}),
    prop: obj.prop,
    value: val as string | number | boolean | null,
  };
}

export function validateAiPatchResponse(raw: unknown): PatchValidationResult {
  const errors: string[] = [];
  let parsed: unknown = raw;

  if (typeof raw === 'string') {
    const cleaned = stripJsonFence(raw);
    if (!cleaned) {
      return { ok: false, errors: ['Empty AI response.'] };
    }
    // Check raw JSON text for forbidden prototype keys before JSON.parse strips __proto__ behavior.
    if (/"(?:__proto__|constructor|prototype)"\s*:/.test(cleaned)) {
      return { ok: false, errors: ['Forbidden prototype-pollution key detected in JSON.'] };
    }
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return { ok: false, errors: ['AI response is not valid JSON.'] };
    }
  }

  const forbidden = hasForbiddenKeyRecursive(parsed);
  if (forbidden) {
    return { ok: false, errors: [forbidden] };
  }

  let rawOps: unknown;
  let summary: string | undefined;

  if (Array.isArray(parsed)) {
    rawOps = parsed;
  } else if (typeof parsed === 'object' && parsed !== null) {
    const record = parsed as Record<string, unknown>;
    rawOps = record.ops;
    if (record.summary !== undefined) {
      if (typeof record.summary !== 'string') {
        errors.push('"summary" must be a string.');
      } else if (containsUnsafeMarkupOrUri(record.summary)) {
        errors.push('"summary" contains unsafe markup or URI.');
      } else {
        summary = record.summary.slice(0, 500);
      }
    }
  } else {
    return { ok: false, errors: ['Expected JSON object with "ops" array or top-level array.'] };
  }

  if (!Array.isArray(rawOps)) {
    return { ok: false, errors: ['Missing or invalid "ops" array.'] };
  }
  if (rawOps.length > MAX_PATCH_OPS) {
    return { ok: false, errors: [`Too many patch ops (${rawOps.length} > ${MAX_PATCH_OPS}).`] };
  }

  const ops: AiPatchOp[] = [];
  for (let i = 0; i < rawOps.length; i++) {
    const validated = validateSingleOp(rawOps[i], i, errors);
    if (validated) ops.push(validated);
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, ops, ...(summary !== undefined ? { summary } : {}) };
}

// ---------------------------------------------------------------------------
// Provider Adapters (Gemini + OpenAI-compatible)
// ---------------------------------------------------------------------------

function extractGeminiText(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = (candidates[0] as { content?: { parts?: unknown } })?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((p) => (typeof (p as { text?: unknown }).text === 'string' ? (p as { text: string }).text : ''))
    .join('');
  return text.trim() || null;
}

function extractOpenAiText(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const content = (choices[0] as { message?: { content?: unknown } })?.message?.content;
  if (typeof content === 'string') return content.trim() || null;
  return null;
}

export async function runByokPrompt(opts: RunByokPromptOptions): Promise<RunByokPromptResult> {
  const endpointCheck = validateAiEndpoint(opts.endpoint);
  if (!endpointCheck.ok || !endpointCheck.url) {
    return { ok: false, error: endpointCheck.error ?? 'Invalid endpoint URL.' };
  }

  const apiKey = (opts.apiKey ?? getMemoryApiKey()).trim();
  if (!endpointCheck.isLoopback && !apiKey) {
    return { ok: false, error: 'An API key is required in memory for remote AI endpoints.' };
  }

  const model = opts.model.trim();
  if (!model) {
    return { ok: false, error: 'Model name is required.' };
  }

  const userPrompt = opts.prompt.trim();
  if (!userPrompt) {
    return { ok: false, error: 'Prompt must not be empty.' };
  }

  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return { ok: false, error: 'fetch API is unavailable in this environment.' };
  }

  const timeoutMs = Math.max(1000, Math.min(120_000, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let url = endpointCheck.url.toString();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    let body: unknown;

    if (opts.provider === 'gemini') {
      if (apiKey) headers['x-goog-api-key'] = apiKey;
      body = {
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
        contents: [
          {
            role: 'user',
            parts: [{ text: `${opts.context}\n\n### User Request\n${userPrompt}` }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      };
    } else {
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      body = {
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SYSTEM_INSTRUCTIONS },
          { role: 'user', content: `${opts.context}\n\n### User Request\n${userPrompt}` },
        ],
      };
    }

    const res = await fetchFn(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, error: `AI provider returned HTTP ${res.status}.` };
    }

    const data: unknown = await res.json();
    const rawText = opts.provider === 'gemini' ? extractGeminiText(data) : extractOpenAiText(data);
    if (!rawText) {
      return { ok: false, error: 'AI provider response did not contain text content.' };
    }

    const validation = validateAiPatchResponse(rawText);
    if (!validation.ok) {
      return {
        ok: false,
        error: `Invalid AI patch response: ${validation.errors[0] ?? 'schema validation failed.'}`,
        errors: validation.errors,
      };
    }

    return {
      ok: true,
      ops: validation.ops,
      ...(validation.summary !== undefined ? { summary: validation.summary } : {}),
      rawText,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: `AI request timed out after ${timeoutMs}ms.` };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'AI request failed.' };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// MCP Connect Config Snippet Generator (Zero Embedded Tokens)
// ---------------------------------------------------------------------------

export function buildMcpConfigSnippet(opts: McpSnippetOptions): string {
  const serverName = (opts.serverName?.trim() || 'meinter').replace(/[^a-zA-Z0-9_-]/g, '-');
  const trimmedUrl = opts.daemonUrl.trim();
  const checked = validateAiEndpoint(trimmedUrl);
  const safeDaemonUrl = checked.ok && checked.url && checked.isLoopback
    ? checked.url.origin
    : 'http://127.0.0.1:5185';
  const safeMcpPath = opts.mcpPath.trim().replace(/[\r\n\0]/g, '') || './dist/mcp-server.mjs';

  const config = {
    mcpServers: {
      [serverName]: {
        command: 'node',
        args: [safeMcpPath],
        env: {
          MEINTER_DAEMON_URL: safeDaemonUrl,
        },
      },
    },
  };

  return JSON.stringify(config, null, 2);
}
