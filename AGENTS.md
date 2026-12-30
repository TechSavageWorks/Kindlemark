# Kindlemark standing instructions

Follow the [shared development guide and standing release rules](https://github.com/TechSavageWorks/.github/blob/main/docs/CROSS_AGENT_HANDOFF.md#standing-release-rules) for every change and release.

Read first: this file, then [DEVELOPMENT_HANDOFF.md](DEVELOPMENT_HANDOFF.md), then [docs/REPOSITORY_STANDARDS.md](docs/REPOSITORY_STANDARDS.md) (the shared repository standard, identical in every app repo; change it everywhere or nowhere). Where they differ, this file wins.

## What this is

Kindlemark is an original turn-based strategy game on a hex map, drawn to look like cut paper, yarn and felt. It has its own name, world, peoples, rules, numbers and artwork: never copy another game's names, units, art, text or tables into it.

The same game files run in two places:

- **In a browser:** open `index.html`. No build step.
- **In the Windows app:** `Kindlemark.exe`, a native program with no browser and no web view. It embeds the V8 script engine and the Skia drawing library and runs the files listed in `src/scripts.txt`.

## Layout

- `src/` the game. `data.js` content and numbers, `lore.js` story, `engine.js` rules (no page access, runs in Node), `ai.js` computer players, `art.js` artwork drawn in code, `fog.js` the mist (a WebGL shader with a plain fallback), `board.js` the map, `music.js` the music (written-out tunes and riff songs, with the same sound building blocks as the effects), `ui.js` panels, keys and saving, `style.css` the look. `scripts.txt` is the list the Windows app embeds, in order.
- `paper/` what stands in for a browser inside the app: `css.js`, `dom.js`, `style.js`, `layout.js`, `paint.js`, `events.js`, `boot.js` (a small page engine that reads `index.html` and `src/style.css`), `gl.js` (the mist shader in Skia's shader language), `sound.js` (sound worked out in software), `page.js` (generated), `native.js` (start-up in the app), `app.js` (the app's own screens: about, updates, full screen, quit). `dev.html` runs the game on Paper in a browser for comparison.
- `native/` the Windows program in Rust. `build.ps1` builds it; `js/shim.js` is the host's side of the script interface (`KHost`, and `KTest` for tests).
- `tests/` Node checks. `tools/` two generators. `scripts/` the root check and the CI build, smoke and signing scripts.
- `docs/` the story (`LORE.md`, generated), release notes in `docs/releases/`, README images in `docs/images/`.

## Commands

```powershell
node tests/rules.js; node tests/worlds.js; node tests/trade.js; node tests/review.js   # rules
node tests/paper.js            # page layer, mist fingerprint, app screens, sound
node tests/music.js            # the music: every song checked, three minutes played to memory (never to a speaker)
node tests/simulate.js 6       # complete computer-only games
node tools/paper-page.js       # rebuild paper/page.js after changing index.html or src/style.css
node tools/lore-doc.js         # rebuild docs/LORE.md after changing src/lore.js
scripts\ci\build-windows.ps1   # build dist\Kindlemark.exe
scripts\ci\smoke.ps1           # play the built app with its window hidden
python native/tests/update-run.py dist\Kindlemark.exe   # the updater, against a stand-in server on this PC
python native/tools/notices.py   # rebuild native/THIRD-PARTY-NOTICES.txt after changing Cargo.lock (--check only compares)
```

Run the built app against the working files, without rebuilding, with `Kindlemark.exe --dev src`. Add `--eval <file.js>` to run a test script with `KTest`, and `--hidden` to keep it off screen (hidden runs are silent unless `--sound` is given; never give it in a test, and seed `kindlemark.mute` and `kindlemark.music` off if you must).

Release: set the version in `native/Cargo.toml`, write `docs/releases/v<version>.md`, merge, then run **Actions > Release** on `main` with that version. It builds, signs, plays the signed file, and publishes `Kindlemark.exe` with `SHA256SUMS`. Those two asset names are what the app's updater and the README expect; don't rename them. See [docs/CODE_SIGNING.md](docs/CODE_SIGNING.md).

## Rules

1. **One game, two homes.** A change to `src/` or `index.html` must keep working in a browser and in the app. Don't add browser-only or app-only branches to the game files; app-only things belong in `paper/app.js`, which the game reaches through `K.app` (the Menu) and which reaches the game through `K.ui`.
2. **`paper/page.js` is generated.** After any change to `index.html` or `src/style.css`, run `node tools/paper-page.js`. `tests/paper.js` fails when it is stale.
3. **The mist shader exists twice:** as WebGL in `src/fog.js` and as Skia's shader language in `paper/gl.js`. Change both together, then set `MIST_SIGN` in `paper/gl.js` to the number `tests/paper.js` prints. If they differ, the app falls back to the plain mist.
4. **Paper is not a browser.** It supports what this game's page uses. Before using a CSS or page feature the game has not used before, check that Paper handles it (compare `paper/dev.html` with `index.html` in a browser), or add it to Paper.
5. **`src/scripts.txt` order matters:** Paper, then the game in the same order as `index.html`, then `paper/app.js`.
6. **Paper craft is the look.** Everything on screen is paper, yarn, felt, tacks or tape, and moves the way those do: slide, rock, swap between cut poses. No glows or fades. Honor reduced motion. Windows and panels keep their size as their content changes.
7. **A refused action says why** and offers the way forward. Chores that repeat get an automatic order.
8. **Updates are never automatic.** The app may check and tell; it downloads only on **Download update** and installs only on **Install and restart**. A failed or offline check never reads as "up to date". The update card, About page and install sheet are drawn by `card`, `about`, `review` and `whatsNew` in `paper/app.js`; keep them the single place that draws update screens. The host's half is `native/src/update.rs` (download, checks, swap) and the `update` block in `native/js/shim.js`; a download must pass size, SHA-256, program name and version, and a valid signature from the same signer before it can be installed.
9. **No system message boxes.** Prompts, errors and confirmations use the game's sheet and panels.
10. **American English spelling** in text, comments, names and file names.
11. **Saved games must keep loading.** Don't rename the keys in saved data or settings (`kindlemark.*`) without reading the old name too.
12. The root is an allowlist (`scripts/check-root.sh`). `index.html` is there because a browser opens it and the app reads its markup.
13. Docs-only changes don't bump the version or publish anything. A release is never replaced.
14. In messages to the owner, use only two bold markers: **⚠️ ACTION NEEDED:** when their input is required, and **🚀 PUBLISHED:** when a release and its files are verified. End each message with a short status.
15. **The README's user sections say what the player sees and does, not how it is made** (owner, 2026-12-29). No engines, libraries, file formats, checksums or drawing methods outside the Development section. The same goes for release notes.

## Cloud agent handoffs

For Claude Code and Codex Cloud, follow the [shared handoff standard](https://github.com/TechSavageWorks/.github/blob/main/docs/CROSS_AGENT_HANDOFF.md). Record approved project scope in the issue or draft PR before editing. Push small, reviewed checkpoints during the work and before long builds; include actual test results, blockers, and the next step. Have one writer per task branch, and preserve this repository's existing release rules. The GitHub checkpoint captures pushed work only.
