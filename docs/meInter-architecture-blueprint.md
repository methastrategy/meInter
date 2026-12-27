# `meInter` Architecture & Product Blueprint (v2.0 Canonical)

> **Status:** Approved (Refined via `/grill-me` + `/analyze` + `/jev` + `/architect`)  
> **Repository:** `M:/METHA/meRepos/MeAppsProject/meInter` (`origin: methastrategy/meInter`)  
> **Brand / Route / Target Versions:** **`meInter`** / `/meinter/` / `v2.0.0` → `v2.2.0`  
> **Stack:** Pure TypeScript Code-First Engine (`src/code-engine/`) + Isolated Sandbox Preview + Tailwind CSS v4 Runtime + Loopback Daemon (`daemon/`) + Tauri v2 Desktop (`src-tauri/`)  
> **Replaces:** Legacy `v1.0` Rust/WASM (`meinter-core` + `taffy` + `wgpu`) architecture (retired per `ADR-005`).

---

## 1. Executive Topology & Locked Product Thesis

`meInter` is a **100% local, zero-cloud, Source-First Visual Studio** for designing, live-editing, animating, and shipping real Web, App, and Landing Page UIs — combining visual direct manipulation with surgical UTF-16 range-based AST patching so **real source code (`HTML`, `TSX/JSX`, `CSS`, `Tailwind`) is always the single source of truth**.

```mermaid
flowchart LR
  UI["meInter Studio Shell (Full-Viewport Darkroom Precision + Canvas + Inspector + Motion + Audit HUD)"]
  ENGINE["Code Engine (Lazy Babel AST Patcher + Tailwind v4 Runtime + Motion Compiler + Craft Auditor)"]
  BRIDGE["PostMessage Bridge (Opaque srcdoc Sandbox / Verified Cross-Origin Nonce + rAF Hover)"]
  DRV["Workspace Driver Seam (Browser VFS | Loopback Daemon | Tauri Native FS/Dialog)"]
  TARGET["Live Preview Runtime (Browser srcdoc + Tailwind v4 | Local Vite/Next HMR + @meinter/vite-plugin)"]
  MCP["Local MCP Server (v2.2 stdio: get_selection / apply_patch / audit_viewport)"]

  UI --> ENGINE
  UI <--> BRIDGE
  BRIDGE <--> TARGET
  ENGINE <--> DRV
  DRV <--> TARGET
  MCP <--> ENGINE
  MCP <--> BRIDGE
```

### Locked Decisions (Design Tree Consensus)

| # | Decision Area | Locked Choice |
| :--- | :--- | :--- |
| **D1** | **Engine & Repo Cleanup** | **100% Code-First Visual Engine.** Remove dead legacy `v1.1` Rust/WASM files (`crates/`, `src/wasm/`, `src/canvas/`, `src/studio/`, `src/storage/`, `src/engine/{wasm-bridge,meinter-types}.ts`) and unused workspace `packages/*` (`~5 MB` reduction; zero runtime imports in v2). |
| **D2** | **Mode Priority** | **Balanced Dual-Mode, Builder-First.** Complete Builder Mode end-to-end first (`Tailwind v4` browser runtime + Multi-Page + Drag-to-Reorder + Assets + Export ZIP) for immediate real-world usability, then expand real-repo Code-First (`@meinter/vite-plugin` + Props + MCP). |
| **D3** | **UI/UX Shell & Web Viewport** | **Direction A (`Darkroom Precision`) + Full-Viewport Default.** Deployed Web and Desktop run cleanly at `1:1` full viewport (`100vw × 100vh`) with **no simulated Windows taskbar**. Keep the `1920×1080` virtual desktop monitor strictly opt-in (`?desktop-sim=1`) for local layout testing only. |
| **D4** | **Motion, Effects & Audit** | **2026 Web-Platform Compositor-First (`0 kB` JS attached to exports).** CSS `linear()` spring physics editor, CSS Scroll-Driven (`scroll()`/`view()`), View Transitions API, WAAPI slow-motion playhead (`0.25x–1x`), Anti-Slop surface effects, and Live WCAG/Mobile Audit HUD. |
| **D5** | **Release Cadence** | **3-Milestone Shipping Strategy:** `v2.0.0` (Clean repo + Full-screen UI + `< 250 kB` bundle + Complete Builder + Web & Tauri Windows Installer on `main`) → `v2.1.0` (Motion/Effects Studio + Live Audit HUD) → `v2.2.0` (`@meinter/vite-plugin` + Local MCP + Tauri Embedded Proxy). |

