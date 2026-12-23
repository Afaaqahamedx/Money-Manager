# MY FINANCE — Stage 6 notes

## Included
- `js/excel.js`: workbook schema, export, import parsing and validation.
- `js/db.js`: atomic replacement of all app data stores after validation.
- Settings screen: Excel export and restore controls.
- `index.html`: loads the vendored SheetJS script locally (no runtime CDN).
- Workbook sheets: Transactions, Splits, Allocations, Accounts, Loans, Categories, Labels, CheckIns, Settings, Summary.
- INR amounts are written as rupees with two decimal places; app records remain integer paise.
- Wallpaper and GitHub token are excluded.

## SheetJS dependency — one manual step remains

The build environment could not retrieve external binary files. The app source is wired for the official SheetJS Community Edition standalone build, but `js/vendor/xlsx.full.min.js` is not included in this archive. This is intentionally not a placeholder or a fabricated library.

Download the official 0.20.3 file into `js/vendor/`:

```sh
curl -fL https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js -o js/vendor/xlsx.full.min.js
md5sum js/vendor/xlsx.full.min.js
```

Expected MD5: `6b3130af1ceadf07caa0ec08af7addff` (published by SheetJS).

Official installation and vendoring instructions:
https://docs.sheetjs.com/docs/getting-started/installation/standalone/

## Import behaviour
- Import is a restore, not a merge: it replaces the current device's app records after validation and explicit confirmation.
- Parsing and reference validation happen before any write.
- IndexedDB records are replaced in one read-write transaction; if it aborts, the previous records remain.
- Splits are derived from Transactions. The Splits sheet is included for inspection and checked on import; split records are rebuilt from transaction data.
- Only persisted manual allocation overrides are stored in Allocations. Automatic allocations are recalculated from transactions.
- CheckIns is currently an empty schema sheet because Check-in is a later build stage.
- Categories are the current fixed categories. Settings contains theme and glass sliders. Wallpaper remains device-only.

## Run
From the project folder:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` and `http://localhost:8000/tests.html`.

## Verification performed here
- JavaScript syntax checks: passed.
- Current logic + workbook boundary tests: 18 passed, 0 failed.
- Full XLSX file generation/import round-trip and browser restore were not executable in this environment because the official SheetJS binary could not be downloaded. Complete those after adding the vendored file.
