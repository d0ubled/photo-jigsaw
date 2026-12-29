# Photo Jigsaw — release 1.2.3

A static browser jigsaw app with complementary Bézier tabs and slots, five piece counts (12, 24, 48, 250, 500), local IndexedDB saves, deterministic shuffle, and timestamped move history.

## Run locally
No external runtime network dependencies; the optional HEIC decoder is bundled locally. Use a secure origin (HTTPS or localhost): `npm run build`, then `python -m http.server 8000 --directory dist`. Visit http://localhost:8000. **Do not open index.html using file://** because browser modules/storage need an origin.

## Publish to GitHub Pages
Bump the asset version queries in index.html and app.mjs for each release so an updated page cannot reuse stale JS/CSS. Refresh the page to load the new HTML.
Create a new public repository under the owner's account, e.g. `photo-jigsaw`. Put all deployable files from `dist/` at the repository root (including the empty `.nojekyll` file), or publish the repository root source files with the same names. In Settings → Pages select Deploy from a branch → main → / (root). Once GitHub reports successful deployment, verify the displayed github.io URL in an unsigned-in browser. No photos from the user's device should be committed.

## Design
- Photos are center-cropped to 4:3 and normalized to 1440×1080 JPEG locally. Either Upload photo or Add photo / import can open a photo. Files with generic or missing MIME types are recognized by their bytes or extension. The latter picker can also restore .jigsaw backups. HEIC/HEIF photos use native decoding when available and otherwise a locally bundled libheif WebAssembly worker; supported still images are converted locally to JPEG. Fallback decoding is limited to 32 megapixels for phone memory. Damaged or unsupported images can still be converted to JPEG or screenshotted.
- Public HTTPS image URLs must directly serve an image and permit cross-origin access; expiry/removal can break future shares. Google Photos and iCloud share pages aren't direct images: download the photo, then upload it. The app never sends uploaded photos to servers.
- IndexedDB stores each individual puzzle's image, seed, initial tray, current solve, and archived prior solves. The most recent active puzzle ID is stored in localStorage. Browser data clearing, storage eviction, and private browsing can remove saved puzzles; export backups.
- Every committed placement is appended in chronological order: `seq`, wall-clock `at` (epoch milliseconds), `elapsedMs` from solve start, stable row-major `pieceId`, `from`, `to.slot`, and input method. Invalid drops are not committed. The replay player regenerates geometry from the count and seed and applies the log in sequence. It supports current and archived solves, play/pause, step, seek, speed and compressed idle gaps; original elapsed time remains visible. Replay never changes progress. Restart keeps the same seed and archives the previous solve. The share link encodes public-image URL, count, and seed, never private photo or progress. Import makes an independent copy.
- Large puzzles use 25×10 (250 pieces) or 25×20 (500 pieces) grids. Zoom up to 4× and scroll the board; filter edge or interior pieces and jump directly to a tray page. Piece rotation remains deferred.

## Tests
`npm test` (Node test runner), `npm run build`. Browser scenario: install Playwright in a suitable test environment (`npm install --no-save playwright`, `npx playwright install chromium webkit`), then `npm run test:browser`. Set `CHROMIUM_PATH` only for an existing system Chromium; otherwise the script uses Playwright's browser. The remote-image browser test uses a controlled intercepted image response; a separate live direct image URL check is needed after deployment.

## Phone release checklist
1. Open the live Pages link in Safari or Chrome without signing in. Try the demo at 12 pieces and place pieces both ways; verify wrong drops don't count.
2. Upload a photo at 48 pieces; use tray paging; toggle Reference. Place a piece, switch to the demo, then switch back and reload. Both maintain independent progress.
3. Rename, export with progress, import it, and compare the progress. Export without progress then import for a fresh solve. Restart & delete a disposable puzzle.
4. Create from a direct public HTTPS image that permits CORS, copy Share link, and open it in a private window or another phone. Same count and shuffle, zero progress.
5. Complete a 12-piece puzzle. Confirm completion feedback. Open Replay, seek to the end, play again, and close it. Restart and open Replay again to watch the archived solve without modifying the new one.

## HEIC decoder attribution
The unmodified replaceable ES module from [libheif-js 1.23.7](https://github.com/catdad-experiments/libheif-js) is vendored from the [npm distribution](https://registry.npmjs.org/libheif-js/-/libheif-js-1.23.7.tgz). It includes libheif and its codecs. See the included LGPL and third-party licenses in vendor/. Corresponding source and build scripts are available from the upstream libheif-js repository and [libheif](https://github.com/strukturag/libheif); the module may be replaced with a compatible build. SHA-256 of the unmodified module: 14edb3c35672a4d535e53ec0335863d83f206fe7ed32ce10fdd73c397ab5fec0.
