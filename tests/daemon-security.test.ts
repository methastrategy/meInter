import { describe, expect, it } from 'vitest';
import path from 'node:path';
import {
  isAllowedOrigin,
  resolveSafePath,
  validateLoopbackTargetUrl,
  verifyToken,
} from '../daemon/security.ts';

describe('daemon security boundaries', () => {
  it('blocks path traversal, absolute paths, and null bytes', () => {
    const root = path.resolve('d:\\METHA\\meRepos\\MeAppsProject\\meInter');
    expect(() => resolveSafePath(root, '../secrets.txt', false)).toThrow();
    expect(() => resolveSafePath(root, 'C:\\Windows\\System32\\cmd.exe', false)).toThrow();
    expect(() => resolveSafePath(root, 'src/a\0b.ts', false)).toThrow();
    expect(resolveSafePath(root, 'src/main.ts', false)).toContain(path.join('src', 'main.ts'));
  });

  it('verifies daemon bearer tokens in constant time and checks Origin allowlist', () => {
    expect(verifyToken('secret-123', 'secret-123')).toBe(true);
    expect(verifyToken('secret-123', 'wrong')).toBe(false);
    expect(verifyToken('secret-123', undefined)).toBe(false);

    expect(isAllowedOrigin('http://localhost:5184')).toBe(true);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isAllowedOrigin('null')).toBe(false);
  });

  it('restricts reverse-proxy targets strictly to loopback hosts', () => {
    expect(validateLoopbackTargetUrl('http://localhost:5173').hostname).toBe('localhost');
    expect(validateLoopbackTargetUrl('http://127.0.0.1:3000').hostname).toBe('127.0.0.1');
    expect(() => validateLoopbackTargetUrl('https://evil.example/api')).toThrow();
    expect(() => validateLoopbackTargetUrl('file:///etc/passwd')).toThrow();
  });
});
