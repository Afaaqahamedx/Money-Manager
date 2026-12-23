# MY FINANCE — Stage 5 delivery

## Included
- IndexedDB schema version 3 adds the `loans` store without recreating or clearing existing stores; existing account, transaction, label and allocation records remain untouched.
- Credit-card account fields: credit limit, statement day and payment due day (all optional), in addition to opening dues.
- Card account tiles show current dues and card metadata. `Pay bill` records a `card_payment` from a bank/cash/wallet account to the selected card, reducing both bank balance and card dues without counting as a second expense.
- Loan records: required name and EMI; optional lender, EMI day, linked payment account, opening outstanding principal and interest rate.
- Loan cards show current outstanding principal, EMI, lender, EMI day, linked account and total recorded EMI payments.
- `Record EMI` captures payment amount, interest portion and paying account. The ledger tracks loan outgo separately and reduces principal by EMI minus interest.
- Loan records can be edited and archived (soft-deleted).
- Added three acceptance tests for card metadata, card bill payment accounting and loan principal/EMI accounting.

## Run locally
From the extracted project folder:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000` and `http://localhost:8000/tests.html`. Keep using the same origin to retain the existing IndexedDB data.

## Stage 5 checks
- Existing account and transaction data remains after the v2-to-v3 IndexedDB upgrade.
- Add a credit card with a limit, statement day and due day; add a card purchase and record a partial bill payment.
- Add a loan with EMI and optional details; record an EMI with an interest amount and verify principal drops by EMI minus interest.
- Confirm loan EMI is shown as loan outgo, not ordinary expense.

## Verification limits
Automated logic and syntax checks were run on the delivered code. A real browser profile with the user's existing IndexedDB data was not available, so the actual v2-to-v3 upgrade and interactive screen behaviour must be checked locally before entering real financial data.
