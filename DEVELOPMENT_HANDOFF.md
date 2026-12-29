# Kindlemark development handoff

Read [AGENTS.md](AGENTS.md) first. This file records where the project stands.

## Current state

- **Version:** 1.0.0 (`native/Cargo.toml`). Nothing is released yet.
- **Repository and update feed:** <https://github.com/TechSavageWorks/Kindlemark>, public. The app reads `releases/latest` of this repository; release assets are `Kindlemark.exe` and `SHA256SUMS`.
- **Platform:** Windows 10 and 11, 64-bit. The same game files also run in a browser from `index.html`.

## How it is built

The game is plain script files with no build step. The Windows app is a Rust program (`native/`) that embeds the V8 script engine and the Skia drawing library and runs the files in `src/scripts.txt`. `paper/` stands in for the browser page. There is no browser and no web view in the app.

| Part | Where | Notes |
|---|---|---|
| Rules, content, story | `src/data.js`, `lore.js`, `engine.js`, `ai.js` | No page access; run in Node. |
| Artwork, mist, map, panels | `src/art.js`, `fog.js`, `board.js`, `ui.js`, `style.css` | All art is drawn in code. |
| Page engine for the app | `paper/` | Reads `index.html` and `src/style.css` through the generated `paper/page.js`. |
| App screens | `paper/app.js` | About, updates, full screen, quit. Reaches the game through `K.ui`; the game reaches it through `K.app`. |
| Windows host | `native/src/*.rs`, `native/js/shim.js` | Window, drawing, text, sound, saving, `KHost`, and `KTest` for tests. |

## Commands

See the Commands section of [AGENTS.md](AGENTS.md). Building needs Rust (stable, MSVC), the Visual Studio C++ build tools with a Windows SDK, and `curl.exe`. V8 and Skia are downloaded ready-made by their crates on the first build, so a clean build takes minutes, not hours. Always build with `native\build.ps1` (or `scripts\ci\build-windows.ps1`): it works around a link the V8 build script cannot make without extra Windows rights. Do not change the `skia-safe` features without checking that a ready-made Skia exists for the new set; otherwise the build silently compiles Skia from source.

## Where the app keeps things

| What | Where |
|---|---|
| Saved game and settings | `%APPDATA%\Kindlemark\storage.json` |
| Window size and position | `%APPDATA%\Kindlemark\window.json` |
| Log | `%APPDATA%\Kindlemark\Kindlemark.log` |

Settings keys start with `kindlemark.`; see rule 11 in AGENTS.md before renaming any.

## What was verified, and where

On the developer PC (Windows 11, RTX 4090), on branch `feat/windows-app`:

- `node tests/paper.js`, `rules.js`, `worlds.js`, `trade.js`, `review.js` and `simulate.js 2` pass.
- `scripts\ci\smoke.ps1` passes against the built 1.0.0 exe with its embedded scripts: 17 s with the graphics card, 50 s with the processor renderer (`KINDLEMARK_RASTER=1`).
- The same play-through passes at 960x600, 1280x720 at 125%, 1920x1200 at 150% and 2560x1440 at 200%.
- Browser against app layout: every panel's boxes match at four window sizes, except one note box whose height depends on timing.
- Kept pictures against direct drawing: at most 2 of 255 apart on 13 screens.
- Sound: each of the nine game sounds, played through Chrome's sound engine and through `paper/sound.js`, is within about 1 dB in loudness with the same length. Nobody has listened to the app's speakers output yet.
- Frame work at 1920x1080: 3.6 to 4.5 ms.

On GitHub (pull request 1, first push): the hosted Windows job built in 2 min 39 s and played the app through in 63 s on a machine with no graphics card.

## CI and releases

- **Checks** (`checks.yml`): a Linux job (root allowlist, Node tests) and a Windows job (build, hidden play-through, upload with 3-day retention).
- **Hosted-only exception:** the Windows job runs on GitHub's `windows-latest` because Rust and the C++ build tools have not been verified on the organization's own build machines. Revisit if queue time becomes a problem.
- **Release** (`release.yml`): run by hand on `main` with the version. It refuses when the version does not match `native/Cargo.toml`, when `docs/releases/v<version>.md` is missing, when a release of that version exists, or when the signature is missing, invalid or not timestamped. Signing is described in [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).
- The `release` environment holds the three Azure identifiers. `PRIVATE_NAME_PATTERNS` is a repository secret.

## Known limits and exceptions

- **No license chosen.** The source is public to read; the README says so and has no License section. Third-party notices ship with the app.
- **Update notice placement:** a card in the bottom-right corner of the title screen. During a game a note slip announces the new version instead, so the map is never covered.
- **Screen readers:** the app draws everything itself and exposes no accessibility tree. Keyboard control works throughout.
- **README screenshots** are not in yet. They follow in a separate change after the first release is verified (Windows first).
- Hand cursors: grab, grabbing and move all show the four-way arrow.
- `--no-msaa` exists for comparison only; the default (multisampled edges) is both closer to the browser and about twice as fast.

## Approvals on record

The owner approved, for this task: a native Windows app that runs the same game files, with no web view; signing with the existing Azure setup; the full release path (push, pull request, merge when checks pass, publish the signed release); and public source in one public repository. This is history, not a standing grant.

## Release timings

None yet. Record queue, build, test, sign, publish and verify times here after each release.