---

## 2. Codebase Audit & Bottleneck Diagnostics (`/analyze` + `/jev`)

Empirical audit of `feature/code-first-v2` (`af4ba06`):

| Finding | Measured Symptom | Root Cause | Blast Radius (`0–3`) | Target Invariant |
| :--- | :--- | :--- | :---: | :--- |
| **Eager Babel Bundle** | `dist/assets/index-*.js` is `862.40 kB` (`227.07 kB` gzip) | `src/ui/app-shell.ts` statically imports `ast-patcher.ts` (`@babel/parser` + `@babel/traverse`), loading the parser on the Home screen | `1` (Low) | Dynamic `import()` on first edit/TSX parse; initial web bundle **`<= 250 kB` raw (`<= 75 kB` gzip)** |
| **Dead Legacy Footprint** | `~5.0 MB` unused files (`src/wasm/meinter_wasm_bg.wasm` `4.67 MB`, `crates/`, `src/canvas/`, `src/studio/`, `packages/*`) | v2 rewrite detached `src/main.ts` / `app-shell.ts` from v1.1 WASM & `@mecraft/*` (`0` runtime imports) without pruning old directories | `2` (Medium — touches `package.json`, `vite.config.ts`, `vitest.config.ts`, tests) | Remove dead v1.1 & unused `packages/*`; keep only active v2 files + clean `tests/` |
| **Unthrottled Hover IPC** | `frame-bridge-script.ts` fires `postMessage` on every raw `mousemove` | Missing `requestAnimationFrame` throttle & same-element ID deduplication | `0` (Isolated) | `<= 1` hover IPC per frame (`<= 8ms`), skip duplicate `id` |
| **Builder CSS Ceiling** | Only `~60` hardcoded classes render in Builder Mode (`OFFLINE_PREVIEW_CSS`) | Arbitrary Tailwind classes (`grid-cols-4`, `bg-[#...]`, responsive `md:*`) silently fail to style | `1` (Low) | Full **Tailwind CSS v4** runtime in Builder preview |
| **Static-Only Proxy Tagging** | `daemon/proxy.ts` injects `data-meinter-id` into raw HTML only | React/Next/Vue apps render DOM via JS bundles; HTML response only has `<div id="root">` | `1` (Low) | Dev-only `@meinter/vite-plugin` tagging JSX/TSX at compile time (`v2.2.0`) |
| **Virtual Desktop Default** | Forced `1920×1080` scaled frame + fake Windows taskbar on Web | `desktop-stage.ts` runs unconditionally whenever `!isTauriEnv()` | `1` (Low) | Default to `1:1` full-viewport web app; enable simulated desktop only via `?desktop-sim=1` |

---

## 3. Complete 7-Pillar Capability Blueprint

### Pillar 1 — Live Interactive Canvas & Multi-Viewport Stage
- **Dual Mode:** **Edit Mode (`V`)** with click-select, hover outline, `Alt`+hover redline spacing guides, drag-to-reorder siblings (drop-line indicator), direct padding/gap handles, double-click inline text edit; **Insert Mode (`I`)**; **Live Preview Mode (`P`)** where native clicks, forms, tabs, and hover states execute live.
- **Responsive & State Matrix:** Single viewport switcher (`390px` / `768px` / `1280px` / `Full`) plus side-by-side Mobile + Desktop split canvas (`<= 3` frames cap for RAM), Tailwind breakpoint prefix editor (`sm:` / `md:` / `lg:` / `xl:`), and **State Pinning** (`:hover`, `:focus-visible`, `:active`, `disabled`, Dark/Light, `prefers-reduced-motion`, `200%` text zoom).

