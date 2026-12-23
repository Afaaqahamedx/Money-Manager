# MY FINANCE — Stage 9: Check-in and Theme Customiser

## Daily check-in
- Daily review defaults to 14:00 Asia/Kolkata; the reminder time is configurable in Settings.
- The review window begins at the previous check-in timestamp, so entries added later that evening appear in the next day's review.
- Shows entries since the previous check-in, expense spend, Add missed entry, Nothing to add, and Done actions.
- Check-in records are saved locally in the new IndexedDB `checkins` store. Existing stores and records are preserved; database version is upgraded from 3 to 4 by creating only the missing store.
- Current and best consecutive-day streaks are calculated from actual check-in dates. Missing dates remain missed; checking in later never backfills them.
- Monthly calendar shows done, missed and upcoming days. Tapping a date shows its check-in state and transactions.
- Downloads a recurring `.ics` reminder using the configured India time. Browser notifications while the app is closed are not promised.

## Theme customiser
- Black, White, Auto and Custom theme choices.
- Accent and background colour controls include native colour picker, hex input, and hue/saturation/brightness sliders.
- Foreground and accent-label text colours adjust for contrast against selected colours.
- Corner radius, font size and animations/reduced-motion controls.
- Existing wallpaper and glass blur/tint/dim controls remain device-only.
- Theme and appearance preferences are included in Excel Settings and GitHub settings merge. Wallpaper and GitHub token remain excluded.

## Data compatibility
- IndexedDB version 4 adds `checkins` without clearing prior stores.
- `CheckIns` Excel sheet now stores `id`, `date`, `time`, `result`, `created_at`, and `updated_at`.
- Stage 6–8 workbooks with the older `date`, `time`, `result` CheckIns header remain importable; imported rows receive deterministic IDs and a generated update timestamp.
- GitHub sync now merges check-in records by ID and newest `updated_at` like other records.

## Tests and verification
- `tests.html`: 30 logic tests pass, including India-time due calculation, evening transaction window, streak/missed-day rules, calendar status, ICS content, and HSV/contrast helpers.
- JavaScript syntax checks pass for all app modules and screens.
- Check-in and Settings screen render smoke tests pass in a DOM test harness.
- ZIP integrity verified.
- Full browser/device interaction, calendar import, and SheetJS workbook round-trip still require testing on the user's deployed app with the locally vendored `js/vendor/xlsx.full.min.js` file.

## Apply
- Replace the project with this Stage 9 package, preserving the existing local `js/vendor/xlsx.full.min.js` file from Stage 6.
- Keep the same GitHub Pages path and origin so existing IndexedDB data remains available.
- On first launch, IndexedDB version 4 creates only the new `checkins` store. No transaction/account data is cleared.
