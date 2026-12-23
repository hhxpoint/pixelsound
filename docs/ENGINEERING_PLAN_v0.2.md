# Pixelsound Engineering Plan — v0.2 Industrial Hardening

> Created 2026-12-24. This document is the single source of truth for the
> v0.2 engineering-hardening cycle. It records what was audited, what was
> found, and the ordered plan to fix it. Every item cites real code.

## 0. Baseline audit (2026-12-24)

Verified before any changes:

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ pass (tsc 7.0.2, strict) |
| `npm test` | ✅ 29/29 (11 unit + 18 real-media integration, 61s) |
| Working tree | clean, `main` == `origin/main` (a9345f5) |
| Code size | 38 source files, ~10.7k LOC TypeScript |
| CI | single `verify` job on windows-latest, green |
| `npm audit` | ❌ **12 vulnerabilities** (7 high, 5 moderate) — all in `node-tar` via dev toolchain |
| `npm outdated` | 24 packages behind; majors available: electron 45, vite 8, vitest 5, tailwind 4, react 19 |
| Dependabot | 7 open branches (5 npm, 2 actions, 1 imgbot) |
| Linting | **none** — no ESLint, no Prettier |

## 1. Findings (deep code review)

### F1. Correctness — main process

| ID | Severity | Location | Issue |
| --- | --- | --- | --- |
| F1.1 | low | `audioPipeline.ts` `computePeaks` | Comment claims "Decode up to five samples per loop"; loop actually decodes exactly **one** sample per iteration (2-byte stride, 4-byte guard). Harmless but misleading; also 8 kHz mono stream is trivially cheap — fix comment and guard. |
| F1.2 | medium | `index.ts` `will-navigate` | Guard blocks navigation unless URL is current or `http://localhost:` — the localhost exemption is too broad for a packaged app (any local port). Package builds load from `file://`; navigation to any localhost page should be refused when packaged. |
| F1.3 | low | `queue.ts` `executeImage` | After `exportImageFile` resolves, cancel path unlinks the output but the reservation in `reserved` set is never released — a retry re-allocates a new name (`photo-1.webp`) instead of reusing `photo.webp`. Reservations leak for the lifetime of the queue. |
| F1.4 | medium | `mediaProtocol.ts` | Whole proxy file is `readFile`-ed into memory, then sliced per Range request. A 100 MB proxy (long audio) is held fully in RAM and each seek copies a new slice. Should stream via `fs.createReadStream`. |
| F1.5 | low | `jsonFile.ts` `writeJsonAtomic` | `rename` onto an existing file can transiently fail with `EPERM`/`EACCES` on Windows (antivirus/indexer holds the destination). No retry. One failed settings/history write loses that update silently (writeChain continues). |
| F1.6 | low | `settings.ts` / `history.ts` | `this.writeChain = this.writeChain.then(() => writeJsonAtomic(...))` — if `writeJsonAtomic` rejects, the rejection is stored in `writeChain`; the awaited call in `update()` does surface it once, but the **chain itself becomes rejected** and every later `.then()` in `update()` also rejects with the stale error. Needs `.catch` that swallows-and-logs to keep the chain healthy. |
| F1.7 | low | `ipc.ts` `assertExistingFile` | Sync `fs.existsSync` on the IPC thread per call — fine for single files, but `media:probe-images` already filters with `fs.existsSync` per path in a loop over up to 500 entries (sync I/O on main). Use async `stat` with bounded concurrency. |
| F1.8 | medium | `ipc.ts` `media:probe-images` | `Promise.allSettled(unique.map(probeImage))` — 500 large images decoded concurrently by Sharp; each probe also builds a 280×200 thumb. Unbounded concurrency ⇒ multi-GB RSS spike and main-process event-loop starvation (Sharp worker pool mitigates CPU but not memory). Needs bounded concurrency. |
| F1.9 | low | `audioPipeline.ts` `convertAudio` | `.part-<timestamp>` temp suffix per attempt is good, but a killed FFmpeg (hard crash, power loss) leaves `.part-*` orphans forever; nothing sweeps them. Add a startup sweep next to the media-cache cleanup. |
| F1.10 | low | `imagePipeline.ts` `exportImageFile` | Same `.part-<Date.now()>` orphan risk as F1.9; shared sweep should cover both patterns. |

### F2. Security posture

Solid already: sandboxed renderer, `contextIsolation`, no Node in UI, CSP in
packaged builds, tokenized media protocol, guarded `openExternal`, permission
handler denies everything. Gaps:

