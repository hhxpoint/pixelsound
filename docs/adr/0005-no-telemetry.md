# ADR 0005 — No telemetry, no network: verification stance

Status: accepted · Date: 2026-11-29 · Supersedes: none

## Context

"Local-first, no telemetry" is a headline promise. Claims like that
are only credible if enforced structurally, not by policy alone.

## Decision

The app performs no network requests for processing, and the design
makes accidental network access hard and visible:

- Sandboxed renderer with `contextIsolation`, no `nodeIntegration`;
  the only bridge is the typed `window.pixelsound` API.
- CSP is injected in packaged builds; `connect-src 'self'` blocks
  renderer fetch/XHR to any remote host.
- `session.setPermissionRequestHandler` denies every permission.
- `setWindowOpenHandler` denies all window.open; external URLs go
  through `shell.openExternal` only after a protocol allowlist
  (http/https) check.
- `will-navigate` blocks all navigation away from the app origin in
  packaged builds (the localhost exemption is dev-only as of
  2026-12-24).
- All processing engines (Sharp, FFmpeg) are local binaries bundled
  at build time.

## Verification

- `grep -r "fetch(\|XMLHttpRequest\|net.request"` in `src/` yields no
  application networking; CI's lint + typecheck keep that honest.
- Release artifacts ship with SHA-256 checksums; the weekly audit
  workflow keeps the dependency tree visible.

## Consequences

- Crash diagnostics stay local (`electron-log` files in userData);
  there is no remote error funnel, so bug reports depend on users
  choosing to share logs. Accepted trade-off.
- If an opt-in diagnostics export is ever added, it must be an
  explicit user action writing a user-chosen file — never an upload.
