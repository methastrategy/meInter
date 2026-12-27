/**
 * Lazy-loaded AI & MCP Modal (3 tabs):
 * 1) MCP Connect Wizard (zero-cloud, uses built-in `dist/mcp-server.mjs`)
 * 2) Enhanced AI Context (node + CSS vars + audit findings + viewport)
 * 3) BYOK Assistant (memory-only API key + strict schema check + mandatory Diff Preview)
 *
 * Security invariants:
 * - Zero raw innerHTML sinks — strictly createElement / textContent / replaceChildren.
 * - API keys live strictly in JS memory via ai-assistant.ts (never web storage).
 */

import {
  buildEnhancedAiContext,
  buildMcpConfigSnippet,
  clearMemoryApiKey,
  getMemoryApiKey,
  runByokPrompt,
  setMemoryApiKey,
  validateAiEndpoint,
  type AiPatchOp,
  type AiProvider,
  type CssVarContextEntry,
} from '../code-engine/ai-assistant.js';
import type { AuditReport, SelectedNodeInfo } from '../code-engine/types.js';
import { openModal } from '../ui/modals.js';

export type AiModalTab = 'mcp' | 'context' | 'byok';

export interface AiPatchPreviewItem {
  file: string;
  diff: string;
  opCount: number;
}

export interface AiModalOptions {
  initialTab?: AiModalTab;
  daemonUrl?: string;
  selectedNode: SelectedNodeInfo | null;
  latestDiff?: string;
  cssVars?: CssVarContextEntry[];
  auditReport?: AuditReport | null;
  viewportWidth?: number;
  onCopy: (text: string, label: string) => void;
  onPreviewOps: (ops: AiPatchOp[]) => Promise<AiPatchPreviewItem[]>;
  onApplyOps: (ops: AiPatchOp[], summary?: string) => Promise<void>;
}

const DEFAULT_GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const DEFAULT_OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';