| ID | Severity | Issue |
| --- | --- | --- |
| F2.1 | high | 12 `npm audit` vulnerabilities in `node-tar` (dev-chain only, not shipped) — must be patched before any release credibility claim. |
| F2.2 | medium | Workflows pin `actions/checkout@v4` etc. by tag — supply-chain best practice is SHA-pinned actions (this is exactly what the 2 open Dependabot action PRs address). |
| F2.3 | low | No periodic dependency audit (Dependabot exists for PRs; CI has no scheduled audit gate). |

### F3. Engineering infrastructure

| ID | Issue |
| --- | --- |
| F3.1 | No ESLint / Prettier. 10.7k LOC with zero static analysis beyond tsc. |
| F3.2 | No coverage tooling. 17 unit tests + 18 integration tests is thin for the surface (format matrix, naming, geometry, IPC validation, queue lifecycle mostly untested). |
| F3.3 | No ADRs; architecture is documented narratively but decisions (why JSON files, why two pools, why `ps-media` tokens) aren't recorded as decisions. |
| F3.4 | Performance claims ("UI stays responsive") are qualitative only; no measurement harness. |

## 2. Phased plan

Each phase is one or more commits, typecheck+test green before every push.

### Phase 0 — Audit & plan (this document)
- [x] Baseline verification
- [x] Findings F1.1–F3.4 recorded
- [x] This plan committed and pushed

### Phase 1 — Dependencies & tooling
- [ ] `npm audit fix` (node-tar chain) — verify test suite after
- [ ] Safe minor/patch upgrades within semver ranges (`npm update`)
- [ ] ESLint 9 flat config: `typescript-eslint` + `react-hooks` + `react-refresh`, zero-warning baseline
- [ ] Prettier with repo-standard config, format-on-commit for touched files
- [ ] CI: add lint + `npm audit --omit=dev` gate (runtime deps must be clean)
- [ ] Evaluate the 7 Dependabot branches: merge safe ones, close the rest with a note

### Phase 2 — Main-process correctness (F1.1–F1.10)
- [ ] Fix each finding; every fix ships with the smallest possible diff
- [ ] Add regression tests for queue reservation release (F1.3) and writeChain resilience (F1.6)
- [ ] Startup sweep for `.part-*` orphans (F1.9/F1.10)

### Phase 3 — Performance & resource governance
- [ ] Bounded-concurrency helper (own implementation, no new runtime dep) applied to `probeImages`/`probeAudio` (F1.8/F1.7)
- [ ] `ps-media` streamed responses (F1.4)
- [ ] Measure: preview render and batch-probe before/after on a 50-image fixture batch
- [ ] Document sharp concurrency settings decision

### Phase 4 — Test matrix expansion
- [ ] Unit tests: naming edge cases, geometry invariants, validation clamps, `allocateOutputPath` collisions, `jsonFile` corruption quarantine, settings sanitize
- [ ] Audio arg matrix: 7 formats × (normalize/gain/trim/mono/bitrate) snapshot-style assertions
- [ ] Watermark SVG matrix: 9 positions × 2 styles, XML escaping
- [ ] Target: ≥ 80 total test cases

### Phase 5 — CI/CD hardening
- [ ] SHA-pin all GitHub Actions
- [ ] Weekly scheduled audit workflow
- [ ] Release workflow: compute SHA-256 for artifacts, append to release notes
- [ ] Branch protection recommendation (documented, not enforced here)

### Phase 6 — Documentation & release
- [ ] CHANGELOG 0.2.0 (Keep a Changelog)
- [ ] ADRs: 0001 sharp+ffmpeg choice, 0002 JSON persistence, 0003 dual-pool queue, 0004 media token protocol, 0005 no-telemetry stance
- [ ] README/ARCHITECTURE/DEVELOPMENT synced to actual behavior (test counts, concurrency, security model)
- [ ] Version bump + tag (release build only after user confirms)

## 3. Non-goals for v0.2

- React 19 / Vite 8 / Tailwind 4 / electron-vite 6 major upgrades — churn
  without user-visible value; revisit after hardening.
- Feature work (recipes, tags, curves) — this cycle is reliability first.
- Code signing — requires a certificate purchase decision; tracked in ROADMAP.

## 4. Working agreements

- All work happens on `main` in small commits; each commit message follows
  Conventional Commits.
- Every phase ends with: typecheck → test → commit → push.
- No new runtime dependencies unless unavoidable; prefer stdlib.
- The bundled FFmpeg/Sharp behavior is never changed silently — all pipeline
  argument changes get tests.
