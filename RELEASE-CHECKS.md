# v1 release checks (2026-12-28)

- PASS: production build and 7 Node tests, including all three deterministic geometries, deterministic shuffle, timestamp/log reconstruction, duplicate/out-of-range rejection, URL validation and share serialization.
- PASS in Chromium cloud browser on the routed local production preview: demo, 48-piece upload (synthetic image), 24-piece direct public HTTPS image, board snapping by click and drag, completion (12/12), independent saved puzzles, reload/resume, rename, reference preview, tray paging, restart, delete.
- PASS: downloaded progress export, separately validated the ordered timestamped move, reproducible initial tray and normalized JPEG, imported into a distinct puzzle and verified progress.
- PASS: copied shared link and opened it in another browser tab. Verified independent 0/24 puzzle, identical initial tray order and original puzzle remained 1/24. Separate storage context (incognito) is still unverified.
- PASS: 390×844 CSS viewport preview in Chromium, including tap-style selection + placement with mouse and drag. Responsive navigation was refined and rechecked. This is a phone-size layout test, not real touch input or Safari.
- LIMITATION: the Playwright Android Chrome and iPhone WebKit automated scenario is included but local browser executables were unavailable, and the browser installation CDN returned HTTP 403. No real mobile devices were available. Real touchscreen handling and platform file-picker behavior should be checked on-device.

The test data was generated for QA. No private photos or exported puzzles are included in the repository.

## v1.1 replay release (2026-12-28)

- PASS: production build and 9 Node core tests. Added exact read-only replay frame reconstruction, time compression/speed, seek bounds and compatibility with archived and serialized v1 solves.
- PASS in 390×844 Chromium phone-width preview, using existing v1 IndexedDB test data: choose a completed solve, step and seek to end, replay at 4×, close without altering the original 12/12 board. Visually inspected the rendered dialog.
- PASS: restart test puzzle, reload, replay archived 12/12 recording while the new board remains 0/12. Make a new placement, open replay, switch between current and archived solves, and play/pause. New active board remains 1/12.
- Browser scenario updated to cover replay before and after restart, and verify that saved solve state is unchanged. Local Chromium/WebKit executables remain unavailable, so native touch and Safari-specific behavior remain unverified.
