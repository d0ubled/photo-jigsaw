# v1 release checks (2026-12-28)

- PASS: production build and 7 Node tests, including all three deterministic geometries, deterministic shuffle, timestamp/log reconstruction, duplicate/out-of-range rejection, URL validation and share serialization.
- PASS in Chromium cloud browser on the routed local production preview: demo, 48-piece upload (synthetic image), 24-piece direct public HTTPS image, board snapping by click and drag, completion (12/12), independent saved puzzles, reload/resume, rename, reference preview, tray paging, restart, delete.
- PASS: downloaded progress export, separately validated the ordered timestamped move, reproducible initial tray and normalized JPEG, imported into a distinct puzzle and verified progress.
- PASS: copied shared link and opened it in another browser tab. Verified independent 0/24 puzzle, identical initial tray order and original puzzle remained 1/24. Separate storage context (incognito) is still unverified.
- PASS: 390×844 CSS viewport preview in Chromium, including tap-style selection + placement with mouse and drag. Responsive navigation was refined and rechecked. This is a phone-size layout test, not real touch input or Safari.
- LIMITATION: the Playwright Android Chrome and iPhone WebKit automated scenario is included but local browser executables were unavailable, and the browser installation CDN returned HTTP 403. No real mobile devices were available. Real touchscreen handling and platform file-picker behavior should be checked on-device.

The test data was generated for QA. No private photos or exported puzzles are included in the repository.
