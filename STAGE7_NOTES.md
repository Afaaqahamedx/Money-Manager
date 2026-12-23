# MY FINANCE — Stage 7: GitHub Sync

## What this stage adds

- A GitHub Sync card in Settings.
- Automatic sync after successful local saves (1.8-second debounce), when the app opens, reconnects to the internet, and returns to the foreground. Manual Sync now remains available as a retry.
- Connection to a **private** GitHub repository only; public repositories are refused.
- Fine-grained personal access token saved in device-local `localStorage` under `mf-github-sync-v1`.
- Configurable owner, repository, branch and workbook path (defaults: `main` and `my-finance.xlsx`).
- First sync creates the workbook if it does not exist. A successful Stage 6 restore also queues an automatic sync after the restore has committed locally.
- Later syncs download the current workbook, validate it through the Stage 6 importer, merge records by ID and newest `updated_at`, then upload through GitHub's Contents API using the current file SHA.
- API requests use `cache: no-store`. HTTP 409 / SHA-related 422 conflicts trigger a fresh download and merge, up to four attempts. An invalid or unreadable remote workbook is never overwritten.
- Soft-delete markers are retained as records during merge. Separate offline-created IDs from two devices are both kept.
- Theme and glass slider settings merge by `updated_at`. Wallpaper remains on the device.
- The GitHub token is not part of the workbook, Excel export, or sync payload. It is sent only in the Authorization header to `api.github.com`.
- Disconnect removes saved repository details and token from this device; it does not delete the remote workbook.

## One-time GitHub setup

1. Create a new repository on GitHub and set **Visibility: Private**. It can be empty; the first app sync creates the workbook.
2. Open GitHub **Settings → Developer settings → Personal access tokens → Fine-grained tokens** and generate a token.
3. Set an expiry. Under Repository access, select **Only select repositories** and choose this private data repository.
4. Under Repository permissions, grant **Contents: Read and write**. Metadata read is provided by GitHub automatically.
5. In MY FINANCE → Settings → GitHub sync, enter:
   - GitHub owner: your username or organisation
   - Private data repository: the exact repository name
   - Branch: the repository's default branch (usually `main`)
   - Workbook path: `my-finance.xlsx`
   - Fine-grained token: paste the token
6. Tap **Connect & test**, then **Sync now**. The first sync creates `my-finance.xlsx` in the private repository.
7. On every other device, open the same app, enter the same repository details and a token with access to that repository, then connect and sync. Tokens are stored separately on each device.

## Security and operating notes

- Use this only on personal, trusted devices. Browser local storage is device/profile-local, not encrypted against someone who can access that browser profile or developer tools.
- Use a repository-scoped fine-grained token with an expiry. Revoke it in GitHub if a device is lost or the token may have been exposed.
- Never paste the token into notes, transactions, or the workbook.
- The public GitHub Pages repository should contain app code only. The finance workbook belongs in the separate private repository.
- Keep a monthly `.xlsx` copy outside GitHub, as requested. Wallpaper and the GitHub token are not included.
- Do not edit the live workbook manually. Use the app to sync; make analysis edits only on a separate copy.
- If another device updates the workbook during upload, the app retries against the latest SHA. If repeated conflicts occur, it stops without claiming success; sync again after a short pause.
- A new local entry created while a sync is already uploading remains on that device and is clearly reported as pending; tap Sync now again to upload it.

## Important dependency

Stage 7 uses the same locally vendored SheetJS standalone library as Stage 6. Keep `js/vendor/xlsx.full.min.js` in the project. If it is missing, sync will stop with an explicit error. Do not load SheetJS from a CDN at runtime.

The Stage 6 package notes the official SheetJS 0.20.3 standalone file and checksum. This Stage 7 source package does not include that vendor file because it was not available in the build environment.

## Tests and limitations

- `tests.html` includes three Stage 7 merge tests: independent offline records, newest edit plus retained deletion marker, and latest setting.
- Stage 1–6 logic tests remain in place.
- JavaScript syntax checks and the local logic runner pass (21 passed, 0 failed). Automatic trigger wiring is browser-event based; live scheduling and real GitHub calls still need device verification.
- Live GitHub authentication, actual upload/download, and real multi-device conflict behaviour still require your private repository and token; they have not been exercised from this build environment.
- The actual XLSX export/import round-trip test runs only when the local SheetJS vendor file is present.