### Pillar 2 — Dual-Backend Source Engine (Builder + Real Codebases)
- **Builder Mode (Zero-Backend Web & Desktop):** In-memory + local-folder VFS powered by **Tailwind CSS v4 browser runtime**, multi-page project tree (`index.html`, `about.html`, `pricing.html`), drag-and-drop image/SVG asset manager (`assets/`), and **1-click Export ZIP** (clean static HTML+CSS or Vite+React+Tailwind v4 project).
- **Code-First Repo Mode:** Loopback daemon (`127.0.0.1:5185`, constant-time bearer token, `HttpOnly; SameSite=Strict` proxy cookie, symlink-safe `resolveSafePath`, optimistic `expectedBefore` `409` conflict guard) + Tauri native folder picker (`@tauri-apps/plugin-dialog`/`fs`) + optional `@meinter/vite-plugin` (`v2.2.0`) for component-level JSX source IDs and `fs.watch` live sync.

### Pillar 3 — Precision Visual Design & Thai–Latin Typography Inspector
- **Layout & Box Model:** Flex/Grid visual controls, interactive box-model margin/padding scrubbers (`Shift` = `4px`/`8px` steps), `min-w-0` overflow guard, sticky/fixed/absolute positioning, Container Queries (`@container`).
- **Thai–Latin Typography Studio:** Paired `--font-display` + `--font-body` tokens (`IBM Plex Sans Thai`, `Noto Sans Thai`, `Anuphan`, `Plus Jakarta Sans`, `JetBrains Mono`), enforced **Thai `letter-spacing: 0` lock**, modular scale (`>= 1.25×`), `55ch–72ch` measure ruler, `tabular-nums`.
- **Token Studio & Curated Sections:** Live `:root` / Tailwind v4 `@theme` variable editor with `+4%` dark-surface luminance steps; Anti-AI-Slop section blocks (Editorial Split Hero, Spec Table, Pricing Matrix, Sticky Showcase, Accessible Forms, Footer) + React Component Props inspector (`v2.2.0`).

### Pillar 4 — 2026 Motion, Animation & Surface Effects Studio (`v2.1.0`)
- **Compositor-Only Guarantee:** Generates exclusively GPU-composited properties (`transform`, `opacity`, `clip-path`, `filter`) and automatically wraps animations in `@media (prefers-reduced-motion: reduce)` — **`0 kB` runtime JS** added to exported HTML.
- **Spring Physics (`linear()`):** Visual `stiffness` / `damping` / `mass` curve editor compiling to pure CSS `linear(...)` easing strings + crisp default ease-out `cubic-bezier(0.22, 1, 0.36, 1)`. Blocks `transition: all` (`MD306`) and overshoot bounce on routine controls.
- **CSS Scroll-Driven Animations:** Visual `animation-timeline: scroll()` and `view()` builder with `animation-range` handles (`entry 0% → cover 40%`) for reading indicators and showcase reveals (with anti-slop guard against animating every body card `MD313`).
- **View Transitions API:** Visual `view-transition-name` binder + `@view-transition { navigation: auto; }` toggle for SPA/MPA morphing.
- **WAAPI Slow-Motion Playhead:** Scrub live animations (`0% → 100%`, `0.25x / 0.5x / 1x`) via `element.getAnimations()` without mutating source files.
- **Anti-Slop Surface Polish:** `1px` hairline borders, subtle SVG `<feTurbulence>` grain (`<= 3%` opacity), cursor radial spotlight via CSS custom properties, smooth `clip-path` wipes.

### Pillar 5 — Code, Diff & AI-Native Agent Loop
- **Surgical AST Patching:** UTF-16 range splicing (`src/code-engine/ast-patcher.ts`) preserving untouched formatting, quotes, and comments — extended to delete/duplicate/reorder elements, CSS `@theme` / `@keyframes`, and JSX props.
- **Docked Code & Diff Drawer:** Collapsible bottom/split source & unified-diff drawer synced to the selected node with instant Undo/Redo/Revert.
- **Local MCP Server (`@meinter/mcp` `stdio`, `v2.2.0`):** Tools `meinter_get_selection`, `meinter_apply_patch`, and `meinter_audit_viewport` for direct two-way collaboration with coding agents.

