/**
 * Connect / Attach Repo & New Builder Project Modal.
 */

import { STARTER_TEMPLATES } from '../code-engine/templates.js';
import type { BuilderTemplateId } from '../code-engine/types.js';
import { DaemonWorkspaceClient } from '../engine/workspace-client.js';
import { isTauriEnv } from '../ui/desktop-stage.js';
import { openModal } from '../ui/modals.js';

export interface ConnectModalCallbacks {
  onNewVfsProject: (templateId: BuilderTemplateId) => void;
  onOpenNativeFolder?: () => Promise<void>;
  onOpenWebFolder?: () => Promise<void>;
  onStartEmbeddedDaemon?: (opts: { rootDir: string; targetUrl?: string }) => Promise<void>;
  onAttachDaemon: (opts: {
    baseUrl: string;
    token: string;
    rootDir: string;
    targetUrl?: string;
    mode: 'code-first' | 'builder';
  }) => Promise<void>;
  onScaffoldDaemon: (opts: {
    baseUrl: string;
    token: string;
    rootDir: string;
    templateId: BuilderTemplateId;
  }) => Promise<void>;
}

const DEFAULT_DAEMON_URL = 'http://127.0.0.1:5185';
const DAEMON_SESSION_KEY = 'meinter.v2.daemon';
// Keep the ephemeral bearer token in memory only (never persisted to web storage).
let memoryDaemonToken = '';

function loadSavedDaemon(): { baseUrl: string; token: string; rootDir: string; targetUrl: string } {
  try {
    const raw = sessionStorage.getItem(DAEMON_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{ baseUrl: string; rootDir: string; targetUrl: string }>;
      return {
        baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_DAEMON_URL,
        token: memoryDaemonToken,
        rootDir: typeof parsed.rootDir === 'string' ? parsed.rootDir : '',
        targetUrl: typeof parsed.targetUrl === 'string' ? parsed.targetUrl : 'http://localhost:5173',
      };
    }
  } catch {
    /* ignore */
  }
  return { baseUrl: DEFAULT_DAEMON_URL, token: memoryDaemonToken, rootDir: '', targetUrl: 'http://localhost:5173' };
}

function saveDaemon(val: { baseUrl: string; token: string; rootDir: string; targetUrl: string }): void {
  memoryDaemonToken = val.token;
  try {
    sessionStorage.setItem(
      DAEMON_SESSION_KEY,
      JSON.stringify({ baseUrl: val.baseUrl, rootDir: val.rootDir, targetUrl: val.targetUrl }),
    );
  } catch {
    /* ignore */
  }
}

