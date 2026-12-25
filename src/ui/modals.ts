/**
 * Lightweight frameless modal dialog & toast notification system.
 * Replaces @mecraft/studio-shell modal/toast hooks with zero external shell coupling.
 */

import { ICON_WIN_CLOSE } from './window-chrome.js';

export type ToastType = 'info' | 'success' | 'error';

export interface ModalOptions {
  title: string;
  size?: 'sm' | 'md' | 'lg';
  body: HTMLElement;
  footer?: HTMLElement;
  onClose?: () => void;
}

export interface ModalHandle {
  close: () => void;
}

let toastStackEl: HTMLElement | null = null;

function ensureToastStack(): HTMLElement {
  if (toastStackEl?.isConnected) return toastStackEl;
  const el = document.createElement('div');
  el.className = 'mi-toast-stack';
  el.setAttribute('aria-live', 'polite');
  const host = document.querySelector('.mi-app') ?? document.body;
  host.append(el);
  toastStackEl = el;
  return el;
}

export function showToast(message: string, type: ToastType = 'info', durationMs = 3000): void {
  const stack = ensureToastStack();
  const toast = document.createElement('div');
  toast.className = `mi-toast is-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const dot = document.createElement('span');
  dot.className = 'mi-toast-dot';
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(dot, text);
  stack.append(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}

export function openModal(options: ModalOptions): ModalHandle {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement('div');
  backdrop.className = 'mi-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', options.title);

  const modal = document.createElement('div');
  modal.className = `mi-modal${options.size === 'sm' ? ' is-sm' : options.size === 'lg' ? ' is-lg' : ''}`;

  const header = document.createElement('div');
  header.className = 'mi-modal-header';

  const titleEl = document.createElement('h2');
  titleEl.className = 'mi-modal-title';
  titleEl.textContent = options.title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mi-btn mi-btn-ghost mi-btn-sm';
  closeBtn.setAttribute('aria-label', 'Close dialog');
  closeBtn.innerHTML = ICON_WIN_CLOSE;

  header.append(titleEl, closeBtn);

  const bodyWrap = document.createElement('div');
  bodyWrap.className = 'mi-modal-body';
  bodyWrap.append(options.body);

  modal.append(header, bodyWrap);

  if (options.footer) {
    const footerWrap = document.createElement('div');
    footerWrap.className = 'mi-modal-footer';
    footerWrap.append(options.footer);
    modal.append(footerWrap);
  }

  backdrop.append(modal);
  document.body.append(backdrop);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    options.onClose?.();
    previousFocus?.focus?.({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  window.addEventListener('keydown', onKeyDown);
  closeBtn.focus({ preventScroll: true });

  return { close };
}
