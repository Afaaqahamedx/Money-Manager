# MY FINANCE — Stage 10: PWA, Offline and Installation

## Included
- Web app manifest with standalone display, app metadata, theme colours and 192/512/maskable icons.
- Apple touch icon and SVG favicon.
- Service worker registered relative to the app's own path, so GitHub Pages repository sub-path deployments are supported.
- Versioned app-shell precache for the HTML entry point, stylesheets, JavaScript modules, manifest and icons.
- Network-first navigation with cached app-shell fallback; cache-first same-origin app assets with runtime caching.
- API requests to `https://api.github.com` are cross-origin and are never intercepted or cached by this service worker. Non-GET requests are never cached.
- Optional local `js/vendor/xlsx.full.min.js` is cached if present; its absence does not prevent service-worker installation.
- Offline status indicator and update-ready prompt. Updates activate only after the user chooses Update & reload.
- Install guidance and Chromium `beforeinstallprompt` support in Settings.

## Important operating behaviour
- IndexedDB remains the source of truth for local data. The service worker caches the app shell, not financial records.
- Add, edit, history, accounts, splits, reports, budgets and check-ins work offline once the app has loaded and its shell has been cached.
- GitHub sync requires internet access. Excel export/import requires the local SheetJS vendor file to be present; the vendor script is cached opportunistically when available.
- Wallpaper remains in its separate local IndexedDB database and is not included in the service-worker cache, Excel workbook or GitHub workbook.
- GitHub token remains device-local and is not included in cache, workbook or sync data.
- Keep the same GitHub Pages origin and repository path when deploying an update to preserve IndexedDB access.

## Install
- Android: open the HTTPS site in Chrome and choose Install app / Add to Home screen.
- iPhone/iPad: open the HTTPS site in Safari, tap Share, then Add to Home Screen.
- Desktop: use the browser's install icon or menu where supported.
- iOS does not expose the Chromium `beforeinstallprompt` event; Settings therefore displays the manual Safari steps.

## Deployment and update procedure
1. Keep a copy of the verified Stage 9 project.
2. Copy Stage 10 files over the existing project, preserving `js/vendor/xlsx.full.min.js` from Stage 6.
3. Publish the complete folder to the same GitHub Pages repository path.
4. Open the HTTPS Pages URL while online once; allow the service worker to install and cache the app shell.
5. Check Settings → Install MY FINANCE and use the platform-specific install steps.
6. Turn on airplane mode and reopen the installed app. Confirm the dashboard, navigation, transaction entry, history and reports load. Add a small test entry only if desired; verify it remains after closing/reopening offline.
7. Reconnect, then confirm GitHub sync completes. Test Excel export/import only after confirming the local SheetJS vendor file is present.
8. For later deployments, publish the updated files. The app shows an update-ready prompt after the new worker has installed; tap Update & reload.

## Verification scope
- JavaScript syntax and manifest JSON validation.
- Service-worker precache list checked against the Stage 10 package.
- Service-worker logic inspected for same-origin scope, GET-only caching, network-first navigation, and no GitHub API interception.
- Automated browser installation, iOS Safari installation, true airplane-mode behaviour and live GitHub sync require testing on the user's deployed HTTPS site and devices.

## Security / recovery
- Do not cache financial API traffic or GitHub responses.
- Do not cache IndexedDB contents or wallpaper blobs.
- Do not clear browser/site storage as part of updates.
- Maintain a monthly `.xlsx` copy outside GitHub, as well as the private GitHub sync workbook.
