import { describe, expect, it } from 'vitest';
import { joinSafeLocalPath } from '../src/engine/workspace-client.js';

describe('TauriWorkspaceClient path safety', () => {
  it('joins clean relative paths under both Windows and POSIX roots', () => {
    expect(joinSafeLocalPath('D:\\Projects\\my-app', 'src/App.tsx')).toBe('D:\\Projects\\my-app\\src\\App.tsx');
    expect(joinSafeLocalPath('/home/dev/my-app/', 'index.html')).toBe('/home/dev/my-app/index.html');
  });

  it('rejects traversal, absolute paths, and null bytes', () => {
    expect(() => joinSafeLocalPath('D:\\Projects\\my-app', '../secret.txt')).toThrow(/traversal/i);
    expect(() => joinSafeLocalPath('/home/dev/app', 'src/../../etc/passwd')).toThrow(/traversal/i);
    expect(() => joinSafeLocalPath('D:\\Projects\\my-app', 'C:\\Windows\\win.ini')).toThrow(/Absolute/i);
    expect(() => joinSafeLocalPath('D:\\Projects\\my-app', 'src/a\0b.ts')).toThrow(/Invalid/i);
  });
});