### Pillar 6 — Built-in Anti-Slop, Accessibility & Performance HUD (`v2.1.0`)
- Live **WCAG Contrast Ratio** (`AA >= 4.5:1`, `AAA >= 7:1`) on selected node.
- Live **Responsive Overflow & Touch Target (`>= 44×44px`)** scanner across `390px` / `768px` / `1280px`.
- **Anti-Slop Craft Lint:** Flags `transition: all`, non-composited animations, purple/indigo cliché gradients (`MD301`), neon halos (`MD302`), stacked glassmorphism (`MD304`), nested card soup (`MD309`), and Thai tracking errors.
- **Performance Telemetry:** Live DOM node count, image payload, and compositor-layer warnings.

### Pillar 7 — Packaging, Security & Distribution
- **Security Invariants (Locked):** Opaque `sandbox="allow-scripts allow-forms"` on `srcdoc` previews (cross-origin `allow-same-origin` only on separate loopback origin), explicit `event.origin` & CSPRNG nonce checks, `textContent`-only DOM rendering for untrusted strings, token kept in memory (never web storage), loopback-only daemon with `HttpOnly; SameSite=Strict` proxy cookie + WS upgrade auth + ancestor-aware symlink protection.
- **Distribution:** Web App (`meapps.vercel.app/meinter/` via `.github/workflows/web.yml`) + Windows NSIS Desktop Installer (`.github/workflows/desktop.yml` using `src-tauri` with native dialog/FS plugins).

---

## 4. Deep Modules, Seams & Numeric Quality Ratchet

| Deep Module | Public Contract | Test Seam |
| :--- | :--- | :--- |
| `src/code-engine/ast-patcher.ts` | Pure range-based patchers (`patchClasses`, `patchText`, `insertBlock`, `deleteNode`, `duplicateNode`, `reorderNode`, `createUnifiedDiff`) | Pure string-in / string-out Vitest suites |
| `src/code-engine/motion-compiler.ts` *(v2.1)* | `compileMotion(spec) -> { css, classes, reducedMotionCss }` | Deterministic spring math oracle (`tol <= 1e-4`) |
| `src/editor/canvas-stage.ts` | Isolated preview stage, gizmo overlay, redlines, drag-reorder, WAAPI scrubbing | Playwright E2E + PostMessage contract tests |
| `src/engine/workspace-client.ts` | Unified `WorkspaceClient` (`VfsWorkspaceClient` / `DaemonWorkspaceClient` / `TauriWorkspaceClient`) | Temp-dir FS + live loopback HTTP tests |
| `daemon/{security,proxy,server}.ts` | Authenticated loopback file API + reverse proxy + WS tunnel | Real port-`0` HTTP/WS security tests (`tests/daemon-security.test.ts`) |

### Numeric Quality Ratchet (`CONSTRAINTS`)
- **Initial Web JS Bundle:** `<= 250 kB` raw (`<= 75 kB` gzip) after lazy-loading Babel.
- **AST Patch + Diff Latency:** `<= 30ms` p95 on `<= 2,000` LOC files.
- **Canvas Hover IPC:** `<= 1` `postMessage` per `requestAnimationFrame` (`<= 8ms`).
- **Typecheck & Tests:** `npm run typecheck` (`src/` + `daemon/`) `exit 0`; `npm test` `100%` pass; `0` console errors and `0` failed requests at `390px` / `768px` / `1280px`.

---

## 5. Architecture Decision Records (ADRs)

| ADR | Decision | Rationale |
| :--- | :--- | :--- |
| **ADR-001..004** | *(Historical v1.0 — superseded by ADR-005)* | Established `meInter` brand (`/meinter/`), Thai–Latin typography discipline, and command-first philosophy. |
| **ADR-005** | **Retire legacy `v1.1` Rust/WASM canvas & unused `packages/*`** | Removes `~5 MB` dead code/binary (`0` runtime imports); browser DOM/CSS gives native Thai shaping, Flexbox/Grid, and modern CSS animations for free. |
| **ADR-006** | **Dynamic `import()` for `@babel/parser` + `@babel/traverse`** | Cuts initial web JS bundle from `862 kB` to `< 250 kB` while keeping full TSX/JSX AST fidelity on demand. |
| **ADR-007** | **Full-Viewport Default (`Darkroom Precision`) + Opt-In `?desktop-sim=1`** | Crisp `1:1` pixels and full canvas area for real deployed Web & Desktop users; retains virtual desktop simulation only for local preview testing. |
| **ADR-008** | **Tailwind v4 Runtime (Builder) + `@meinter/vite-plugin` (Repos)** | Full utility coverage offline in Builder Mode; accurate component-level JSX tagging in real React/Next/Vue codebases with zero production overhead. |
| **ADR-009** | **Compositor-First Motion Compiler** | Native CSS `linear()` springs, `scroll()`/`view()`, and View Transitions guarantee `60fps` performance with `0 kB` JS lock-in on exports. |

