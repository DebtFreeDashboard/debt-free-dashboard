# The walkthrough

Tests check what we thought of. This finds what we didn't: hidden buttons, words that confuse, taps that do nothing, two screens that disagree. Its first run (v1.90.2) found nine such problems in a release whose 59 test files all passed.

## How

`node tools/walk.js start --data test-fixtures/test-household.json --date 2027-01-05 --view simple` opens the app as a phone. Then one step at a time: `tap "Log"`, `type "5,000"`, `scroll 600`, `reopen 2027-02-03`. All steps are listed at the top of `tools/walk.js`. It taps only what is visible and uncovered.

- **Open the screenshot (Read the PNG) of every screen you reach for the first time**, and whenever something seems off. The printed words don't show layout.
- **Work from the goal, not the code.** Don't look up how a screen works before trying it. If you had to read code to know where to tap, that is a finding.
- Use only invented data. Never Kevin's backup.
- NOTE lines are hints. "Small to tap" on a section heading is a false alarm: its whole strip responds.
- Something odd: reproduce it, then confirm in the code before calling it a bug.
- **Don't re-check the math.** Compare the numbers a person would compare: same label, same value, on every screen.

## When

| Release | Run |
|---|---|
| Nothing visible changed | nothing |
| Normal release | what changed, plus the two closest scenarios, **in Simple and in Detailed** |
| App Store submission, redesign, or Kevin asks | all nine, both views, all three platforms |

Run it **before** the push. There is no weekly run: between releases the app doesn't change, and days that matter (the 1st, month ends, January) are reached with `--date` and `reopen`, not by waiting.

## The nine scenarios

Each in Simple **and** Detailed unless it says otherwise, and each ends with: could I undo that, later, without help?

1. **First visit** (no `--data`). From the example to your own debt-free date, notifications refused.
2. **Messy entry.** A very long name, "$5,000", "23.99%", a 0% card. Press Save with something missing each time: is the message on screen, next to the box, with `keyboard on` too? Then fix it.
3. **Payday.** Find what's due next. Log one early, log a part of one, double-tap Log, undo one right away, and take back another a minute later.
4. **Autopay.** Log the car loan by hand before the 15th, reopen on the 16th. Answer both ways. Is the twice-a-month loan asked for by halves?
5. **Change the plan.** Strategy and extra, with the March bonus planned. Is it clear what moved, and can it be put back?
6. **Same number everywhere.** Debt-free date, total owed, interest, paid off: Simple Home and Plan, all five Detailed tabs, recap, share card.
7. **Life changes.** Pay one off, pay too much by a typo, record a balance transfer, delete a debt. Does it celebrate only what was really earned?
8. **Come back later.** Reopen next month, in January, after an update, from a restored backup. What opens by itself, in what order, and does the balance include the new month's interest? Restore on a **new phone** too (no `--data`, example showing, `file "Import Backup" …`), then `reopen`: is everything still there?
9. **Free user meets Premium.** Tap everything locked. Is it clear what it is, what it costs and how to buy it?

Always, too: switch Simple to Detailed and back three times from the bottom of Home. Detailed must start with its sections closed.

## On every screen

Covered, cut off or off screen · a tap with no response · a word a new person wouldn't know · something that opens by itself · a message sitting on the button it talks about · "now", "left" and "paid" meaning exactly that.

Once per run, look at Home, Plan/Strategy and a form with: `--size 344x882 --text xl` (folding phone), `--size 375x667` (small phone), `--dark`, and `--size 1280x800` (desktop).

## Platform extras

- **Website** (`--as web`): the homepage and one calculator (`--page /`, `--page /calculators/debt-snowball-calculator/`), and the licence key form.
- **Google Play** (`--as play`): no Gumroad link or price anywhere. The real purchase sheet can't open here; it needs a phone.
- **iPhone**: K-Mac runs the same nine against its own build (`node ~/…/debt-free-dashboard/tools/walk.js start --dir <debtfree-ios>/www --page / --as iphone --browser webkit`), then in the simulator: bottom bar after typing, saving a file, widgets, Face ID. No other store, licence key or "website" wording.

## When saved data or sync changed

`node tools/check-updates.js` updates 14 real old releases to this one (about 4 minutes, needs git history). Two devices syncing is in the suite (`test-two-devices.js`).

Still needs a real phone: buying and restoring Premium, notifications, app lock, statement scan, VoiceOver or TalkBack.

## Report

For Kevin: plain words, no code, worst first.

- **Fix before release**: wrong number, lost or doubled data, a dead end, a message nobody can see. Fix it with a test, then walk that part again.
- **Worth improving**: confusing but harmless. List it, don't build it unasked.
- **Kevin decides**: anything about price, what's free, or how a view should behave.

Add a line to the history below with the date, version, what was walked and what was found. When people report getting stuck somewhere, add it to a scenario.

## History

- **2027-01-02, v1.90.2**: the nine scenarios on the web, mostly in Simple; in Detailed the This Month views, every tab and the locked cards (as Google Play). Also: recording a transfer, restoring a backup on a new phone, the interest note, desktop, dark mode, and parts of an iPhone copy in Chromium (not a simulator or a real phone). Fixed: the switch link missing in Detailed and covered by a message, "Collapse all" over closed sections, headings with a tiny tap area, transfers counted as debts paid off in the recap and share card, a double tap on Log paying the next debt, a form message off screen, $120 offered for a $60 half payment, a celebration for deleting a debt, "5%" shown for 60%, "Owed now" on a December figure. **Worst find:** a backup restored on a new phone was never saved. Open: see the change log.
