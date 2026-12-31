<p align="center">
  <img src="./.github/assets/social-preview.jpg" alt="meInter — Visual Builder &amp; Code-First UI Editor" width="100%" />
</p>

<div align="center">
  <p>
    <img src="./public/branding/meinter.png" alt="meInter Logo" width="28" height="28" align="absmiddle" />
    &nbsp;<strong>meInter</strong> — Hybrid Visual Builder &amp; Code-First UI Editor
  </p>
  <p>แก้ไข UI บนพรีวิวสดและเขียนแพตช์ลงไฟล์ HTML, TSX และ Tailwind จริงในเครื่อง 100%</p>
  <p>
    <a href="https://github.com/methastrategy/meInter/releases/tag/v2.4.1"><img src="https://img.shields.io/badge/release-v2.4.1-a3e635?style=flat-square&labelColor=111215" alt="Release v2.4.1" /></a>
    <a href="https://github.com/methastrategy/meInter/releases/download/v2.4.1/meInter_2.4.1_x64-setup.exe"><img src="https://img.shields.io/badge/Windows-x64_Setup_(2.8_MB)-e4e4e7?style=flat-square&labelColor=111215" alt="Windows Installer" /></a>
    <a href="https://github.com/methastrategy/meInter/releases/tag/web-v2.4.1"><img src="https://img.shields.io/badge/Web_Build-web--v2.4.1-38bdf8?style=flat-square&labelColor=111215" alt="Web Build" /></a>
    <a href="SECURITY.md"><img src="https://img.shields.io/badge/privacy-100%25_local-10b981?style=flat-square&labelColor=111215" alt="100% Local" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-a1a1aa?style=flat-square&labelColor=111215" alt="MIT License" /></a>
  </p>
  <p>
    <a href="https://github.com/methastrategy/meInter/releases/download/v2.4.1/meInter_2.4.1_x64-setup.exe"><strong>Download for Windows</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/methastrategy/meInter/releases/tag/web-v2.4.1">Web Build</a>
    &nbsp;&middot;&nbsp;
    <a href="#quick-start">Quick Start</a>
    &nbsp;&middot;&nbsp;
    <a href="#mcp-integration">MCP Server</a>
    &nbsp;&middot;&nbsp;
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</div>

<p align="center">
  <img src="./.github/assets/screen-home-hub.png" alt="meInter v2.4.1 Home Studio Hub showing Quick Start cards, Recent Workspaces, and Featured Templates" width="100%" />
</p>

---

## Why meInter?

Most visual builders trap your UI inside a proprietary JSON tree or generate bloated markup. **meInter** treats your actual repository files as the single source of truth — every visual edit computes a reversible UTF-16 range patch against real `.html`, `.tsx`, `.jsx`, and `.css` source files while leaving untouched formatting, quotes, and comments intact.

- **Zero drift:** No hidden `data-meinter-id` markers are ever written to disk or exported archives.
- **100% local & zero telemetry:** Runs in your browser, directly against local folders, or via a loopback-only desktop daemon.
- **AI-ready by design:** One-click `Copy AI Context` (`Ctrl+Shift+C`), optional BYOK AI Assistant (memory-only keys), and a built-in zero-dependency `stdio` MCP server (`@meinter/mcp`).

---

## Screenshots

| Builder Canvas (Desktop Frame + CodeMirror 6) | Responsive iPad Frame | Preview Showroom (iPhone Frame) |
| :---: | :---: | :---: |
| <img src="./.github/assets/screen-builder-desktop.png" alt="Builder Canvas with Desktop hardware frame and CodeMirror 6 editor" width="100%" /> | <img src="./.github/assets/screen-builder-ipad.png" alt="Builder Canvas with iPad hardware frame" width="100%" /> | <img src="./.github/assets/screen-showroom-iphone.png" alt="Template Preview Showroom with iPhone Dynamic Island frame" width="100%" /> |

---

## Download (`v2.4.1`)

