# ADR 0007 — WebGL optical bench with non-blocking link and SVG blueprint fallback

Status: accepted · Date: 2026-12-24 · Supersedes: none

## Context

The redesigned Home screen centers on an optical instrument: a collimator, a
flint prism on a brass rotary stage and a continuous Newton spectrum fan. The
studio's design rules forbid fake data, external/AI-generated images and UI
jank, and the app must remain fully usable on machines with disabled or lost
GPU contexts (headless environments, remote desktops, driver resets).

## Decision

- Render the instrument in pure-code WebGL1 (`OpticalBench3D.tsx`) with a
  fragment shader that ray-traces the scene (SDF geometry, Fresnel reflections,
  Beer–Lambert glass tint and spectral dispersion fan). No texture files or
  raster assets are used.
- Compute dispersion geometry with Snell's law in shared TypeScript
  (`traceDispersion`, IOR samples 1.50–1.70) and keep camera focal length,
  prism vertices and beam vectors identical between TypeScript, GLSL uniforms
  and the SVG fallback projection. HUD readouts (IOR and incidence angle) come
  from that trace, and concurrency chips report real settings values.
- Link shaders without blocking the main thread using
  `KHR_parallel_shader_compile` (`COMPLETION_STATUS_KHR` polled every 40 ms,
  25 s timeout). Show a pure-code SVG blueprint projected with the same camera
  while linking, and keep it permanently when WebGL is unavailable, link times
  out or `webglcontextlost` fires (`data-fallback` attribute reflects state).
- Cross-fade the WebGL canvas in over 500 ms only after the first frame is
  drawn so there is never a blank flash.
- Run `requestAnimationFrame` only while Home is the active page and
  `document.hidden` is false; stop the loop on unmount, page switch and
  `prefers-reduced-motion` (which draws a single static frame).
- Keep GLSL free of non-portable constructs (`struct`/`out` params, multiple
  early returns that trigger ANGLE X4000 warnings) and verify zero shader
  warnings in automated checks.

## Reasons

- Synchronous `gl.linkProgram` on a heavy ray-tracing shader can stall the UI
  for hundreds of milliseconds to seconds on some drivers; parallel compile
  removes that stall.
- Sharing camera math between WebGL and SVG makes the transition between
  fallback and live render seamless rather than a jump cut.
- Pure-code geometry satisfies reproducibility and offline/no-asset rules and
  keeps the binary small.

## Consequences

- Shader parameter changes must be mirrored in `traceDispersion` and
  `projectBenchPoint`; smoke/E2E review checks both `data-fallback=false` and
  forced-fallback SVG screenshots in dark and light themes.
- Approximate per-frame render cost on reference hardware is ~4–5 ms at hero
  card size, leaving ample budget for 60 fps.
