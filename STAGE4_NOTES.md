# MY FINANCE — Stage 4 delivery

## Included
- IndexedDB schema version 2, adding `labels` and `allocations` without deleting or recreating existing stores.
- Split entry flow: I paid / they paid, split label, total, my share, and 50/50 helper.
- Borrowed and lent entry types.
- Splits dashboard with per-label balances, pending/partial/cleared status, repayments, label settlement preview allocation, net-off, write-off and copy reminder.
- Manual allocation persistence and use by Home, History and ledger position/totals calculations.
- History label filter, split my-share display and names for Stage 4 transaction types.
- Home split totals.

## Run locally
From the extracted project folder:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Keep using the same origin as before so the existing IndexedDB database remains available. Open `http://localhost:8000/tests.html` for the logic suite.

## Test
The 13 existing logic cases were rerun with Node against the delivered `ledger.js` and `splits.js`: **13 passed, 0 failed**. All JavaScript modules also passed Node syntax checks.

A real graphical browser interaction test and an IndexedDB upgrade against an existing populated browser profile were not available in this run. Please verify the Stage 4 screens in your existing browser profile before entering real data.