| Platform / Channel | Artifact | Size | SHA-256 |
| :--- | :--- | ---: | :--- |
| **Windows (x64 Installer)** | [`meInter_2.4.1_x64-setup.exe`](https://github.com/methastrategy/meInter/releases/download/v2.4.1/meInter_2.4.1_x64-setup.exe) | `2.79 MB` | `25c13088f8a2f7f4f4e2c501e8e8f5bea42b6b69a766fa7821a3f687cd8bdf4f` |
| **Web Build (Static Archive)** | [`mecraft-meinter-web.zip`](https://github.com/methastrategy/meInter/releases/tag/web-v2.4.1) | `669.5 KB` | `322af7dd73fceccdc822d33aee2616803dc4e84ec08e6e0010a55b551dab334f` |

> [!NOTE]
> **Windows SmartScreen (คู่มือสำหรับไฟล์ติดตั้ง Windows):** ตัวติดตั้งยังไม่ได้ทำ EV code-signing ดังนั้น Windows SmartScreen อาจแสดงหน้าเตือน **"Windows protected your PC"** ให้ตรวจสอบค่า SHA-256 ด้านบนด้วย `Get-FileHash` แล้วกด **More info → Run anyway** เพื่อติดตั้งตามปกติ

---

## Three Ways to Work

| Mode | Backend Needed | Best For | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **1. Browser VFS (`Builder Mode`)** | None | Prototyping, starters, offline demos | Recent-First Home Hub, `New Blank` (HTML/TSX), `10` starter templates + `27` sections, IndexedDB multi-project library, 3-mode Export ZIP (`offline` / `cdn` / `vite-react`) |
| **2. Local Folder (`File System Access`)** | None (Chromium) | Editing local HTML/React folders quickly | Zero CLI setup — pick a folder straight from the browser or native Tauri dialog and save patches back to disk |
| **3. Local Daemon + Vite Plugin (`Code-First`)** | `npm run daemon` (`127.0.0.1:5185`) | Live Vite / React repositories | `fs.watch` SSE live sync, optimistic `expectedBefore` conflict checks (`409`), loopback dev-server proxy, CSS `@theme`/`@keyframes` + JSX prop patching, `@meinter/mcp` |

---

## Key Features (`v2.4.1`)

- **Recent-First Home Studio Hub:** Quick Start row (`New Blank`, `Browse Templates`, `Open Local Folder`, `Attach Daemon…`), `Recent Workspaces` above the fold (with `Dup`/`Ren`/`Del`), `4`-card featured strip, and a full-page **Template Gallery** with search and category filters (`All`, `Dark`, `Light`, `Thai`, `React`).
- **Device Frames & Live Preview Showroom:** Shared Darkroom metallic frames for **Desktop** (`1280×720`), **iPad** (`768×1024`), and **iPhone** (`390×844` with Dynamic Island + dedicated non-overlapping status bar and Home Indicator). Toggleable in Builder Canvas via `Frame`.
- **Surgical AST & CSS Patching:** UTF-16 range splicing (`src/code-engine/ast-patcher.ts` + `css-patcher.ts`) for `.html`, `.tsx`, `.jsx`, and `.css`, preserving comments, quotes, and formatting. Dynamic class expressions stay read-only to prevent unsafe rewrites.
- **Lazy CodeMirror 6 Source & Diff Drawer:** Inspect unified diffs, edit directly with syntax checking, search, apply, or revert without bloating initial eager load.
- **Motion Studio (`0 kB` Runtime JS):** Compositor-first CSS animation/transition compiler with RK4 spring `linear()`, `scroll()`/`view()` helpers, View Transitions, WAAPI playhead scrubbing, and `prefers-reduced-motion` support.
- **Live Audit HUD & Style Shuffle:** Real-time `oklch()` WCAG 2.1 contrast and Anti-Slop lint checks with autofix suggestions, plus `12` WCAG-AA palettes and `6` Thai–Latin font pairs with 4-axis locks (`palette`, `font`, `radius`, `spacing`).
- **State Pinning & Split Canvas:** Pin `:hover`, `:focus`, `RM` (Reduced Motion), `Theme` (`Auto` / `Light` / `Dark`), `200%` root text zoom, or inspect side-by-side `390px + 1280px` Split view with `Swap`.
- **Asset Manager & 3-Mode Export ZIP:** Built-in SVG sanitizer and offline inliner, exporting as `offline` (self-contained), `cdn`, or `vite-react` starter archive.

---

## Quick Start

### Run From Source

```powershell
# Clone and install
git clone https://github.com/methastrategy/meInter.git
cd meInter
npm ci

# Start the web studio (http://localhost:5184)
npm run dev

# Start the local Code-First daemon (binds strictly to 127.0.0.1:5185)
npm run daemon

# Build & run the stdio MCP server
npm run mcp:build
npm run mcp

# Verify types (app + daemon), unit tests, and production bundle
npm run typecheck
npm test
npm run build
```

> [!TIP]
> When routing a Vite dev server through the daemon proxy (`http://127.0.0.1:5185/proxy/`), start Vite with `--base=/proxy/` so root-relative module imports resolve cleanly behind the authenticated proxy prefix.

---

## Keyboard Shortcuts

Shortcuts work both on the host UI and inside the live preview iframe via the nonce-verified `mi:keydown` bridge.

| Action | Shortcut |
| :--- | :--- |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` (or `Ctrl+Shift+Z`) |
| Command Palette | `Ctrl+K` |
| Save Active Workspace | `Ctrl+S` |
| Tool Modes (`Select` / `Insert` / `Preview`) | `V` / `I` / `P` |
| Distance Redlines | `Alt` + Hover |
| Zoom In / Out / Reset | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` |
| Duplicate / Delete Selected Element | `Ctrl+D` / `Delete` |
| Copy AI Context Bundle | `Ctrl+Shift+C` |
| Close Menus / Exit Mode / Deselect | `Escape` |
| Open Keyboard Shortcuts Reference | `?` |

*(On macOS, use `Cmd` in place of `Ctrl`.)*

---

## MCP Integration

Build the zero-dependency `stdio` MCP server (`npm run mcp:build`) and register it with any MCP-compatible coding agent (Claude Desktop, Cursor, Antigravity, etc.):

```json
{
  "mcpServers": {
    "meinter": {
      "command": "node",
      "args": ["/absolute/path/to/meInter/dist/mcp-server.mjs"],
      "env": {
        "MEINTER_DAEMON_URL": "http://127.0.0.1:5185",
        "MEINTER_DAEMON_TOKEN": "<ephemeral-token-from-daemon>"
      }
    }
  }
}
```

Exposed tools:
- `meinter_get_selection` — Read the selected element's file, line/col, classes, computed styles, and snippet.
- `meinter_apply_patch` — Apply surgical `classes`, `text`, `css-var`, `jsx-prop`, `delete`, or `duplicate` patches with `expectedBefore` conflict checks.
- `meinter_audit_viewport` — Fetch the live WCAG / Anti-Slop `AuditReport` or lint a CSS file statically.

---

## Security & Architecture

- **Loopback-only daemon:** Strictly binds to `127.0.0.1`, constant-time bearer token auth, `HttpOnly; SameSite=Strict` cookie for `/proxy/*`, Origin allowlist on HTTP + WebSocket upgrades, symlink-aware path sandboxing, and zero token persistence in web storage.
- **Preview isolation:** Opaque-origin `srcdoc` iframes (`sandbox="allow-scripts allow-forms"` or `allow-scripts` in the showroom — **never** `allow-same-origin` for untrusted/same-origin content), `referrerpolicy="no-referrer"`, and 4-pass SVG sanitization.
- **BYOK AI privacy:** API keys live strictly in memory (never persisted to `localStorage`/IndexedDB). Custom endpoint checks block loopback/private targets including IPv4-mapped IPv6 (`::ffff:`).
- Read [SECURITY.md](SECURITY.md) for vulnerability reporting and [docs/meInter-architecture-blueprint.md](docs/meInter-architecture-blueprint.md) for ADRs and internals.

---

## Contributing & License

Contributions, bug reports, and feature requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).

Licensed under the **[MIT License](LICENSE)** — Copyright (c) 2026 Metha / methastrategy.
