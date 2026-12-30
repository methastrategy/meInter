# Changelog

All notable changes to **meInter** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.4.1] - 2026-12-28

### Added
- **Recent-First Home Studio Hub:** Compact hero, 4 Quick Start cards (`New Blank`, `Browse Templates`, `Open Local Folder`, `Attach Daemon…`), above-the-fold `Recent Workspaces`, 4-card featured strip, and a full-page **Template Gallery** sub-view with live search and category filter chips.
- **`New Blank` 2-option chooser:** Create either `Blank HTML` (`index.html`, HTML5 + Tailwind v4) or `Blank React TSX` (`src/App.tsx`).
- **Shared Darkroom Device Frames (`src/ui/device-frame.ts`):** Minimal metallic bezels for **Desktop** (`1280×720`), **iPad** (`768×1024`), and **iPhone** (`390×844` with Dynamic Island, non-overlapping theme-matched status bar, and Home Indicator) used in both Preview Showroom and Builder Canvas (`Frame` toggle).
- **Theme/Template Live Preview Showroom (`src/ui/template-preview-modal.ts`):** Lazy-loaded modal with icon-only device switcher, scaled preview stage, Prev/Next keyboard browsing (`ArrowLeft`/`ArrowRight`), dark/light scrollbar styling, and 10-template thumbnail jump strip.
- **Iframe Keyboard Shortcut Bridge (`mi:keydown`):** Unified `Ctrl+Z` / `Ctrl+Y` / `Ctrl+K` / `Ctrl+S` / `Ctrl+D` / `V`/`I`/`P` / zoom / `Escape` shortcuts working seamlessly across both host UI and opaque-origin `srcdoc` preview iframes.
- **Official Brand Logo:** Replaced the placeholder `m` square in the header bar with `./branding/meinter.png` and updated `src-tauri/icons/*`.

### Fixed
- **Recent Workspaces delete persistence:** Added `removeRecentWorkspace()` and `Del` buttons to `localStorage` fallback rows, and purged matching fallback entries when deleting saved IndexedDB projects so deleted items never reappear.
- **Activity Rail toggle visibility:** Hid `Toggle Layers & Files panel` whenever the active route is not `editor`.
- **Builder Canvas `Frame` toggle & `Full` mode:** Fixed `Full` mode collapsing height to `0px`, stale inline width when toggling `Frame` OFF at `768px`, `.mi-device-shell.is-bezel-off` CSS cascade specificity, and single-row `.mi-viewport-bar` clipping at `1280px`.
- **Header layout collisions:** Replaced overlapping CSS grid header with flexbox layout and removed the redundant `Builder` badge.

## [2.4.0] - 2026-12-27

### Added
- **Multi-project IndexedDB store & VFS assets** with duplicate, rename, delete, and static inliner.
- **File System Access adapter (`showDirectoryPicker`)** for zero-CLI local folder editing in Chromium browsers.
- **Style Shuffle engine:** 12 WCAG-AA palettes, 6 Thai–Latin font pairs, and 4-axis locks (`palette`, `font`, `radius`, `spacing`).
- **AI / MCP Studio modal:** Memory-only BYOK assistant + guided MCP setup wizard + 4-pass SVG sanitizer Asset Manager.
- **3-mode Export ZIP:** `offline`, `cdn`, and `vite-react` starter export.
- **Lazy CodeMirror 6 Source & Diff drawer** with comment/script-aware HTML syntax diagnostics.
- **Embedded Tauri daemon launcher** (`src-tauri/src/lib.rs`) using `BCryptGenRandom` CSPRNG tokens and bundled `dist/daemon-server.mjs`.

### Security
- Guarded IPv4-mapped IPv6 (`::ffff:`) SSRF targets in `ai-assistant.ts` and drained daemon stderr safely (`Stdio::null()`).
- Enforced strict base64 data URI checks and safe rename validation in `fs-access-client.ts`.

## [2.3.1] - 2026-12-27

### Added
- Lazy-loaded **10-template starter library** (`Darkroom Landing`, `Light Editorial SaaS`, `Thai–English SaaS`, `Pricing & Matrix`, `Case Study Portfolio`, `Launch Waitlist`, `Minimal Storefront`, `Ops Dashboard Shell`, `Docs & Link Hub`, `React + Tailwind v4`) and **27 insertable sections**.

## [2.2.0] - 2026-12-27

### Added
- Dev-only **`@meinter/vite-plugin`** (`plugins/vite-plugin-meinter.ts`).
- **CSS `@theme`/`@keyframes` patcher** (`src/code-engine/css-patcher.ts`) and **JSX props patcher** (`src/code-engine/ast-patcher.ts`).
- **`fs.watch` SSE live sync** (`/api/events`, `/api/selection`, `/api/audit-result`).
- Zero-dependency `stdio` MCP server (**`@meinter/mcp`**, `mcp/server.ts` → `dist/mcp-server.mjs`).

## [2.1.0] - 2026-12-27

### Added
- **Motion Studio (`0 kB` runtime JS):** Compositor-first CSS animation/transition compiler, RK4 `linear()` spring helper, `scroll()`/`view()`, View Transitions, WAAPI playhead, and `prefers-reduced-motion` diagnostics.
- **Live Audit HUD:** `oklch()` WCAG 2.1 contrast and Anti-Slop lint checks.
- **Split Canvas (`390px + 1280px`)** and **State Pinning** (`:hover`, `:focus`, `RM`, `Theme`, `200%` text zoom).

## [2.0.0] - 2026-12-27

### Added
- Pure-TypeScript **Code-First Edition** (`src/code-engine/`), isolated iframe preview stage, `VfsWorkspaceClient`, `DaemonWorkspaceClient`, and `TauriWorkspaceClient`.
- Offline Tailwind v4 runtime in Builder Mode, drag-to-reorder, `Alt`-hover spacing redlines, multi-page VFS, and Export ZIP.
- Lazy-loaded Babel AST patcher, `rAF`-throttled hover gizmo, delete/duplicate controls, and Windows desktop CI workflow (`.github/workflows/desktop.yml`).

### Removed
- Retired legacy `v1.1` Rust/WASM crates and unused `@mecraft/*` workspace packages.
