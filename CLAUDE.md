# RafaDex

Kid-first Pokédex PWA (3–6 yo, non-reader) for iPhone via Add to Home Screen.
All 1025 Pokémon; UI is image/color/sound only, copy in pt-BR; repo artifacts in English.

## Commands
- `python3 build.py` — full pipeline: reads `/Users/amais/project/pokedex` (read-only),
  writes `data/dex.js`, `precache.js`, `assets/sprites/*`, `version.js`, `sw.js`
  (all committed). `--force` re-converts media. Requires an ffmpeg with a WebP
  encoder (Homebrew's default `ffmpeg` formula lacks libwebp; `ffmpeg-full` has it;
  override binary via `RAFADEX_FFMPEG`).
- `python3 bump_version.py patch|minor|major` — bumps the `VERSION` file (semver).
  **Always follow with `python3 build.py`** so `version.js`/`sw.js` pick up the new
  version — `version-check.yml` (required on `master`) fails a release PR if
  `version.js` doesn't match `VERSION`.
- `pytest -q` — pipeline tests.
- `uv run --no-project --with segno tools/gen_share_qr.py` — regenerates
  `assets/qr-share.svg`, the QR on the info page. Only needed when the public URL
  changes. `segno` is deliberately not a project dependency: the pipeline is
  stdlib-only and the SVG is committed.
- `python3 -m http.server 8000` — local dev (PWA features need http, not file://).

## Architecture
- Vanilla JS, hash routing (`#home`, `#type/fire`, `#dex/25`, `#game`), data via
  `<script>` tags (`window.DEX`, `window.TYPES`) — never fetch() for data.
- `sw.js`: precache shell + Gen 1; runtime cache-on-demand; parent "download gen" control.
- `printables/*.pdf`: the "Para imprimir" downloads, built in `~/project/alfabetizacao`
  (`tools/makePublic.py`, `tools/makeMazes.py`) and copied here; list them in `PRINTABLES` (`app.js`), with
  `isNew: true` to show the "Novo" tags. Kept outside `assets/` so the service worker never
  caches them. Downloads are counted by the Worker in `~/project/amaix-dev-proxy`.
- All URLs relative (GitHub Pages serves under `/rafadex/`).
- Python style: house STANDARDS (PascalCase/lowerCamelCase, no snake_case), ruff 100.

## Verification
Green tests are not enough: serve over LAN, open on the real iPhone, install,
airplane mode, verify browsing + all sounds. See spec + plan in docs/superpowers/.
