/**
 * @file meInter
 * meInter — UI/UX Prototyping & Design Systems
 * Part of meApps Creative & Document Suite
 */

import { MeInterApp } from './ui/app-shell.js';

export { MeInterApp } from './ui/app-shell.js';
export { MeInterWasmBridge } from './engine/wasm-bridge.js';
export type { MeInterRenderer } from './engine/wasm-bridge.js';
export type * from './engine/meinter-types.js';

export const APP_METADATA = {
  id: 'meinter',
  name: 'meInter',
  title: 'meInter — UI/UX Prototyping & Design Systems',
  tagline: 'UI/UX Prototyping & Design Systems',
  route: '/meinter/',
  category: 'VECTOR_DESIGN',
  version: '1.1.0',
  status: 'production',
  inspiredBy: 'Figma / Penpot (penpot/penpot)',
  supportedExtensions: ['.meinter', '.design', '.fig', '.penpot'],
  privacyInvariant: '100% In-Device RAM Privacy (Zero-Cloud Upload)',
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