export function openConnectModal(
  initialTab: 'builder' | 'attach',
  callbacks: ConnectModalCallbacks,
): void {
  const body = document.createElement('div');
  body.className = 'mi-form-stack';

  const tabs = document.createElement('div');
  tabs.className = 'mi-ed-tabs';
  const btnBuilder = document.createElement('button');
  btnBuilder.type = 'button';
  btnBuilder.className = 'mi-ed-tab';
  btnBuilder.textContent = 'New Builder Project';
  const btnAttach = document.createElement('button');
  btnAttach.type = 'button';
  btnAttach.className = 'mi-ed-tab';
  btnAttach.textContent = 'Attach Existing Repo';
  tabs.append(btnBuilder, btnAttach);

  const pane = document.createElement('div');
  const statusEl = document.createElement('div');
  statusEl.style.fontSize = '11px';
  statusEl.style.color = 'var(--ink-secondary)';

  body.append(tabs, pane, statusEl);

  const saved = loadSavedDaemon();
  let selectedTemplate: BuilderTemplateId = 'html-hero';
  let activeTab: 'builder' | 'attach' = initialTab;

  const modal = openModal({
    title: 'Open or Start Workspace',
    size: 'md',
    body,
  });

  function render(): void {
    btnBuilder.classList.toggle('is-active', activeTab === 'builder');
    btnAttach.classList.toggle('is-active', activeTab === 'attach');
    pane.innerHTML = '';
    statusEl.textContent = '';

    if (activeTab === 'builder') {
      const grid = document.createElement('div');
      grid.className = 'mi-tpl-grid';
      for (const tpl of STARTER_TEMPLATES) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `mi-tpl-card${selectedTemplate === tpl.id ? ' is-active' : ''}`;
        const title = document.createElement('strong');
        title.textContent = tpl.title;
        const subtitle = document.createElement('span');
        subtitle.style.fontSize = '11px';
        subtitle.style.color = 'var(--ink-secondary)';
        subtitle.textContent = tpl.subtitle;
        card.append(title, subtitle);
        card.addEventListener('click', () => {
          selectedTemplate = tpl.id;
          render();
        });
        grid.append(card);
      }

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.justifyContent = 'flex-end';
      actions.style.gap = '8px';
      actions.style.marginTop = '12px';

      const scaffoldBtn = document.createElement('button');
      scaffoldBtn.type = 'button';
      scaffoldBtn.className = 'mi-btn mi-btn-secondary';
      scaffoldBtn.textContent = 'Scaffold to Local Folder';
      scaffoldBtn.addEventListener('click', async () => {
        if (!saved.rootDir || !saved.token) {
          activeTab = 'attach';
          render();
          statusEl.style.color = 'var(--ink-secondary)';
          statusEl.textContent = 'Enter Daemon URL, Token, and Local Project Folder to scaffold to disk.';
          return;
        }
        statusEl.style.color = 'var(--ink-secondary)';
        statusEl.textContent = 'Scaffolding template to local folder…';
        try {
          await callbacks.onScaffoldDaemon({
            baseUrl: saved.baseUrl,
            token: saved.token,
            rootDir: saved.rootDir,
            templateId: selectedTemplate,
          });
          modal.close();
        } catch (err) {
          statusEl.style.color = 'var(--status-danger)';
          statusEl.textContent = err instanceof Error ? err.message : 'Scaffold failed';
        }
      });

      const startVfsBtn = document.createElement('button');
      startVfsBtn.type = 'button';
      startVfsBtn.className = 'mi-btn mi-btn-primary';
      startVfsBtn.textContent = 'Start in Browser (In-Memory VFS)';
      startVfsBtn.addEventListener('click', () => {
        callbacks.onNewVfsProject(selectedTemplate);
        modal.close();
      });

      actions.append(scaffoldBtn, startVfsBtn);
      pane.append(grid, actions);
      return;
    }

    const form = document.createElement('div');
    form.className = 'mi-form-stack';

    const urlInp = inputField('Daemon URL (loopback)', saved.baseUrl, 'http://127.0.0.1:5185');
    const tokInp = inputField('Daemon Token (from npm run daemon stdout)', saved.token, 'Paste ephemeral token', 'password');
    const rootInp = inputField('Local Project Folder', saved.rootDir, 'd:\\path\\to\\your-app');
    const devInp = inputField('Dev Server URL (optional — for Vite/React HMR)', saved.targetUrl, 'http://localhost:5173');

    const hasWebFsPicker = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
    if (isTauriEnv() && callbacks.onOpenNativeFolder) {
      const nativeBtn = document.createElement('button');
      nativeBtn.type = 'button';
      nativeBtn.className = 'mi-btn mi-btn-primary';
      nativeBtn.textContent = 'Open Local Folder (Native Dialog — Zero CLI)';
      nativeBtn.addEventListener('click', async () => {
        statusEl.style.color = 'var(--ink-secondary)';
        statusEl.textContent = 'Opening folder picker…';
        try {
          await callbacks.onOpenNativeFolder?.();
          modal.close();
        } catch (err) {
          statusEl.style.color = 'var(--status-danger)';
          statusEl.textContent = err instanceof Error ? err.message : 'Failed to open folder';
        }
      });
      form.append(nativeBtn);

      if (callbacks.onStartEmbeddedDaemon) {
        const liveBtn = document.createElement('button');
        liveBtn.type = 'button';
        liveBtn.className = 'mi-btn mi-btn-secondary';
        liveBtn.textContent = 'Start Live Preview (Embedded Daemon)';
        liveBtn.addEventListener('click', async () => {
          const dir = rootInp.input.value.trim();
          if (!dir) {
            statusEl.style.color = 'var(--status-danger)';
            statusEl.textContent = 'Enter a Local Project Folder path first.';
            return;
          }
          statusEl.style.color = 'var(--ink-secondary)';
          statusEl.textContent = 'Starting embedded daemon…';
          try {
            await callbacks.onStartEmbeddedDaemon?.({
              rootDir: dir,
              targetUrl: devInp.input.value.trim() || undefined,
            });
            modal.close();
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Embedded daemon failed';
            statusEl.style.color = 'var(--status-danger)';
            statusEl.textContent = msg.includes('node-not-found')
              ? 'Node.js not found on PATH — using built-in static inliner instead.'
              : msg;
          }
        });
        form.append(liveBtn);
      }

      const sep = document.createElement('p');
      sep.style.margin = '0';
      sep.style.fontSize = '11px';
      sep.style.color = 'var(--ink-muted)';
      sep.textContent = 'Or connect to a local dev server via the loopback daemon below:';
      form.append(sep);
    } else if (callbacks.onOpenWebFolder) {
      const webFolderBtn = document.createElement('button');
      webFolderBtn.type = 'button';
      webFolderBtn.className = 'mi-btn mi-btn-primary';
      webFolderBtn.textContent = hasWebFsPicker
        ? 'Open Local Folder (Zero CLI · File System Access)'
        : 'Open Local Folder (Requires Chrome / Edge / Arc)';
      webFolderBtn.disabled = !hasWebFsPicker;
      webFolderBtn.addEventListener('click', async () => {
        statusEl.style.color = 'var(--ink-secondary)';
        statusEl.textContent = 'Selecting folder…';
        try {
          await callbacks.onOpenWebFolder?.();
          modal.close();
        } catch (err) {
          statusEl.style.color = 'var(--status-danger)';
          statusEl.textContent = err instanceof Error ? err.message : 'Failed to open folder';
        }
      });
      const sep = document.createElement('p');
      sep.style.margin = '0';
      sep.style.fontSize = '11px';
      sep.style.color = 'var(--ink-muted)';
      sep.textContent = hasWebFsPicker
        ? 'Opens local HTML/CSS/TSX folders directly in-browser with zero daemon. Or attach a Vite/Next HMR daemon below:'
        : 'Your browser does not support showDirectoryPicker(). Use Chrome/Edge/Arc or attach the loopback daemon below:';
      form.append(webFolderBtn, sep);
    }

    const hint = document.createElement('p');
    hint.style.margin = '0';
    hint.style.fontSize = '11px';
    hint.style.color = 'var(--ink-muted)';
    hint.innerHTML = 'Start the local daemon first: <code>npm run daemon</code> (binds strictly to <code>127.0.0.1</code>).';

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.justifyContent = 'flex-end';
    row.style.gap = '8px';

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'mi-btn mi-btn-secondary';
    checkBtn.textContent = 'Test Daemon';
    checkBtn.addEventListener('click', async () => {
      statusEl.textContent = 'Checking daemon…';
      const health = await DaemonWorkspaceClient.health(urlInp.input.value.trim(), tokInp.input.value.trim());
      statusEl.style.color = health.ok ? 'var(--accent-lime)' : 'var(--status-danger)';
      statusEl.textContent = health.ok
        ? `Connected (daemon v${health.version ?? '2.4.0'})`
        : `Unavailable: ${health.error ?? 'Check URL & token'}`;
    });

    const attachBtn = document.createElement('button');
    attachBtn.type = 'button';
    attachBtn.className = 'mi-btn mi-btn-primary';
    attachBtn.textContent = 'Attach Repo';
    attachBtn.addEventListener('click', async () => {
      const cfg = {
        baseUrl: urlInp.input.value.trim(),
        token: tokInp.input.value.trim(),
        rootDir: rootInp.input.value.trim(),
        targetUrl: devInp.input.value.trim(),
      };
      saveDaemon(cfg);
      statusEl.style.color = 'var(--ink-secondary)';
      statusEl.textContent = 'Attaching workspace…';
      try {
        await callbacks.onAttachDaemon({
          ...cfg,
          targetUrl: cfg.targetUrl || undefined,
          mode: 'code-first',
        });
        modal.close();
      } catch (err) {
        statusEl.style.color = 'var(--status-danger)';
        statusEl.textContent = err instanceof Error ? err.message : 'Failed to attach repo';
      }
    });

    row.append(checkBtn, attachBtn);
    form.append(urlInp.wrap, tokInp.wrap, rootInp.wrap, devInp.wrap, hint, row);
    pane.append(form);
  }

  btnBuilder.addEventListener('click', () => { activeTab = 'builder'; render(); });
  btnAttach.addEventListener('click', () => { activeTab = 'attach'; render(); });
  render();
}

function inputField(label: string, value: string, placeholder: string, type: 'text' | 'password' = 'text') {
  const wrap = document.createElement('div');
  wrap.className = 'mi-field-group';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  const input = document.createElement('input');
  input.type = type;
  input.autocomplete = 'off';
  input.className = 'mi-insp-input';
  input.value = value;
  input.placeholder = placeholder;
  wrap.append(lbl, input);
  return { wrap, input };
}