---

## 6. 3-Milestone Delivery Roadmap

### Milestone 1 — `v2.0.0` Public Launch (Web + Windows Desktop Installer)
1. **Repo Cleanup & Performance Foundation:**
   - Remove legacy `v1.1` Rust/WASM (`crates/`, `Cargo.toml`, `Cargo.lock`, `src/wasm/`, `src/canvas/`, `src/studio/`, `src/storage/`, `src/engine/{wasm-bridge,meinter-types}.ts`, `tests/{wasm-engine,canvas-helpers}.test.ts`) and unused `packages/*` (`@mecraft/*` deps & aliases).
   - Lazy-load `ast-patcher.ts` (`@babel/parser` + `@babel/traverse`) so initial bundle drops `< 250 kB` raw.
   - `rAF`-throttle and deduplicate `mi:hover` in `frame-bridge-script.ts`.
   - Switch Web UI to **100% Full-Viewport `Darkroom Precision`** by default (`?desktop-sim=1` opt-in only).
   - Add Delete / Duplicate element, keyboard shortcuts, and collapsible bottom `Code & Diff` drawer.
2. **Complete Builder Mode & Native Desktop Bridge:**
   - Integrate **Tailwind CSS v4** browser runtime in Builder `srcdoc` previews (replacing the `~60`-class subset).
   - Add direct **drag-to-reorder** sibling blocks, `Alt`+hover redline spacing guides, box-model scrubbers, multi-page VFS + image/SVG drag-and-drop, and **1-click Export ZIP** (HTML+CSS or Vite+React).
   - Add `TauriWorkspaceClient` using existing `@tauri-apps/plugin-dialog` + `@tauri-apps/plugin-fs` so Desktop users open & edit local folders with zero terminal steps.
3. **Ship `v2.0.0`:**
   - Bump `package.json` & `src-tauri/tauri.conf.json` to `2.0.0`.
   - Add `.github/workflows/desktop.yml` (Windows NSIS installer build + release artifact).
   - Merge `feature/code-first-v2` → `main`, prune obsolete `origin/fix/web-audit-followups`, and tag `web-v2.0.0` / `v2.0.0`.

### Milestone 2 — `v2.1.0` Motion, Surface Effects & Live Audit Studio
- **Motion Inspector:** CSS `linear()` spring curve editor, `animation-timeline: scroll()`/`view()` timeline builder, View Transitions linker, WAAPI slow-motion playhead (`0.25x–1x`), automatic `prefers-reduced-motion`.
- **Surface Polish & Layout Matrix:** Hairline/grain/spotlight effects, Side-by-Side Mobile + Desktop split canvas, and State Pinning (`:hover`, `:focus-visible`, Dark/Light, `200%` zoom).
- **Live Audit HUD:** Real-time WCAG contrast badge, `44×44px` mobile touch target & overflow scanner, and Anti-Slop lint warnings.

### Milestone 3 — `v2.2.0` Pro Code-First Repos & AI-Native MCP
- Publish lightweight dev-only `@meinter/vite-plugin` (JSX/TSX source-ID injection for React/Next/Vue/Astro).
- Extend AST patcher to CSS/`@theme`/`@keyframes` and React Component Props.
- Add `fs.watch` live disk sync + embedded Tauri loopback proxy (zero manual CLI for dev-server proxying).
- Ship `@meinter/mcp` (`stdio`) for bidirectional AI-agent inspection and patching.
