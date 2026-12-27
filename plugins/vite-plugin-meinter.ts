/**
 * Dev-only Vite plugin for meInter (`@meinter/vite-plugin`).
 * Injects workspace-relative `data-meinter-id="file:line:col"` onto JSX/TSX elements
 * strictly during `vite dev` (`apply: 'serve'`) with zero production build overhead.
 */

import path from 'node:path';
import { instrumentJsxModule } from '../src/code-engine/instrumentation-jsx.js';

export interface MeInterVitePluginOptions {
  /** Explicitly toggle instrumentation on/off (default: true). */
  enabled?: boolean;
  /** Override workspace root used for relative `data-meinter-id` paths. */
  root?: string;
  /** Additional regex or substring patterns to skip. */
  exclude?: Array<RegExp | string>;
}

export interface VitePluginLike {
  name: string;
  apply: 'serve';
  enforce?: 'pre' | 'post';
  configResolved?: (config: { root: string }) => void;
  transform?: (code: string, id: string) => { code: string; map: null } | null;
}

const DEFAULT_EXCLUDES = [/\/node_modules\//, /\/\.git\//, /\/dist\//];

export function meInterVitePlugin(options: MeInterVitePluginOptions = {}): VitePluginLike {
  const enabled = options.enabled ?? true;
  const excludes = [...DEFAULT_EXCLUDES, ...(options.exclude ?? [])];
  let projectRoot = options.root ? path.resolve(options.root) : process.cwd();

  return {
    name: 'meinter-source-id',
    apply: 'serve',
    enforce: 'pre',
    configResolved(config) {
      if (!options.root && config.root) {
        projectRoot = path.resolve(config.root);
      }
    },
    transform(code, id) {
      if (!enabled || !id || id.startsWith('\0') || id.includes('?')) return null;
      const normalized = id.replace(/\\/g, '/');
      if (!/\.(tsx|jsx)$/i.test(normalized)) return null;
      if (excludes.some((pat) => (typeof pat === 'string' ? normalized.includes(pat) : pat.test(normalized)))) {
        return null;
      }

      const rel = path.relative(projectRoot, path.resolve(id)).replace(/\\/g, '/');
      if (!rel || rel.startsWith('..')) return null;

      try {
        const next = instrumentJsxModule(code, rel);
        if (next === code) return null;
        return { code: next, map: null };
      } catch {
        // Leave unparseable files untouched so Vite's own compiler surfaces exact syntax diagnostics
        return null;
      }
    },
  };
}

export default meInterVitePlugin;
