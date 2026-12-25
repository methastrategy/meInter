<p align="center">
  <img src="./.github/assets/banner.webp" alt="meInter Studio Banner" width="100%" />
</p>
<div align="center">
  <img src="./.github/assets/icon.png" alt="meInter Studio Icon" width="84" height="84" />
  <h1>meInter Studio</h1>
  <p><strong>UI/UX Prototyping, Design Systems &amp; Code Export</strong></p>
  <p>ออกแบบ UI/UX Prototyping, ระบบ Design System, Multi-Page, Component Master/Instance และส่งออกโค้ดในเครื่อง 100%</p>
  <p>
    <a href="https://meapps.vercel.app/meinter/"><img src="https://img.shields.io/badge/Status-v1.1.0-a3e635?style=for-the-badge&labelColor=111215" alt="Status v1.1.0" /></a>
    <a href="https://meapps.vercel.app/meinter/"><img src="https://img.shields.io/badge/Web%20Studio-Open%20App-e4e4e7?style=for-the-badge&labelColor=111215" alt="Web Studio" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-a1a1aa?style=for-the-badge&labelColor=111215" alt="MIT License" /></a>
  </p>
</div>

> [!NOTE]
> **Frameless Darkroom Shell:** Built with Neutral Darkroom surfaces, **Chalk Monochrome (`#e4e4e7`)** chrome, and **Electric Lime (`#a3e635`)** precision selection guides — matching `meIDE` and `meAnima Studio` with a native frameless window (`decorations: false`) on desktop and an auto-scaled `1920x1080` virtual desktop monitor on the web.

---

## Overview

Vector UI/UX prototyping workbench powered by a **Rust + WebAssembly (`meinter-core` / `meinter-render`)** engine featuring Taffy Auto-Layout, WebGPU/WebGL2 SDF rendering, hybrid Thai/Latin typography (`IBM Plex Sans Thai` + `Plus Jakarta Sans`), and clean code export.

### Capabilities

| Area | Details |
| :--- | :--- |
| **Home Startup View** | Template launcher (`Mobile 390×844`, `Desktop 1440×900`, `Component Card`, `Design System Sheet`), recent local documents, and drag-and-drop import |
| **Multi-Page Schema (`v1.1`)** | Create, rename, switch, and delete pages; automatic lossless upgrade from legacy `.meinter` `v1.0` files |
| **Components & Overrides** | Convert any Frame to a Component Master, instantiate across pages, edit Master to sync live, keep local overrides, or detach |
| **Image Layers** | Insert PNG/JPG/WebP via tool (`I`) or drag-and-drop with `cover`/`contain`/`fill` fit, radius clipping, alt text, and embedded safe asset storage |
| **Auto-Layout & Design Tokens** | Flexbox row/col, gap, padding, align/justify, hug/fill/fixed sizing, live `$token` bindings (`color`, `spacing`, `radius`, `fontSize`) |
| **Power-User Workbench** | `Ctrl+K` Command Palette, `Shift+1` Zoom to Fit, `Shift+2` Zoom to Selection, Artboard presets, full-edge dock resizers |
| **Export Pipeline** | `SVG`, `PNG (1x/2x/3x)`, standalone `HTML + CSS` with `:root` token vars, `Tailwind` markup, and CSS Tokens copy |

- **Supported Formats:** `.meinter` (`v1.0` & `v1.1`) · `.json` · `SVG` · `PNG` · `HTML + CSS` · `Tailwind`
- **Privacy Standard:** 100% In-Device RAM Execution — zero cloud uploads, zero telemetry.

---

## Development & Verification

```powershell
# Install dependencies
npm install

# Web preview (1920x1080 virtual desktop stage on http://localhost:5184)
npm run dev

# Native frameless Tauri desktop live-reload (keeps Cargo artifacts off D:)
npm run dev:live

# Typecheck, unit tests, and production web bundle
npm run typecheck
npm test
npm run build
```

### Rust / WASM Engine Tests

```powershell
$env:CARGO_TARGET_DIR = 'C:\.cargo-target'
cargo test -p meinter-core -p meinter-render
cargo check --target wasm32-unknown-unknown -p meinter-wasm
```

---

## License

Licensed under the **[MIT License](LICENSE)** — Copyright (c) 2026 Metha / methastrategy.
