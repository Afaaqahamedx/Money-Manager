# MY FINANCE — Stage 8: Home and Reports

## Home dashboard
- Available money with tap-to-reveal privacy masking.
- Current-cycle income, expense, loan outgo and saved summary.
- Account balances and aggregate card dues.
- Upcoming credit-card due days and loan EMI days when configured.
- Last-seven-days spending bars and current-cycle category donut.
- Split balances, check-in shortcut, and five most recent entries.

## Reports
- Week (Monday–Sunday), calendar month, and custom date ranges; previous/next navigation for week and month.
- Income, expenses, loan outgo, saved amount and savings rate.
- Comparison with the previous equivalent period.
- Category breakdown, daily activity, six-month income/expense trend, month-end available/card-dues/net-position trend, and top five expenses.
- Monthly budgets per expense category, with usage rings and remaining/over-budget amounts. Budgets are integer paise in local storage and included in Excel Settings/Categories plus GitHub sync settings. Clearing a budget leaves a timestamped zero marker so it does not reappear from another device.

## Tests
- Stage 1–7 tests retained.
- Added range, summary, category/daily/monthly aggregation, previous-period, month-end position, and budget persistence/merge-marker tests.
- Run `tests.html` over HTTP. The SheetJS round-trip test runs only when the local `js/vendor/xlsx.full.min.js` dependency is present.

## Notes
- No new runtime dependency. Plain JavaScript and SVG charts.
- Amounts remain integer paise; INR display uses `en-IN`.
- Monthly budget values are device-local until sync; when GitHub sync is connected, timestamped budget settings are merged into the shared workbook.
- Stage 9 remains Check-in and theme customiser; Stage 10 remains PWA/install/final validation.
