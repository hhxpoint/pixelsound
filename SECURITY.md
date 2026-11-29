# Security policy

## Supported versions

| Version | Support |
| --- | --- |
| 0.1.x | Security fixes while v0.1 is current |
| Older / unofficial builds | Not supported |

## Reporting a vulnerability

Please use GitHub Security Advisories:

https://github.com/hhxpoint/pixelsound/security/advisories/new

Do not open a public issue for a suspected vulnerability. Include:

- affected version and Windows build;
- a minimal reproduction and required source file characteristics;
- impact assessment;
- whether the renderer, main process, media protocol or bundled binaries are
  involved.

You can expect an acknowledgement within a reasonable best-effort window. This
is a volunteer open-source project; there is no bug bounty.

## Threat model

Pixelsound is a local desktop application operating on user-selected media.

- The **renderer is untrusted**: sandboxed, context-isolated, no Node.js. IPC
  handlers validate inputs.
- The **main process is trusted**: it can read/write files and spawn the bundled
  FFmpeg/FFprobe sidecars.
- **Media files are untrusted input**. Sharp and FFmpeg parse them and may have
  their own vulnerabilities. Keep dependencies updated and do not open files
  from sources you distrust.
- **No application network stack** is used for processing. External links are
  limited to http(s) and opened in the system browser.
- **Preview media tokens** are random and map only to files created by the
  analyser. The protocol does not serve arbitrary paths.
- **Packaged CSP** restricts scripts, styles, images, media, fonts and
  connections. DevTools are disabled in packaged builds.
- **Unsigned builds**: v0.1 is not code-signed. Verify the published SHA-256
  checksum and understand that SmartScreen warnings are expected.
- **Bundled engines**: FFmpeg/FFprobe are GPL-3.0 builds invoked as separate
  processes. Their vulnerabilities are outside Pixelsound's own process, but a
  malicious media file still exercises their parsers. See
  `THIRD_PARTY_NOTICES.md`.

## Out of scope

- Denial of service from intentionally enormous media files on a local machine.
- Vulnerabilities requiring an already-compromised operating system, account or
  modified installation.
- Issues in unsigned third-party builds not produced from this repository.
- Social engineering or physical access.
