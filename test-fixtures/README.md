# DebtFree Dashboard — Test Fixtures

Three JSON backups for regression testing. Load via **Backup & Restore → Import
Backup** on the Dashboard tab. Validated against **v1.26.1** (Aug 6, 2026).

> **This repo is public. Test data is always invented, never anyone's real accounts**, not even
> with names changed or amounts scaled. Every file here needs its own section saying
> "Made-up data"; `tools/test-public-data.js` fails the push gate without it.

> **Always export your own data first** — restoring overwrites localStorage.

---

## `test-primary.json` — full regression fixture

**Made-up data.**

9 debts, engineered so **every strategy produces a visibly different plan**.
Real user data usually doesn't have that property, and its absence is what let
several bugs hide for weeks.

**Settings:** avalanche · $450/mo extra · premium expected · light theme

### Expected results (v1.26.1, $450 extra)

| Strategy  | Attacks       | Months | Total interest |
|-----------|---------------|--------|----------------|
| Snowball  | Store Card    | 25     | ~$8,181        |
| Avalanche | Big Bank Visa | 24     | ~$7,299        |
| Hybrid    | Auto Loan     | 25     | ~$9,621        |

**If all three collapse to the same numbers, something is broken.**
Exact figures drift as today's date advances — the *differences* are the test.

### What each debt covers

| Debt | Purpose |
|---|---|
| **Auto Loan** | Installment loan, fixed term. First in the array → **hybrid's target**. |
| **Big Bank Visa** | Highest passive interest cost → **avalanche's target**. Also carries a pending payment and a lump sum. |
| **Costco Citi** | Oversized minimum ($520) pays it off first while extra dollars go elsewhere → fires the **"attacking" line** on the Next Target card. |
| **Store Card** | Smallest balance → **snowball's target**. |
| **Balance Transfer 0%** | Promo expires ~10 months out → tests the 0% → 24.99% flip at the boundary month. |
| **Furniture 0% Plan** | 0% now, jumps to 26.99% in ~4 months, and the $55 minimum won't cover the interest → **True Cost promo time-bomb warning**. |
| **Medical** | `includeInStrategy: false` → must appear in lists but **never** in the payoff plan. |
| **Bob & Sue's \<Home\> Card** | Contains `&`, `<`, `>`, `'` → **HTML-escaping regression**. Must render literally, never as markup. |
| **Old Best Buy Card** | $0 balance → **Paid Off Debts** card, progress math, milestone baseline. |

### Also exercised
- **Pending future-dated payment** ($400, +1 month) — appears in
  `plannedDisbursements()` but must **not** reduce the balance yet.
- **Planned lump sums** ($3,000 + $2,000, +7 months) — chart markers, cash-flow
  release, and the v1.24.2 monotonicity fix (more money must never mean a later
  payoff date).
- **Accrual + adjustment ledger** — `balance = original + accruals + adjustments − payments`
  reconciles exactly for all 9 debts.
- **Dial-a-Date** — a 24-month target is reachable.

---

## `test-minimal.json` — first-run / simple-state fixture

**Made-up data.**

2 debts (one card, one installment loan), no payments, no lumps, no promos,
**$0 extra**, snowball. Use with **premium off**.

Covers: empty and simple states, the "no extra payment set" path, premium
teasers, True Cost on a clean card, and the general first-run experience.

---

## `test-veteran.json` — a long-time user's data

**Made-up data.** Every name, balance, rate, date and payment is invented (January 2,
2027). It replaced a real backup and keeps only that file's shape: how many debts,
which fields are used, and the patterns below.

**Settings:** optimized · $850/mo extra · light theme · interest tracking on

**What makes it hard:** 12 debts, 5 with a balance. Four 0% promo cards whose minimums are
below their interest once the 0% ends; one promo ends on the 1st of a month (v1.90.1). Seven
closed accounts, four of them **balance transfers** (`closedAs: 'transferred'`, must never
count as wins or roll a minimum). A $12,000 lump in Dec 2026 and a $16,000 group split across
four cards in Mar 2027. 35 interest rows and seven manual adjustments: balance = original +
interest + adjustments - payments, to the cent, on all 12.

**`rolledMinimums`:** Juniper Card $180, Pine Market $40, Falcon Card $205, all `keep: false`,
so they are added to the $850.

Used by `test-simple-view.js` and `test-pay-months.js`. What to compare by hand: the Freedom
Date reads the same on Dashboard, Strategy and What-If.

---

## `test-household.json` — the household for the walkthrough

**Made-up data.** Six debts with due days (one on autopay, one paid twice a month, one 0% promo,
one paid off), two bills, a paycheck every two weeks and a $2,500 bonus planned for March 12, 2027.
Saved as of January 3, 2027: open it with `node tools/walk.js start --data test-fixtures/test-household.json --date 2027-01-05`.

---

## Pre-ship smoke test (5 minutes)

1. Export your real data.
2. Import `test-primary.json`. On the **Strategy** tab, click through all three
   strategies and confirm the numbers diverge per the table above.
3. Reorder Hybrid with the ↑↓ buttons — every card and the payoff table should
   update **immediately**, without switching tabs.
4. Check the debt named `Bob & Sue's <Home> Card` renders literally.
5. Confirm **Furniture 0% Plan** shows the promo time-bomb warning.
6. Open **Paid Off Debts** — Old Best Buy Card should be there, and gone from
   the active list.
7. Import `test-minimal.json` with premium off to check first-run states.
8. Import `test-veteran.json` — confirm the Freedom Date reads the same on Dashboard,
   Strategy and What-If, and the Monthly Payment Summary shows the three rolled minimums ticked.
9. Restore your own backup.

---

## Maintenance

Dates inside these files are anchored to their creation date. As real time
passes, promo windows shrink and eventually expire — when the Balance Transfer
or Furniture promos fall into the past, re-anchor the `promoEnd`, payment, and
lump dates forward so those code paths stay covered.
