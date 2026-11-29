# Contributing to Pixelsound

Thanks for taking the time to improve the project. Pixelsound is a local-first
media tool; changes should protect that focus, the non-destructive workflow and
the quality of the interface.

## Before you start

- Read `docs/ARCHITECTURE.md` and `docs/DEVELOPMENT.md`.
- Search existing issues and pull requests.
- For a large feature, open an issue first to agree on scope and design.
- Do not include third-party media, proprietary fonts, credentials or generated
  user data in a PR.

## Reporting bugs

Use the bug report template. Include:

- Pixelsound version, Windows version and architecture;
- the module (Image Studio, Batch, Audio, Queue, History, Settings);
- exact steps and expected vs actual behavior;
- source media format, dimensions/duration and whether the file is
  unusually large or malformed;
- relevant error text. Do not upload private media; use a synthetic file if
  possible.

Security issues: follow `SECURITY.md` and do not open a public issue.

## Pull requests

1. Fork the repository and create a focused branch.
2. Keep the change scoped; avoid drive-by refactors.
3. Add or update tests for logic changes.
4. Run:
   ```bash
   npm run typecheck
   npm test
   npm run audit:i18n
   ```
5. If the UI changes, run `npm run capture` and include updated screenshots
   only when deliberate.
6. Write an imperative commit subject under ~72 characters. Explain the “why”
   in the body when useful.
7. Open a PR using the template. Fill in the test plan and any trade-offs.

### Code standards

- Strict TypeScript; no gratuitous `any`.
- Renderer media access only through `window.pixelsound`.
- Main-process input validation for every IPC entry point.
- Keep pure media modules free of Electron imports so they stay testable.
- Add new visible strings to the Chinese dictionary and run the audit.
- Follow the design tokens and primitives; avoid one-off colors or type scales.
- Respect `prefers-reduced-motion`.
- Use argv arrays for FFmpeg; never a shell string.

### Licensing

By contributing, you agree that your contribution is licensed under the
repository's MIT License. Third-party code or assets must be compatible and
noted in `THIRD_PARTY_NOTICES.md`. Do not remove license headers.

## Local quality checklist

- [ ] Original files remain untouched in your manual test.
- [ ] Output collision naming behaves correctly.
- [ ] Canceled jobs clean up partial files.
- [ ] Cancel/retry/queue idle states remain coherent.
- [ ] English and Chinese screens are both readable.
- [ ] Dark and light themes both hold up.
- [ ] No new network calls or telemetry.
- [ ] `npm test` and typecheck are green.

## Community

Be direct, kind and specific. Critique the work, not the person. Maintainers may
close proposals that conflict with the project's local-first, no-ads,
non-destructive principles.
