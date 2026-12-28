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
  effectiveBg?: string;
  motionKey?: string;
}

export type MotionEffectKind = 'none' | 'fade-in' | 'slide-up' | 'slide-down' | 'scale-in' | 'clip-wipe';
export type MotionEasingMode = 'ease-out' | 'spring' | 'exit-fast';
export type MotionScrollTimeline = 'none' | 'scroll' | 'view';
export type SurfaceEffectKind = 'hairline' | 'grain' | 'spotlight';

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface MotionSpec {
  key: string;
  effect: MotionEffectKind;
  easingMode: MotionEasingMode;
  spring: SpringConfig;
  durationMs: number;
  delayMs: number;
  scrollTimeline: MotionScrollTimeline;
  scrollRange: string;
  viewTransitionName: string;
  mpaViewTransition: boolean;
  surface: SurfaceEffectKind[];
}

export interface StatePinConfig {
  hover: boolean;
  focus: boolean;
  reducedMotion: boolean;
  theme: 'auto' | 'dark' | 'light';
  textZoom: 100 | 150 | 200;
}

export type WaapiAction = 'play' | 'pause' | 'replay' | 'rate' | 'seek';

export interface WaapiState {
  count: number;
  playing: boolean;
  rate: number;
  progress: number;
  durationMs: number;
  reducedMotion?: boolean;
}

export type ContrastLevel = 'AAA' | 'AA' | 'AA-large' | 'FAIL';

export interface ContrastIssue {
  id: string;
  tag: string;
  color: string;
  backgroundColor: string;
  fontSize: number;
  fontWeight: number;
  ratio: number;
  level: ContrastLevel;
}

export interface ThaiTrackingIssue {
  id: string;
  tag: string;
  letterSpacing: string;
}

export interface TouchTargetIssue {
  id: string;
  tag: string;
  width: number;
  height: number;
}

export interface AuditSnapshot {
  viewportWidth: number;
  scrollWidth: number;
  domNodes: number;
  imageCount: number;
  missingAltCount: number;
  hasReducedMotionRule: boolean;
  transitionAllCount: number;
  overshootCount: number;
  scrollRevealCount: number;
  maxNestedCardDepth: number;
  maxNestedBlurDepth: number;
  slopGradientCount: number;
  neonHaloCount: number;
  nonCompositedAnimCount: number;
  thaiTrackingIssues: ThaiTrackingIssue[];
  smallTouchTargets: TouchTargetIssue[];
  contrastIssues: ContrastIssue[];
}

export interface AuditFinding {
  rule: string;
  severity: 'error' | 'warn';
  message: string;
  metric: string;
  fixHint: string;
  targetId?: string;
  tag?: string;
}

export interface AuditReport {
  score: number;
  errorCount: number;
  warnCount: number;
  domNodes: number;
  overflowPx: number;
  findings: AuditFinding[];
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
  backend: 'vfs' | 'daemon' | 'tauri' | 'fs-access';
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
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:preview-motion'; css: string; targetId?: string; key?: string }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:clear-motion-preview' }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:waapi-control'; action: WaapiAction; rate?: number; progress?: number }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:state-pin'; config: StatePinConfig }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:request-audit' }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:ping' };

/** iframe -> Host typed PostMessage protocol */
export type BridgeFrameToHost =
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:ready' }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:tree'; tree: DomTreeNode[] }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:hover'; id: string | null; tag?: string; rect?: DOMRectLike; altKey?: boolean }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:select'; node: SelectedNodeInfo | null }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:insert-target'; node: SelectedNodeInfo }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:rect-update'; id: string; rect: DOMRectLike }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:inline-commit'; id: string; text: string }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:waapi-state'; state: WaapiState }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:audit-data'; snapshot: AuditSnapshot }
  | { channel: 'meinter-bridge'; nonce: string; type: 'mi:keydown'; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };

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
