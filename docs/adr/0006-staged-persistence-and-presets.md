# ADR 0006 — Staged JSON persistence and custom presets

Status: accepted · Date: 2026-12-24 · Supersedes: ADR 0002's "in-memory state remains authoritative after a failed write" clause

## Context

ADR 0002 chose plain JSON files with atomic temp-to-final renames and a serial
write chain. Reviewing that model against real failure modes (disk full,
antivirus lock contention, permission errors, concurrent settings/history
updates) exposed three gaps:

1. Callers updated in-memory state and notified listeners before the disk
   write finished. A failed write was only logged, leaving memory and disk
   permanently diverged.
2. Promise chains that did not recover from rejection swallowed all later
   writes on the same chain (chain poisoning).
3. Users could not save named image retouch recipes or audio output presets
   across sessions.

## Decision

- Introduce `StagedJsonStore<T>` (`src/main/services/stagedJsonStore.ts`) for
  settings, history and the new `PresetStore` (`services/presets.ts`,
  `presets.json`).
- Each store keeps `committed` (last snapshot confirmed written) and `desired`
  (current staged snapshot) plus a monotonically increasing `revision`.
  Mutations update `desired` immediately and enqueue a serialized write of
  that snapshot on `writeChain`.
- A failed disk write rejects the caller's promise, restores `desired` from
  `committed` only if `revision` still equals that write's revision (so newer
  in-flight edits are never clobbered), emits no change notifications, and
  recovers `writeChain` via `.catch(() => undefined)` so subsequent writes run.
- IPC handlers for settings, presets and history perform async filesystem work
  and surface write failures to the renderer; `settings:reset` commits default
  settings through the same store.
- Custom presets are sanitized and capped in `shared/presets.ts` before
  touching disk. Preset listeners are notified only after a successful write.
- Batch Convert accepts `options.recipe` (an `ImageRecipe` template from Image
  Studio or attached inline). Image tone, geometry, effect and watermark come
  from the template; batch format, quality, resize, metadata and naming remain
  controlled by the batch settings. Without a template, batch watermark is
  forced off.

## Reasons

- Silent divergence between what the UI shows and what survives a restart is
  worse than an explicit error the UI can display.
- Rolling back only when the failed revision is still the latest preserves
  concurrent user edits while keeping disk and memory consistent.
- Reusing JSON + atomic rename + `renameWithRetry` keeps the zero-native-DB
  property from ADR 0002.

## Consequences

- Callers must `await` settings/history/preset mutations (or handle rejection);
  fire-and-forget calls without `.catch()` are no longer acceptable.
- Tests must cover out-of-order write failures, concurrent staging during a
  failing write and chain recovery — included in the 111-case suite.
- Packaged smoke tests verify preset save/list/remove round-trip and
  `settings:reset` against the built application.
