/**
 * Shared contracts for meInter v2 (Hybrid Visual Builder & Code-First UI Editor).
 * Pure TypeScript — zero Node-only imports so it runs in Browser VFS and Node Daemon.
 */

export type SourceFileKind = 'html' | 'tsx' | 'jsx' | 'css' | 'json' | 'other';
export type EditorToolMode = 'select' | 'insert' | 'preview';
export type WorkspaceMode = 'builder' | 'code-first';
export type ViewportPresetId = 'mobile' | 'tablet' | 'desktop' | 'full';
export type EditableClassMode = 'static' | 'cn-literal' | 'dynamic-readonly';
export type BuilderTemplateId = 'html-hero' | 'react-card';

export interface SourceLocation {
  file: string;
  line: number;
  col: number;
  endLine?: number;
  endCol?: number;
}

export interface DOMRectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SelectedNodeInfo {
  id: string;
  tag: string;
  text: string;
  loc: SourceLocation;
  className: string;
  classMode: EditableClassMode;
  computedStyles: Record<string, string>;
  rect: DOMRectLike;
  parentTag: string;
  parentDisplay: string;
  outerHtmlSnippet: string;
  childrenCount: number;
  hasTextOnly?: boolean;
}

export interface DomTreeNode {
  id: string;
  tag: string;
  label: string;
  loc: SourceLocation;
  classMode: EditableClassMode;
  children: DomTreeNode[];
}

export interface TextRangeEdit {
  start: number;
  end: number;
  text: string;
}

export interface PatchResult {
  file: string;
  before: string;
  after: string;
  diff: string;
  changed: boolean;
  skippedReason?: 'not-found' | 'dynamic-expression' | 'unsupported-file' | 'no-op' | 'root-element' | 'invalid-target';
}

export interface AiContextPayload {
  file: string;
  line: number;
  col: number;
  tag: string;
  parentContext: string;
  className: string;
  classMode: EditableClassMode;
  computedStyles: Record<string, string>;
  snippet: string;
  diff?: string;
}

export interface WorkspaceFileEntry {
  path: string;
  kind: SourceFileKind;
  size: number;
}

export interface WorkspaceSnapshot {
  mode: WorkspaceMode;
  backend: 'vfs' | 'daemon' | 'tauri';
  name: string;
  entryFile: string;
  files: WorkspaceFileEntry[];
  previewUrl?: string;
  rootDir?: string;
  targetUrl?: string;
}

/** Host -> iframe typed PostMessage protocol */
export type BridgeHostToFrame =
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:mode'; mode: EditorToolMode }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:select-id'; id: string | null }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:preview-style'; id: string; styles: Record<string, string> }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:clear-preview'; id?: string }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:request-tree' }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:ping' };

/** iframe -> Host typed PostMessage protocol */
export type BridgeFrameToHost =
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:ready' }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:tree'; tree: DomTreeNode[] }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:hover'; id: string | null; tag?: string; rect?: DOMRectLike; altKey?: boolean }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:select'; node: SelectedNodeInfo | null }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:insert-target'; node: SelectedNodeInfo }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:rect-update'; id: string; rect: DOMRectLike }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:inline-commit'; id: string; text: string };

export function detectFileKind(filePath: string): SourceFileKind {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  return 'other';
}

export function parseSourceId(id: string): SourceLocation | null {
  // Format: path/to/file.tsx:line:col (handles Windows drive letter colons safely via lastIndexOf)
  const lastColon = id.lastIndexOf(':');
  if (lastColon <= 0) return null;
  const secondLastColon = id.lastIndexOf(':', lastColon - 1);
  if (secondLastColon <= 0) return null;
  const file = id.slice(0, secondLastColon);
  const line = Number.parseInt(id.slice(secondLastColon + 1, lastColon), 10);
  const col = Number.parseInt(id.slice(lastColon + 1), 10);
  if (!file || !Number.isFinite(line) || !Number.isFinite(col) || line < 1 || col < 1) return null;
  return { file, line, col };
}

export function formatSourceId(file: string, line: number, col: number): string {
  return `${file.replace(/\\/g, '/')}:${line}:${col}`;
}
