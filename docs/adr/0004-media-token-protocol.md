# ADR 0004 — Media previews: tokenized `ps-media://` protocol with streaming

Status: accepted · Date: 2026-11-29 · Supersedes: none
(amends 2026-12-24: responses are streamed, not read whole)

## Context

The audio studio needs seekable in-app playback of arbitrary input
files without exposing filesystem paths to the renderer.

## Decision

FFmpeg produces a lightweight MP3 proxy in the OS temp dir; the main
process registers an opaque `ps-media://audio/<token>` URL per proxy
through a random-UUID token registry (capped at 120 entries). The
custom protocol handler validates the token, then serves the file
with `createReadStream`, honoring `Range` requests via
`parseRangeHeader`.

## Reasons

- Tokens mean the renderer never learns a real path and cannot probe
  arbitrary files — a compromised renderer can only replay URLs it
  was explicitly handed, and only until eviction.
- `stream` + `supportFetchAPI` privileges give `<audio>` seekable
  playback; Range support avoids re-fetching whole proxies on seeks.
- Streaming (instead of `readFile` + slice) keeps constant memory for
  arbitrarily long proxies; the amendment removed a hidden O(file
  size) copy per request.
- An in-process `protocol.handle` avoids running a localhost HTTP
  server, which would widen the attack surface to other local
  processes.

## Consequences

- Proxies accumulate in temp; the media cache cleanup drops files
  older than 72 h at startup.
- `Content-Type` is fixed to `audio/mpeg` because every served file
  is a proxy MP3 — not the original format.
- `parseRangeHeader` is a pure exported function with unit tests
  covering open/closed/malformed/unsatisfiable ranges.
