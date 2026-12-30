# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.4.x` | Yes |
| `< 2.4.0` | No (please upgrade to latest `2.4.x`) |

## Reporting a Vulnerability

If you discover a security vulnerability in **meInter**, **do not open a public GitHub issue**.

Instead, please report it privately via **GitHub Security Advisories**:
- https://github.com/methastrategy/meInter/security/advisories/new

Include:
- Affected version and component (`daemon`, `mcp`, `iframe bridge`, `ai-assistant`, `tauri`, etc.)
- Minimal steps to reproduce or proof of concept
- Potential impact

We aim to acknowledge reports within **72 hours** and coordinate a fix before public disclosure.

## Security Architecture & Boundaries

- **Loopback-only daemon (`daemon/server.ts`):** Binds strictly to `127.0.0.1`, requires constant-time bearer token auth, sets `HttpOnly; SameSite=Strict` proxy session cookies for `/proxy/*`, enforces Origin allowlists on HTTP and WebSocket upgrades, and resolves workspace paths symlink-safely.
- **Preview iframe isolation:** Renders user HTML/TSX inside opaque-origin `srcdoc` sandboxes (`allow-scripts allow-forms` or `allow-scripts` in the Template Preview Showroom) without `allow-same-origin`, blocking access to host storage and DOM.
- **Zero-persistence secrets:** Daemon bearer tokens and BYOK AI API keys are held strictly in memory and never written to `localStorage`, `sessionStorage`, or IndexedDB.
- **SSRF & content hardening:** AI endpoint validation rejects loopback and private IP ranges including IPv4-mapped IPv6 (`::ffff:`), and uploaded/imported SVGs pass through a multi-pass sanitizer before storage or preview.
- **MCP server (`mcp/server.ts`):** Communicates exclusively over `stdio` JSON-RPC 2.0, logs diagnostics to `stderr` only, never prints bearer tokens, and restricts daemon URLs to loopback.
