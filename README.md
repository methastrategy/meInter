<p align="center">
  <img src="./.github/assets/banner.webp" alt="meInter Studio Banner" width="100%" />
</p>
<div align="center">
  <img src="./.github/assets/icon.png" alt="meInter Studio Icon" width="84" height="84" />
  <h1>meInter</h1>
  <p><strong>Hybrid Visual Builder &amp; Code-First UI Editor</strong></p>
  <p>แก้ไข UI บนพรีวิวสดและเขียนแพตช์ลงไฟล์ HTML, TSX และ Tailwind จริงในเครื่อง 100%</p>
  <p>
    <a href="https://meapps.vercel.app/meinter/"><img src="https://img.shields.io/badge/Status-v2.0.0-a3e635?style=for-the-badge&labelColor=111215" alt="Status v2.0.0" /></a>
    <a href="https://meapps.vercel.app/meinter/"><img src="https://img.shields.io/badge/Web%20Studio-Open%20App-e4e4e7?style=for-the-badge&labelColor=111215" alt="Web Studio" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-a1a1aa?style=for-the-badge&labelColor=111215" alt="MIT License" /></a>
  </p>
</div>

> [!NOTE]
> **Code-First Edition (`v2.0.0`):** Active runtime entrypoint (`src/main.ts` / `src/ui/app-shell.ts`) runs the pure-TypeScript `src/code-engine/` AST patcher with an isolated iframe preview stage (`VfsWorkspaceClient` for zero-backend browser starters, or `DaemonWorkspaceClient` via `npm run daemon` for local repositories). Legacy `v1.1` Rust/WASM engine crates (`crates/meinter-*`, `src/wasm/`, `src/canvas/`, `src/studio/`) remain in the repository for reference and unit tests but are no longer loaded by the v2 app shell.

---

## Overview

Neutral Darkroom visual editor built around a single source of truth — **real source code**. Every visual tweak computes a reversible range-based unified diff against HTML, JSX/TSX, and Tailwind classes without persisting instrumentation attributes (`data-meinter-id`) to disk.

### Capabilities

| Area | Details |
| :--- | :--- |
| **Builder Mode (Browser VFS)** | Zero-backend starter templates (`HTML + Tailwind Hero`, `React + Tailwind Card`) running inside an opaque-origin `srcdoc` sandbox (`allow-scripts allow-forms`) |
| **Code-First Mode (Local Daemon)** | Attach any local repo via `npm run daemon` (`127.0.0.1:5185`), browse files, patch on disk with optimistic `expectedBefore` conflict checks (`409`), and tunnel local loopback dev servers |
| **Surgical AST Patcher** | `@babel/parser` + `@babel/traverse` UTF-16 range splicing (`src/code-engine/ast-patcher.ts`) preserves untouched formatting, quotes, and comments; locks dynamic class expressions to read-only |
| **Live Canvas & Gizmo Overlay** | Hover/select boxes, viewport presets (`390px`, `768px`, `1280px`, `Full`), zoom (`50%–150%`), double-click inline text editing, and `V` / `I` / `P` tool modes |
| **Audit Diff & AI Context** | Built-in unified diff trail, undo/redo command history, and one-click `Copy AI Context` (`Ctrl+Shift+C`) markdown bundle |
| **Security Boundaries** | Loopback-only daemon, constant-time bearer token auth, `HttpOnly; SameSite=Strict` proxy session cookie for `/proxy/*`, Origin allowlist on HTTP + WebSocket upgrades, symlink-aware path sandboxing, and zero token persistence in web storage |

- **Supported Formats:** `.html` · `.tsx` · `.jsx` · `.css`
- **Privacy Standard:** 100% Local Source-First Execution — zero cloud uploads, zero telemetry.

---

## Development & Verification

```powershell
# Install dependencies
npm ci

# Web editor (http://localhost:5184)
npm run dev

# Local Code-First daemon (binds strictly to 127.0.0.1:5185, prints ephemeral token)
npm run daemon

# Native frameless Tauri desktop live-reload (keeps Cargo artifacts off D:)
npm run dev:live

# Typecheck (src/ + daemon/), unit tests, and production web bundle
npm run typecheck
npm test
npm run build
```

> [!TIP]
> When attaching a Vite dev server through the daemon reverse proxy (`http://127.0.0.1:5185/proxy/`), start Vite with `--base=/proxy/` so root-relative module URLs resolve cleanly through the authenticated proxy prefix.

### Legacy v1.1 Rust / WASM Tests

```powershell
$env:CARGO_TARGET_DIR = 'C:\.cargo-target'
cargo test -p meinter-core -p meinter-render
cargo check --target wasm32-unknown-unknown -p meinter-wasm
```

---

## License

Licensed under the **[MIT License](LICENSE)** — Copyright (c) 2026 Metha / methastrategy.
