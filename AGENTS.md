# Working on hemog

For using hemog in a site, see [README.md](README.md). This is for changing hemog itself.

- **The engine is `engine/`, in Blood.** Everything else is a thin wrapper: what can be done in the engine is done there, once, and comes out the same on every platform. `blood guide` explains the language.
- **Build before testing.** The native engine goes in `python/hemog/bin/`, the WebAssembly one and the editor in `js/dist/`. The commands are in the README, under Development.
- **The same input draws the same bytes** in the native and WebAssembly engines, and from one version to the next unless a change of look is meant. When the cards already drawn should be drawn again for it, raise `DRAWING` in `wordpress/hemog.php` and `VERSION` in `python/hemog/django/cards.py`.
- **A new CSS property** goes in `engine/css.blood`, in the guide in `js/preview/index.html`, in `js/editor/model.ts` and in the README. A test compares them.
- **Nothing goes wrong in silence.** Unusable input is an error that names it, and what a card can't show is in its `warnings`. Design mistakes are only for `render(…, review)` in `js/core.js`, not for sites.
- **How it looks and speaks:** `DESIGN.md`. Interface, docs and names are in English.
- **The version** is in `js/package.json` and its lock, `js/emdash.js`, `pyproject.toml`, `uv.lock`, `wordpress/hemog.php` (twice), `wordpress/readme.txt` and `php/hemog-install`, with the hash of the engine. Releases go out from `.github/workflows/publish.yml`, with every file attached by hand first: the ones for ARM and macOS come from `engines.yml`.
