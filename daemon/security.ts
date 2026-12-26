/**
 * Security boundary helpers for the meInter local daemon.
 * Zero external deps (Node 24 built-ins only).
 */

import { realpathSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';

export const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'http://localhost:5184',
  'http://127.0.0.1:5184',
  'http://localhost:5185',
  'http://127.0.0.1:5185',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
]);

/**
 * Resolves a workspace-relative path and guarantees it stays strictly inside `rootDir`.
 * Blocks null bytes, absolute paths, `..` traversal, and symlink escapes.
 */
export function resolveSafePath(rootDir: string, relPath: string, verifyRealpath = true): string {
  if (!relPath || relPath.includes('\0')) {
    throw new Error('Invalid path');
  }
  const normalizedRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (path.isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath)) {
    throw new Error('Absolute paths are not allowed');
  }

  const rootResolved = path.resolve(rootDir);
  const targetResolved = path.resolve(rootResolved, normalizedRel);
  const rootPrefix = rootResolved.endsWith(path.sep) ? rootResolved : rootResolved + path.sep;

  if (targetResolved !== rootResolved && !targetResolved.startsWith(rootPrefix)) {
    throw new Error('Path traversal outside workspace root blocked');
  }

  if (verifyRealpath) {
    try {
      const realRoot = realpathSync(rootResolved);
      const realTarget = realpathSync(targetResolved);
      const realPrefix = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
      if (realTarget !== realRoot && !realTarget.startsWith(realPrefix)) {
        throw new Error('Symlink escape outside workspace root blocked');
      }
    } catch (err) {
      // Allow ENOENT for new files being created inside a validated root directory
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  return targetResolved;
}

/**
 * Constant-time bearer token check (`X-MeInter-Token` header or optional query param for proxy/iframe).
 */
export function verifyToken(expected: string, provided: string | null | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Validates request Origin against explicit loopback/Tauri allowlist.
 * Requests with no Origin header (e.g. curl/native clients) are permitted only when token matches.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  allowedOrigins: Set<string> = DEFAULT_ALLOWED_ORIGINS,
): boolean {
  if (!origin) return true;
  if (origin === 'null') return false;
  return allowedOrigins.has(origin);
}

/**
 * Restricts reverse-proxy target URL strictly to loopback (`127.0.0.1` or `localhost`) HTTP servers
 * to eliminate SSRF vectors.
 */
export function validateLoopbackTargetUrl(raw: string): URL {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Target URL must use http:// or https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') {
    throw new Error('Target dev server must be bound to localhost / 127.0.0.1');
  }
  return parsed;
}
