# ADR 0002 — Persistence: atomic JSON files over SQLite

Status: accepted (failure-handling consequence amended by ADR 0006) · Date: 2026-11-29 · Supersedes: none

## Context

Settings and output history need durable local persistence. Data
volumes are small (settings < 1 KB; history capped at 500 entries).
Candidates: SQLite, JSON files, electron-store.

## Decision

Plain JSON files in `userData` written through `writeJsonAtomic`
(`services/jsonFile.ts`): temp file + rename, with an EPERM/EACCES/
EBUSY retry loop for Windows handle contention and a `.corrupt-*`
quarantine on unparseable reads.

## Reasons

- Zero native dependencies; the file is user-inspectable and
  user-deletable, matching the local-first, no-black-box stance.
- Corruption quarantine beats crash-on-load: a damaged history file
  costs at most the history, never the app.
- SQLite's write durability is unnecessary at this scale; the write
  chain (`writeChain` promise serialization) prevents interleaved
  writes, which was the actual correctness risk.

## Consequences

- No queries across history beyond in-memory filters; acceptable at
  the 500-entry cap (`MAX_HISTORY_ENTRIES`).
- If history ever grows a search-heavy path, revisit with SQLite —
  the store interface (`HistoryStore`) is the seam.
- A failed persistence write is logged and skipped; the in-memory
  state remains authoritative until the next successful write.
