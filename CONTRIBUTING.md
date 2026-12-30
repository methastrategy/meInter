# Contributing to meInter

Thank you for contributing to **meInter**!

## Local Setup

Requirements:
- Node.js `22+` (CI runs Node `24`)
- npm `10+`
- Rust toolchain + WebView2 *(only needed for Tauri desktop builds in `src-tauri/`)*

```powershell
git clone https://github.com/methastrategy/meInter.git
cd meInter
npm ci
npm run dev
```

## Useful Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite web studio (`http://localhost:5184`) |
| `npm run daemon` | Start local Code-First daemon (`127.0.0.1:5185`) |
| `npm run mcp:build` / `npm run mcp` | Bundle and run the stdio MCP server |
| `npm run typecheck` | Typecheck app (`tsconfig.json`) and daemon (`tsconfig.daemon.json`) |
| `npm test` | Run Vitest unit and security suites |
| `npm run build` | Typecheck + build production web bundle into `dist/` |
| `npm run desktop:dev` | Run native Tauri v2 desktop window in dev mode |

## Engineering Guidelines

- **No instrumentation leaks:** Never persist `data-meinter-id` markers in starter templates, patched files, or exported archives.
- **Keep eager bundle lean:** Lazy-load heavy modules (Babel AST parser, CodeMirror 6, template catalog, preview showroom).
- **Security first:** Never weaken iframe `sandbox` rules (no `allow-same-origin` on untrusted/same-origin frames), daemon bearer auth, path sandboxing, or SSRF guards.
- **Thai–Latin typography:** Maintain `letter-spacing: 0` on Thai copy and `line-height >= 1.5–1.7` to prevent diacritic clipping.
- **Conventional Commits:** Use `feat:`, `fix:`, `refactor:`, `perf:`, `test:`, `docs:`, or `chore:`.

## Quality Gate (Before Opening a PR)

Run all three checks fresh after your final edit:

```powershell
npm run typecheck
npm test
npm run build
```

Include a concise summary of what changed, why, and verbatim test/build results in your pull request.
