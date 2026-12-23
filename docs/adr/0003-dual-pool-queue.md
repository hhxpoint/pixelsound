# ADR 0003 — Queue model: dual pools in the main process

Status: accepted · Date: 2026-11-29 · Supersedes: none

## Context

Image and audio jobs have very different resource profiles: image
work is multi-threaded in-process (libvips pool), audio work is
out-of-process CLI (FFmpeg) with parsed progress. Jobs need
cancellation, retry, collision-safe outputs, and history.

## Decision

One `JobQueue` class in the main process with two independent
concurrency pools (image / audio), user-tunable in settings; FFmpeg
cancellation via a `CancellationState` holding the child process;
outputs allocated through a reservation set with `photo-N.ext`
collisions and atomic `.part-*` → final renames.

## Reasons

- A single shared pool would let a batch of 500 audio jobs starve an
  image export; separate pools give each kind a fair, predictable
  throughput.
- In-process queues keep state trivially correct (no IPC replay);
  the main process is already the arbiter of the filesystem.
- Reservations + case-insensitive keys prevent two concurrent jobs
  from allocating the same output name (Windows is case-insensitive).
- Cancellation is cooperative but hard where it matters: killing the
  FFmpeg child stops the encode immediately; image jobs check the
  cancel flag at stage boundaries and unlink partial outputs.

## Consequences

- Completed/canceled/failed jobs release their output-path
  reservations (fixed 2026-12-24, engineering plan F1.3); before that
  fix a retried job could shift from `photo.webp` to `photo-1.webp`.
- Queue state is memory-only; a crash loses the queue view, not the
  outputs (each job commits atomically). Persistent queues remain a
  roadmap item.
- The `.part-*` orphans from hard crashes are swept at startup after
  24 h (`sweepPartFiles`).