export function openAiModal(opts: AiModalOptions): void {
  const body = document.createElement('div');
  body.className = 'mi-form-stack';

  const tabs = document.createElement('div');
  tabs.className = 'mi-ed-tabs';
  const tabDefs: ReadonlyArray<{ id: AiModalTab; label: string }> = [
    { id: 'mcp', label: 'MCP Wizard' },
    { id: 'context', label: 'AI Context' },
    { id: 'byok', label: 'BYOK Assistant' },
  ];
  const tabBtns = new Map<AiModalTab, HTMLButtonElement>();
  const pane = document.createElement('div');
  pane.className = 'mi-form-stack';

  let activeTab: AiModalTab = opts.initialTab ?? 'mcp';
  let provider: AiProvider = 'gemini';
  let endpoint = DEFAULT_GEMINI_ENDPOINT;
  let model = 'gemini-2.5-flash';
  let pendingOps: AiPatchOp[] | null = null;
  let pendingSummary: string | undefined;
  let pendingPreviews: AiPatchPreviewItem[] = [];

  const contextMd = opts.selectedNode
    ? buildEnhancedAiContext(opts.selectedNode, {
        diff: opts.latestDiff || undefined,
        cssVars: opts.cssVars,
        auditFindings: opts.auditReport?.findings,
        viewport: opts.viewportWidth,
      })
    : 'Select an element on the canvas to generate node-scoped AI context.';

  for (const def of tabDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mi-ed-tab';
    btn.textContent = def.label;
    btn.addEventListener('click', () => {
      activeTab = def.id;
      render();
    });
    tabBtns.set(def.id, btn);
    tabs.append(btn);
  }

  body.append(tabs, pane);

  const modal = openModal({
    title: 'AI & MCP Studio',
    size: 'lg',
    body,
  });

  function render(): void {
    for (const [id, btn] of tabBtns) {
      btn.classList.toggle('is-active', id === activeTab);
    }
    pane.replaceChildren();

    if (activeTab === 'mcp') {
      renderMcpTab();
      return;
    }
    if (activeTab === 'context') {
      renderContextTab();
      return;
    }
    renderByokTab();
  }

  function renderMcpTab(): void {
    const note = document.createElement('p');
    note.className = 'mi-motion-note';
    note.style.marginTop = '0';
    note.textContent = 'Connect Antigravity, Claude Desktop, Cursor, or Codex directly to meInter via stdio MCP (zero cloud, no API tokens written to web storage).';

    const daemonField = makeInput('Daemon URL (loopback)', opts.daemonUrl || 'http://127.0.0.1:5185');
    const pathField = makeInput('Path to dist/mcp-server.mjs', 'M:/METHA/meRepos/MeAppsProject/meInter/dist/mcp-server.mjs');
    const nameField = makeInput('Server Name', 'meinter');

    const pre = document.createElement('pre');
    pre.className = 'mi-diff-pre';
    pre.style.maxHeight = '220px';

    const updateSnippet = () => {
      pre.textContent = buildMcpConfigSnippet({
        daemonUrl: daemonField.input.value.trim() || 'http://127.0.0.1:5185',
        mcpPath: pathField.input.value.trim() || 'dist/mcp-server.mjs',
        serverName: nameField.input.value.trim() || 'meinter',
      });
    };
    daemonField.input.addEventListener('input', updateSnippet);
    pathField.input.addEventListener('input', updateSnippet);
    nameField.input.addEventListener('input', updateSnippet);
    updateSnippet();

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'flex-end';
    row.style.gap = '8px';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mi-btn mi-btn-primary';
    copyBtn.textContent = 'Copy MCP JSON Snippet';
    copyBtn.addEventListener('click', () => opts.onCopy(pre.textContent ?? '', 'MCP config snippet'));
    row.append(copyBtn);

    const hint = document.createElement('p');
    hint.className = 'mi-motion-note';
    hint.textContent = 'Run npm run mcp:build once if dist/mcp-server.mjs is missing. Pass MEINTER_DAEMON_TOKEN in your local agent environment.';

    pane.append(note, daemonField.wrap, pathField.wrap, nameField.wrap, pre, hint, row);
  }

  function renderContextTab(): void {
    const note = document.createElement('p');
    note.className = 'mi-motion-note';
    note.style.marginTop = '0';
    note.textContent = 'Includes selected element, computed styles, CSS variables, active Audit findings, viewport width, and latest unified diff.';

    const pre = document.createElement('pre');
    pre.className = 'mi-diff-pre';
    pre.style.maxHeight = '300px';
    pre.style.whiteSpace = 'pre-wrap';
    pre.textContent = contextMd;

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'flex-end';
    row.style.gap = '8px';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mi-btn mi-btn-primary';
    copyBtn.textContent = 'Copy Enhanced Context';
    copyBtn.disabled = !opts.selectedNode;
    copyBtn.addEventListener('click', () => opts.onCopy(contextMd, 'Enhanced AI Context'));
    row.append(copyBtn);

    pane.append(note, pre, row);
  }

  function renderByokTab(): void {
    const securityNote = document.createElement('div');
    securityNote.className = 'mi-readonly-banner';
    securityNote.style.marginBottom = '0';
    securityNote.textContent = 'Memory-only API key (cleared on tab close — never saved to localStorage/sessionStorage). Remote URLs require https:// (or local loopback http://127.0.0.1 for Ollama/LM Studio). Every patch requires Diff Preview approval.';

    const provRow = document.createElement('div');
    provRow.className = 'mi-chip-group';
    for (const def of [
      { id: 'gemini' as const, label: 'Gemini API' },
      { id: 'openai-compat' as const, label: 'OpenAI-Compat / Local' },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mi-chip${provider === def.id ? ' is-active' : ''}`;
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        provider = def.id;
        endpoint = def.id === 'gemini' ? DEFAULT_GEMINI_ENDPOINT : DEFAULT_OPENAI_ENDPOINT;
        model = def.id === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini';
        render();
      });
      provRow.append(btn);
    }

    const epField = makeInput('Endpoint URL', endpoint);
    const modelField = makeInput('Model', model);
    const keyField = makeInput('API Key (memory only)', getMemoryApiKey(), 'password');
    keyField.input.placeholder = 'Optional for localhost Ollama/LM Studio';
    keyField.input.autocomplete = 'off';

    const keyBar = document.createElement('div');
    keyBar.style.display = 'flex';
    keyBar.style.justifyContent = 'flex-end';
    const clearKeyBtn = document.createElement('button');
    clearKeyBtn.type = 'button';
    clearKeyBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
    clearKeyBtn.textContent = 'Clear Key';
    clearKeyBtn.addEventListener('click', () => {
      clearMemoryApiKey();
      keyField.input.value = '';
      statusEl.textContent = 'Cleared in-memory API key.';
    });
    keyBar.append(clearKeyBtn);

    const promptWrap = document.createElement('div');
    promptWrap.className = 'mi-field-group';
    const promptLbl = document.createElement('label');
    promptLbl.textContent = 'Design Instruction';
    const promptArea = document.createElement('textarea');
    promptArea.className = 'mi-insp-textarea';
    promptArea.placeholder = 'e.g. Increase contrast, make grid responsive (grid-cols-1 md:grid-cols-3), and tighten hero spacing.';
    promptWrap.append(promptLbl, promptArea);

    const statusEl = document.createElement('div');
    statusEl.className = 'mi-motion-note';
    statusEl.setAttribute('role', 'status');

    const previewWrap = document.createElement('div');
    previewWrap.className = 'mi-form-stack';

    const renderDiffPreview = () => {
      previewWrap.replaceChildren();
      if (!pendingOps || pendingOps.length === 0) return;

      const hdr = document.createElement('div');
      hdr.className = 'mi-insp-title';
      hdr.textContent = `Unified Diff Preview (${pendingOps.length} op${pendingOps.length === 1 ? '' : 's'}${pendingSummary ? ` · ${pendingSummary}` : ''})`;
      previewWrap.append(hdr);

      for (const item of pendingPreviews) {
        const card = document.createElement('div');
        card.className = 'mi-field-group';
        const lbl = document.createElement('label');
        lbl.textContent = `${item.file} (${item.opCount} op)`;
        const pre = document.createElement('pre');
        pre.className = 'mi-diff-pre';
        pre.style.maxHeight = '160px';
        for (const line of item.diff.split('\n')) {
          const span = document.createElement('div');
          span.textContent = line || ' ';
          if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
            span.className = 'mi-diff-hdr';
          } else if (line.startsWith('+')) {
            span.className = 'mi-diff-add';
          } else if (line.startsWith('-')) {
            span.className = 'mi-diff-del';
          }
          pre.append(span);
        }
        card.append(lbl, pre);
        previewWrap.append(card);
      }

      const applyRow = document.createElement('div');
      applyRow.style.display = 'flex';
      applyRow.style.justifyContent = 'flex-end';
      applyRow.style.gap = '8px';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'mi-btn mi-btn-secondary';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        pendingOps = null;
        pendingPreviews = [];
        pendingSummary = undefined;
        renderDiffPreview();
        statusEl.textContent = 'Discarded patch preview.';
      });

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'mi-btn mi-btn-primary';
      applyBtn.textContent = 'Apply Patches';
      applyBtn.addEventListener('click', async () => {
        if (!pendingOps) return;
        const opsToApply = pendingOps;
        const sum = pendingSummary;
        applyBtn.disabled = true;
        try {
          await opts.onApplyOps(opsToApply, sum);
          modal.close();
        } catch (err) {
          applyBtn.disabled = false;
          statusEl.textContent = err instanceof Error ? err.message : 'Failed to apply patches.';
        }
      });

      applyRow.append(cancelBtn, applyBtn);
      previewWrap.append(applyRow);
    };

    const runRow = document.createElement('div');
    runRow.style.display = 'flex';
    runRow.style.justifyContent = 'flex-end';
    runRow.style.gap = '8px';

    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'mi-btn mi-btn-primary';
    genBtn.textContent = 'Generate Patch Preview';
    genBtn.addEventListener('click', async () => {
      endpoint = epField.input.value.trim();
      model = modelField.input.value.trim();
      const key = keyField.input.value.trim();
      setMemoryApiKey(key);

      const epCheck = validateAiEndpoint(endpoint);
      if (!epCheck.ok) {
        statusEl.textContent = epCheck.error ?? 'Invalid endpoint URL.';
        return;
      }
      const prompt = promptArea.value.trim();
      if (!prompt) {
        statusEl.textContent = 'Enter a design instruction first.';
        return;
      }

      genBtn.disabled = true;
      statusEl.textContent = 'Requesting validated JSON patches…';
      try {
        const res = await runByokPrompt({
          provider,
          endpoint,
          model,
          prompt,
          context: contextMd,
          apiKey: key || undefined,
        });
        if (!res.ok) {
          pendingOps = null;
          pendingPreviews = [];
          statusEl.textContent = res.errors?.length ? `${res.error} (${res.errors[0]})` : res.error;
          renderDiffPreview();
          return;
        }
        pendingOps = res.ops;
        pendingSummary = res.summary;
        pendingPreviews = await opts.onPreviewOps(res.ops);
        if (pendingPreviews.length === 0) {
          statusEl.textContent = 'Model returned valid ops, but no files changed.';
        } else {
          statusEl.textContent = 'Review the diff below and click Apply Patches to commit.';
        }
        renderDiffPreview();
      } finally {
        genBtn.disabled = false;
      }
    });
    runRow.append(genBtn);

    renderDiffPreview();
    pane.append(securityNote, provRow, epField.wrap, modelField.wrap, keyField.wrap, keyBar, promptWrap, runRow, statusEl, previewWrap);
  }

  render();
}

function makeInput(label: string, value: string, type: 'text' | 'password' = 'text') {
  const wrap = document.createElement('div');
  wrap.className = 'mi-field-group';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  const input = document.createElement('input');
  input.type = type;
  input.className = 'mi-insp-input';
  input.value = value;
  wrap.append(lbl, input);
  return { wrap, input };
}
