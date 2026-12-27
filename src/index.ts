/**
 * @file meInter
 * meInter — Hybrid Visual Builder & Code-First UI Editor
 * Part of meApps Creative & Document Suite
 */

import { MeInterApp } from './ui/app-shell.js';

export { MeInterApp } from './ui/app-shell.js';
export type * from './code-engine/types.js';
export { mergeClasses, extractClassTokens } from './code-engine/tailwind-patch.js';
export {
  patchJsxClasses,
  patchJsxText,
  insertJsxBlock,
  deleteJsxNode,
  duplicateJsxNode,
  reorderJsxNode,
  patchHtmlClasses,
  patchHtmlText,
  insertHtmlBlock,
  deleteHtmlNode,
  duplicateHtmlNode,
  reorderHtmlNode,
  createUnifiedDiff,
} from './code-engine/ast-patcher.js';
export { crc32, createZipArchive, prepareExportFiles } from './code-engine/zip-export.js';
export { buildAiContext, formatAiContextMarkdown } from './code-engine/ai-context.js';
export { CommandHistory } from './code-engine/history.js';
export { VirtualWorkspace } from './code-engine/vfs.js';

export const APP_METADATA = {
  id: 'meinter',
  name: 'meInter',
  title: 'meInter — Hybrid Visual Builder & Code-First UI Editor',
  tagline: 'Hybrid Visual Builder & Code-First UI Editor',
  route: '/meinter/',
  category: 'UI_CODE_EDITOR',
  version: '2.0.0',
  status: 'active',
  supportedExtensions: ['.html', '.tsx', '.jsx', '.css'],
  privacyInvariant: '100% Local Source-First Privacy (Zero-Cloud Upload)',
} as const;

export function getAppInfo() {
  return APP_METADATA;
}

export function createMeInterApp(target?: HTMLElement | string): MeInterApp {
  const host =
    typeof target === 'string'
      ? (document.querySelector(target) as HTMLElement | null)
      : target;
  const root = host ?? document.getElementById('app') ?? document.body;
  return new MeInterApp(root);
}
