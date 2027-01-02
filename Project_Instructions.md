# DebtFree Dashboard — Project Instructions

## Before touching any code: pull the live files

**Never build on an uploaded or remembered file without verifying it against the
repo first.** Versions ship frequently; a stale baseline silently reverts shipped
work. This has happened, and it cost a full rebuild.

The repo is public, so fetch it directly:

```bash
BASE="https://raw.githubusercontent.com/DebtFreeDashboard/debt-free-dashboard/main"
curl -sS "$BASE/app/dashboard.html" -o dashboard.html
curl -sS "$BASE/app/version.json"   -o version.json
curl -sS "$BASE/sw.js"              -o sw.js
curl -sS "$BASE/index.html"         -o index.html
```

Then **verify before writing a single line**:

```bash
grep -o "APP_VERSION = '[^']*'" dashboard.html | head -1
grep -o "CACHE_NAME = '[^']*'" sw.js
python3 -c "import json;print(json.load(open('version.json'))['version'])"
```

All three must match. If they don't, stop and tell Kevin — something didn't
deploy. If Kevin uploads a file, still fetch the repo copy and compare; if they
differ, ask which is authoritative rather than guessing.

`raw.githubusercontent.com` is usually the fastest way to see a committed file,
but it is **not** instantly consistent — verified 2026-09-16, when it served the
previous release for several minutes after a push had completed, including with
a cache-buster and `Cache-Control: no-cache`. Do not read a stale answer there as
a failed deploy. The authoritative check is the server itself:

```bash
git ls-remote origin main          # what GitHub actually has
git show <sha>:app/version.json    # what is in that commit
```

Two more cache layers sit between a push and what a device sees:

- **GitHub Pages serves `app/dev.html` with `cache-control: max-age=600`.** A
  normal navigation can therefore load a dev build up to ten minutes old, which
  is long enough to test the wrong thing and believe it. When testing dev right
  after a push, hard-reload it, or `fetch('/app/dev.html', {cache:'reload'})`
  first. `app/dashboard.html` is affected the same way.
- **The service worker serves the previous HTML for one more load.** After a
  release, the first page load still reports the old `APP_VERSION` while the new
  worker installs; the reload after it is correct. This is normal and is not a
  broken deploy.

In Cowork, read from the local clone instead:
`C:\Users\kevin\Documents\GitHub\debt-free-dashboard` (pull first).

**This file is the authoritative copy of every engineering rule.** The claude.ai
Project instructions only point here (fixed 2026-12-18: they had kept an old
copy that still said "CRLF", "$12", "Kevin commits" and "raw has no CDN lag").
If a rule changes, change it here and nowhere else.

## The product

DebtFree Dashboard — a single-file PWA debt payoff tool. `dashboard.html` is the
entire app (HTML/CSS/JS, localStorage, Chart.js, no backend). Freemium: generous
free tier, $24 one-time Premium.

It ships three ways from the same files:

- **Website / PWA** at `mydebtdashboard.com`. Premium is sold on Gumroad ($24)
  and unlocked with a license key.
- **Google Play app** "DebtFree: Debt Payoff Tracker" (`com.mydebtdashboard.app`),
  live since **November 7, 2026**. It is a Trusted Web Activity: a thin Android
  wrapper that loads this website, so **merging to `main` updates the website
  and the Play app together**. Premium is a Play in-app purchase
  (`premium_unlock`, $24, same price as Gumroad). See "Google Play app" below.

- **iPhone app** in the US App Store, live since **December 24, 2026** (Kevin's
  date; Apple's release date field says Dec 23). Named **"DebtFree Dashboard"**
  from version 1.2 (1.0 went live as "DebtFree: Debt Payoff Tracker"). Listing,
  use exactly this link, which has no name in it to go stale:
  `https://apps.apple.com/app/id6846223454`.
  A Capacitor app with its own copy of the web app inside (project on K-Mac,
  `~/Claude/debtfree-ios`), so a merge to `main` does **not** update it. iPhone
  only, US only. Premium is an Apple in-app purchase. Web copy: 1.0 has 1.80.3
  (no Ask your plan, Paychecks or statement updates), 1.2 has 1.87.0 (in review
  Dec 30), 1.3 has 1.88.0 (waits for 1.2).

**The product's name is "DebtFree Dashboard", or "DebtFree" for short.** Don't
use "Debt Payoff Tracker" as its name; describing the app as a debt payoff
tracker in a sentence is fine. The Google Play listing still has the old title,
so only a line that has to match that listing (`terms.html`, `android/`) uses it.

### What the web app must keep for the iPhone build

- **No other way to pay, and no other store, on any screen the iPhone app can
  show**: license keys, Gumroad, Stripe, PayPal, Google Play, Android, "website".
  Release notes count. Put such text behind the `play-only` / `android-web-only`
  style classes or `IS_IOS_BUILD`. The iOS tests scan every screen for it.
- **Three texts the iOS build looks for and rewords** (`tools/ios-patch.py` on
  K-Mac stops if one changes): `Face ID / fingerprint`; the backup step's `why:`
  text ("Everything lives on this device. ..."); the age note's "Google Play says
  this account belongs to someone under 18." `tools/test-ios-contract.js` guards
  them. To change one, tell the iOS chat, or move the iOS wording in here behind
  `IS_IOS_BUILD`.

### Working across the laptop, K-Mac and cloud sessions

GitHub is where the machines meet. Never sync a repo folder with iCloud,
OneDrive or Dropbox.

- **Two repos, one source each.** This one (public) owns the web app, the site
  and the Play wrapper. `DebtFreeDashboard/debtfree-ios` (**private**, created
  2026-12-31) owns the native layer, `ios-native.js`, `tools/ios-patch.py` and
  the iOS tests. Its `www/` is a build output pulled from here: never fix the
  app there.
- **Every session, on any machine:** pull before starting, push when finished.
- **K-Mac turns each web release into a TestFlight build by itself** (Kevin,
  2026-12-31; on once `debtfree-ios/STATUS.md` says it's installed). It waits for
  GitHub's tests and 30 quiet minutes, builds the newest `APP_VERSION` only, and
  never submits. So a web change meant for the iPhone app needs a version bump,
  and a red test run on GitHub blocks the iPhone build. Handoffs still matter for
  anything that needs checking on a real iPhone.
- **Handoffs, both directions, live in `debtfree-ios/handoffs/`**, not here (this
  repo is public) and not in Kevin's hands. A web release that touches anything
  under "What the web app must keep for the iPhone build", adds a saved field, or
  needs checking on an iPhone gets a short note there: version, commit, what
  changed, what to check. Check that folder for new notes before web work that
  affects the iPhone app. If the repo isn't attached, attach it.
- **Private things stay out of this repo:** gift codes, App Review messages,
  keys, certificates. Keys and certificates go in neither repo.
- **Only Kevin approves an App Review submission.** TestFlight uploads are fine
  without asking.

Kevin is a non-coder founder and product owner. He decides direction; Claude
handles technical execution end to end.

## Repo layout

| Path | What |
|---|---|
| `app/dashboard.html` | The entire application |
| `app/version.json` | Drives the in-app update check |
| `sw.js` | Service worker (repo root) |
| `index.html` | Marketing homepage (repo root) |
| `test-fixtures/` | `test-primary.json`, `test-minimal.json`, `test-veteran.json`, `test-household.json`, `README.md`. **Invented data only** |
| `tools/verify.js`, `.claude/skills/verify/` | `/verify`: every website and Google Play check, one summary |
| `tools/gumroad/` | Gumroad cover + thumbnail (PNGs, HTML sources, `render.mjs`). Manual step of any price change; `set-price.py` does not touch them |
| `app/dev.html` | **Generated** dev build — never edit by hand (see below) |
| `tools/make-dev.js` | Generates `app/dev.html` from `app/dashboard.html` |
| `tools/verify-dev.js` | Proves the dev build is isolated from real data |
| `calculators/` | Free calculator and spreadsheet pages (search traffic). **Generated** — see "Calculator pages" |
| `calculators/content/<slug>.json` | Copy for each calculator page (edit this, then rebuild) |
| `tools/build-calculators.js` | Builds `/calculators/` (hub + every page) from `content/` and its `PAGES` list |
| `tools/make-calc-engine.js` | Generates `calculators/assets/engine.js` from `dashboard.html` so the math never drifts |
| `es/` | Spanish pages (demand test, backlog D9): `/es/` and three calculators under `/es/calculadoras/`. **Generated** by `tools/build-es.js` (copy lives in that file); behaviour in `es/assets/es.js`; math from `calculators/assets/engine.js`. Tests: `node tools/test-es.js` (needs the 8911 server) |
| `app/scan-test.html`, `app/scan/` | Statement reader test page (backlog B3). Not linked, `noindex`, no analytics. `app/scan/statement-reader.js` turns OCR words into debt fields (reusable in the app); `app/scan/ocr/` is Tesseract.js 6.0.1 + core 6.0.0 (LSTM builds) + `eng` best_int data, self-hosted so nothing goes to another site (Apache-2.0, ~11 MB). Tests: `node tools/test-scan.js` (made-up statement; never commit real statements) |
| `compare/` | Comparison pages for search (backlog D7): hub plus `undebt-it-alternative`, `debt-payoff-planner-alternative`, `debt-payoff-app-without-bank-login`. **Generated** by `tools/build-compare.js` (copy, facts and their sources live in that file). Re-check every fact about another product before changing it |
| `sitemap.xml` | Every public page, calculators included. Add new pages here |
| `.well-known/assetlinks.json` | Links the Play app to the site (upload + Play App Signing keys). Don't touch unless the signing key changes |
| `tools/play-store/` | Play listing screenshots (8, light/dark) and the scripts that make them. See its README |
| `tools/play-billing/` | Cloudflare Worker that verifies and acknowledges Play purchases (never sees debt data) |
| `tools/reminders-worker/` | Cloudflare Worker for payment notifications: stores a push address, due days (numbers), cadence, lead, time zone, hour; hourly cron sends an empty push. Tests: `node tools/reminders-worker/test-worker.mjs` |

Live: `mydebtdashboard.com` (homepage), `/app/dashboard.html` (the app),
`/calculators/` (calculator hub). Dev build: `/app/dev.html` — same origin,
deliberately inert (see below).

## Google Play app

- **One codebase.** The Play app is the website inside a Trusted Web Activity,
  so there is no separate Android build to ship. A merge to `main` deploys the
  site (GitHub Pages) and the Play app picks it up on next load. A new Play
  *release* (new bundle in Play Console) is only needed to change the wrapper
  itself or to show a "What's new" note on the Play listing.
- **The wrapper lives in `android/`** (v1.80.0, Dec 2026; 2.1.0 adds Share to DebtFree; Bubblewrap template,
  replaces the PWABuilder build). GitHub Actions (`.github/workflows/android.yml`)
  builds it: unsigned on every PR touching `android/`, signed on a manual run
  from secrets Kevin adds himself. Claude never handles the upload key or its
  passwords. Steps: `android/README.md`.
- **California age signal** (v1.80.0, AB 1043, operative Jan 1, 2027). The
  wrapper asks Play Age Signals for an age range only where Play reports
  mandatory sharing, and passes `age=adult|minor` on the launch URL. The web
  app keeps it in `sessionStorage.debtfree_age` (`DF_AGE`), strips it from the
  address, never sends it anywhere, turns GA4 off for a minor and shows the
  closable `#age-note` (`MINOR_NOTICE` = `'note'` or `'off'`). Tests:
  `tools/test-age-signal.js`.
- **Detecting the Play app.** `IS_PLAY_BUILD` near the top of
  `app/dashboard.html` is true when the page was opened by
  `android-app://com.mydebtdashboard.app` (and remembered in
  `sessionStorage.debtfree_play`). The homepage and calculator pages add the
  class `in-play-app` to `<html>` from the same flag.
- **The Play app must never show the Gumroad link or price.** Google Play's
  payments policy forbids steering to outside payment. On the site, anything
  Gumroad carries `web-only` (hidden by `.in-play-app .web-only`), and the
  Play badge is hidden inside the Play app and on iPhone/iPad. Any new upgrade
  button or Gumroad mention needs the same treatment.
- **Premium in the Play app** uses Google Play Billing (Digital Goods API, Chrome
  only; the app explains how to switch if another browser opened it).
  `tools/play-billing/worker.mjs` verifies and acknowledges each purchase
  (Google refunds anything not acknowledged within 3 days).
- **Review prompt** (v1.55.0): Play build only, after a logged payment and 3+ days
  of use, opens the Play listing. Follows Google's rules (no pre-question, no
  reward).
- **Analytics differ by build.** GA4 runs on the website and the Play app.
  Microsoft Clarity (session recording) runs on the website only; it is not
  loaded when `IS_PLAY_BUILD` (v1.55.4). The Play Data safety form must match
  whatever the Play app actually collects, so tell Kevin before adding any new
  tracking to the Play build.
- **Store listing** (Play Console; Claude may upload when Kevin asks). Nov 10, 2026: new short
  description ("Debt payoff planner & calculator. Snowball or avalanche. No bank
  login.") and six new captioned phone screenshots were sent for Google review.
- **Compliance.** Trader status is declared in Play Console. Keep listing copy in
  the same neutral-tool framing as the app (see Compliance below).

## Calculator pages

`/calculators/` holds free calculators and spreadsheet pages that bring in
search traffic and point to the app. They are generated; never hand-edit the
HTML in `calculators/<slug>/`.

- Copy lives in `calculators/content/<slug>.json`; behaviour and starting
  numbers live in `PAGES` in `tools/build-calculators.js`.
- Rebuild with `BUILD_DATE=YYYY-MM-DD node tools/build-calculators.js`
  (`BUILD_DATE` keeps unchanged pages' dates stable). If the dashboard's math
  changed, run `node tools/make-calc-engine.js` first.
- A new page also needs a `<url>` entry in `sitemap.xml`.
- Modes: `sheet` (month-by-month table with a free CSV download and print) and
  `planner` (debt-free date plus what to pay each debt this month). Pages with
  `appStrip: true` end with "Keep this plan going on your phone" (Play badge on
  Android, web app, Gumroad on the web only).
- Tests: `node tools/test-calculators.js`.
- After new pages go live, Kevin resubmits `sitemap.xml` and requests indexing
  in Google Search Console (site verified for `https://mydebtdashboard.com/`).

## Analytics events (GA4)

Besides page views, the site sends:

| Event | Where | Meaning |
|---|---|---|
| `play_badge_click` | Homepage, calculator pages, the app's example screen and install page (Android browsers only) | Someone tapped the Google Play badge (`location` says which one: `home_hero`, `home_final`, calculator slots, `app_demo`, `install_page`) |
| `gumroad_click` | Homepage, calculator pages, the app (web only) | Someone tapped a Gumroad link. In the app `location` is `app_` plus the button (`app_settings`, `app_whatif-transfer`, `app_whatif-dialdate`); the app also still sends its older `buy_clicked` |
| `home_to_app` | Homepage | Someone went from the homepage to the dashboard |
| `demo_scrolled_half`, `demo_scrolled_end` | The app's example screen | A first-time visitor scrolled half way, or to the end, of the example (once each per visit) |
| `demo_tab_view` | The app's example screen | A first-time visitor opened another tab while the example was showing (`tab` says which) |
| `demo_dismissed` | The app's example screen | A first-time visitor left the example for their own numbers (`via` is `start_my_numbers` for the banner button, `fab` for the floating button) |
| `tm_log`, `tm_batch_open`, `tm_batch_logged`, `tm_later_open`, `tm_later_scheduled`, `tm_skip` | The app's This Month card | A payment logged from a row (`via` is `button` or `swipe`), the Paid as planned sheet opened or used (`rows`), the Later sheet opened, a payment scheduled from it, a month skipped |
| `tm_statement` | The app's This Month card | A balance updated from a statement (`direction` is `up`, `down` or `same`) |
| `tm_view`, `plus_open`, `plus_pick` | The app | This Month list/calendar switch (`view`); the phone bar's + opened, and what was picked (`pick`: `log`, `batch`, `add`) |
| `applock_on`, `applock_off`, `applock_pin_changed`, `applock_removed_forgot` | The app's Settings | App lock turned on (`bio` true when Face ID / fingerprint was added), off, PIN changed, removed after the forgot-PIN wait |
| `push_on`, `push_off` | The app's reminders sheet and first setup | Phone notifications turned on (`cadence`, `lead`, `via`: `setup_plan` under the step 2 date, `setup_reminders` in step 3, `sheet` from the reminders sheet) or off |
| `add_another`, `add_session_done` | The app's Add a Debt card | A debt saved with Save & add another (`session_count`); a run of adds finished with Save & see my plan |
| `setup_step`, `setup_finish_done` | The app's first setup (steps inside Add a Debt) | A step reached (`step` 2 or 3, `debt_count`); finished (`extra_band`, `due_days`, `autopay`, `reminders` yes/no). `setup_finish_open` is retired |
| `setup_copy`, `setup_paste` | iPhone setup hand-off | Setup copied in Safari (`ok`); pasted in the Home Screen app (`debt_count`) |
| `recap_open` | The app's recap sheet | A monthly recap or year in review opened (`kind` month/year, `auto` yes/no). Shares send `card_shown` with `card_type: recap` |
| `autopay_on`, `autopay_logged` | The app | Autopay turned on for a debt (`via`: `edit`, `add`, `due_check`); autopay payments logged on open (`count`) |
| `due_check_open`, `due_check_paid` | The app's payment check ("Did these go out?") | Shown (`rows`, `via`: `open`, `notification`); a payment logged from it. Skips send `tm_skip` with `via: due_check`, notification Paid taps send `tm_log` with `via: notification` |
| `cal_open`, `cal_added` | The app's This Month card | The calendar reminders sheet opened; reminders added (`via` is `ics` or `google`) |
| `premium_offer_shown`, `premium_offer_dismiss` | The app's dashboard (Play app only) | The Premium offer was shown (once per launch, `debt_count`); hidden for good with Not now or × (`via`: `not_now`, `x`) |
| `play_purchase_start`, `play_purchase_success`, `play_purchase_cancel`, `play_purchase_error` | The app (Play app only) | Google Play's purchase sheet opened, finished, was closed, or failed. Since v1.76.0 `via` says which button: `offer` (dashboard offer) or `settings` |
| `home_calc_used` | Homepage | Someone typed in the hero calculator (once per page load) |
| `ios_guide_open`, `ios_guide_safari`, `ios_guide_copy` | Homepage (iPad only since Dec 24, 2026) | The Home Screen guide opened from "Get the free app" (`location`: `hero`, `final`, `sticky`, `link`; `browser`: `safari`, `chrome`, `other`, `inapp`), "Try opening in Safari" tapped, the link copied (`ok`) |
| `first_debt_exit` | The app (website and Play app, v1.78.2) | The app was put away (switched from or closed) before a first debt was saved. `via` is the stage: `example` (never left the example), `untouched` (form open, nothing typed), `typing`, `error` (a form message on screen). `time_band` (`under_10s` … `over_3min`, from Start with my numbers or page load), `focused` (a form field had focus, so the keyboard was likely up), `fields_filled` (0-4). Once per stage per page load; counts and bands only, never values |
| `promo_rule` | The app's Strategy card (v1.79.0) | "Pay off 0% promos before they end" switched (`on`: `yes` or `no`). The rule is on unless turned off; per device |
| `scan_open`, `scan_done`, `scan_saved`, `scan_error` | The app's Add a Debt card (v1.77.0) | Fill from statement opened (`in_setup` yes/no); screenshots read (`pages`, `kind`, `found` = fields filled, `secs`); a debt saved from a filled form; the reader failed (`stage`: `load` or `read`). Counts only, never values |
| `appstore_badge_click` | Homepage, calculator, compare and Spanish pages, the app's example and card, install page (v1.86.0) | Someone tapped an App Store link (`location`: `home_hero`, `home_final`, `home_hero_button`, `home_final_button`, `home_sticky`, calculator slots, `app_demo`, `app_card`, `install_page`). `/ig/` and `/tt/` have no analytics |
| `ios_app_card_shown`, `ios_app_card_dismiss` | The app's dashboard in an iPhone browser or Home Screen web app (v1.86.0) | The "now on the App Store" card shown (`home_screen`, `debt_count`; once per launch); closed (`via`: `x`, `not_now`). Replaced `ios_app_ask_shown` / `ios_app_interest`, retired Dec 24, 2026 |
| `ask_open`, `ask_answer`, `ask_keep` | The app: What If card (v1.81.0) and the Ask sheet from anywhere (v1.85.0) | Ask your plan: a question picked (or the sheet opened, `kind: none`), its first answer shown, "Add this to my plan" / "Use $X more" used. `kind` (`cut`, `windfall`, `minimums`, `rate`, `more`); `ask_open` also has `via`: `card`, `plus`, `header`, `explain_total`, `explain_interest`, `explain_freedom`, `explain_saved`, `range`, `statement`, `paychecks`, `native`. Amounts never sent. Free users tapping the Premium keep also send `teaser_click` with `placement: ask` |
| `pay_set`, `pay_clear` | The app's This Month Paychecks view and setup step 2 (v1.82.0) | A pay schedule set (`freq`: `weekly`, `biweekly`, `semimonthly`, `monthly`; `via`: `setup` or `view`; `first` yes/no) or removed. `tm_view` gains `view: pay`; `setup_finish_done` gains `pay` (freq or `none`). No dates or amounts sent |
| `range_open` | The app's Freedom Date tile (v1.83.0) | "Very likely by …" tapped, explanation opened. No values |
| `stmt_open`, `stmt_saved` | The app (v1.83.0) | Update from a statement opened (`via`: `plus`, `row`, `share`); changes saved (`fields` = how many, `balance` yes/no). Counts only, never values. The reader also sends `scan_done` / `scan_error` |
| `text_size`, `explain_open` | The app (v1.84.0) | Text size changed in Settings (`size`: `md`, `lg`, `xl`); a ? explanation opened (`what`: `total`, `interest`, `freedom`, `saved`) |
| `view_set` | The app (v1.89.0) | Simple or Detailed picked (`view`; `via`: `settings`, `home`, `plan`, `note`). `tab_view` gains `view`; `tm_log` gains `via: simple` and `simple_ahead`; `teaser_click` gains `placement: simple` |
| `native_log` | The iPhone app (v1.84.1, `DFNative`) | A payment logged from Siri / Shortcuts (`via`: `siri`, `siri_batch` or what the native side passes; `status`, `rows`). No amounts |
| `ios_offer_code_redeemed` | The iPhone app, 1.2 and later (sent by `ios-native.js` through `trackShare`) | Premium came from an App Store offer code. Once per device; no amounts or ids. A redemption is not a sale, and purchases don't send it |
| `es_interest` | Spanish pages | Someone tapped "Sí, la quiero en español" (wants the app in Spanish). Once per browser; `location` is `home` or the calculator slug. The Spanish pages' `calc_used`, `calc_handoff` and `arrive_from_*` carry `lang: es` and `calc_page`/`landed_on` starting `es-` / `es/` |
| `arrive_from_search` | Calculator pages and hub | First page of a visit that came from a search engine. Params `landed_on` (page slug) and `source` (referrer or utm) |
| `arrive_from_ai` | Calculator pages and hub | Same, for visits from AI assistants (ChatGPT, Perplexity, Claude, Gemini, Copilot and similar) |

`arrive_from_*` is checked once per browser session, on the first page viewed,
and fires only for an outside search or AI referrer (or a matching
`utm_source`). Google's AI Overviews and AI Mode arrive as google.com and count
as search; Google doesn't separate them.
To break them down by page in GA4 reports, `landed_on` and `source` have to be
registered as custom dimensions (a Kevin step in GA4 admin).

## Shipping rules

**Three files move together and must carry the same version:**

- `APP_VERSION` in `dashboard.html`
- `CACHE_NAME` in `sw.js` — format `debtfree-<version>`, e.g. `debtfree-1.28.5`
- `version` in `app/version.json`

If `version.json` doesn't ship, every device goes blind on the update. If
`CACHE_NAME` doesn't change, installed PWAs keep serving stale HTML. Both have
happened; both cost hours.

Other rules:

- **Commit all changed files in ONE commit**, whoever commits. Separate pushes
  cancel each other's Pages builds and produce alarming red X's.
- **Line endings: git stores LF.** Only Kevin's Windows checkout is CRLF
  (GitHub Desktop, `core.autocrlf=true`). A cloud session edits and commits LF
  as is. Never write CRLF into a file in a Linux clone: that rewrites every line
  in the commit. (Corrected 2026-12-18; this line used to say the repo files
  were CRLF.)
- Add a `RELEASE_NOTES` entry in `dashboard.html` and matching notes in
  `version.json`, written for users (plain language, no jargon, explain what it
  means for them, not what the code does).
- Use real dates. Kevin's date is authoritative if it differs from Claude's.
- Bump patch for fixes, minor for user-visible features.
- **Never run `git commit` from the Cowork Linux VM** (it works on Kevin's
  CRLF Windows checkout and has no `autocrlf`, so it would write CRLF into the
  blobs and turn a 30-line change into a 23,000-line diff). There Claude writes
  files and Kevin commits in GitHub Desktop. Cloud sessions (their own Linux
  clone) commit and push themselves, below.
  To see what GitHub Desktop will see:
  `git -c core.autocrlf=true --no-optional-locks status --short`
- **Claude pushes to `main` itself (Kevin, 2026-11-12).** Cloud sessions
  commit and push directly to `main` once the tests pass; no pull request and
  no separate go-ahead. This reverses the PR-only rule of 2026-11-10. `main` is
  production: a push deploys the website and the Play app within minutes.
  Rules for every push:
  - Gate is the test run: `bash tools/run-tests.sh` (see Testing). It exits
    non-zero on any failure not listed in `tools/known-failures.txt`; then do
    not push, report it instead. A run that skips the scaffolding is not a
    gate: on 2026-12-18 a bare `node tools/test-*.js` loop failed 22 of 53
    tests on setup alone and could have hidden a real regression.
  - Regenerate `app/dev.html` (`node tools/make-dev.js`) and, when the app
    changed, `calculators/assets/engine.js` (`node tools/make-calc-engine.js`)
    in the same commit, and add a Change log entry below.
  - Read all user-facing copy for compliance before pushing; tests can't.
  - `git fetch origin main` and rebase immediately before pushing (Kevin may
    have committed from GitHub Desktop).
  - One commit per release, with `APP_VERSION`, `CACHE_NAME` and
    `version.json` matching. Several commits may go up in one push; never
    push twice in quick succession (Pages builds cancel each other).
  - Never force-push `main`.
  - After pushing, confirm with `git ls-remote origin main`, then the live
    `https://mydebtdashboard.com/app/version.json` (Pages takes a few minutes),
    and report the commit hash, version and what changed.
  - Kevin pulls in GitHub Desktop before any local edit.
  The repo stores LF in git, so a Linux commit is fine; the CRLF warning above
  is about the Cowork VM's working copy.

## The dev build (`app/dev.html`)

**Why it exists.** GitHub Pages only serves `main`, so a feature branch cannot
be opened on a real iPhone. Every hard bug this project has hit — viewport
units, the header haze, blocked storage, the service worker that had never
precached anything — was only visible on a real device. `app/dev.html` is how
in-progress work gets onto that device.

**It is a build output.** Never edit `app/dev.html`. Every change belongs in
`app/dashboard.html`; then regenerate:

```bash
node tools/make-dev.js          # app/dashboard.html -> app/dev.html
```

The generator refuses to write a partly-transformed file. If an anchor stops
matching because `dashboard.html` changed shape, fix the anchor in
`tools/make-dev.js` — do not ship past the error. A dev build that has lost its
storage namespace writes directly into real debt data.

**Five transforms, each guarding a specific hazard:**

| Transform | Hazard it prevents |
|---|---|
| `localStorage` namespaced to `dev::` | An in-progress schema change overwriting real debt data in the same browser — permanently, with no undo |
| Service worker disabled + torn down | `sw.js` is scoped at the site root, so it caches `dev.html` and serves a stale build back on the next test |
| Update check neutered | Dev carries a higher `APP_VERSION` than live `version.json`, so the real check reports an "update" and tries to migrate the tester onto prod |
| GA4 + Clarity removed | Four weeks of dev reloads quietly inflating the funnel numbers the pricing decision rests on |
| `noindex`, `[DEV]` title, no manifest, DEV badge | Dev being indexed, installed over the real PWA, or mistaken for prod in a tab switcher |

The storage guard is a **façade over `localStorage`**, not a rename of the known
keys. The app already uses at least one un-prefixed key (`installDismissed`) and
new features add more; a façade cannot miss a key that did not exist when it was
written.

**After changing `tools/make-dev.js`, or when `dashboard.html` changes shape
around an anchor, re-run the proof:**

```bash
python3 -m http.server 8911      # from the repo root, another shell
node tools/verify-dev.js         # expect ALL PASS
```

The last check is a negative control — prod must **still** send analytics — so a
green run cannot just mean everything is broken.

**Two things the dev build does not isolate.** Google Drive backup still talks to
the real Google account (it will create its own file rather than overwrite the
real backup, because `debtfree_drive_fileid` is namespaced — but do not use dev
to test Drive against real data). And a Gumroad licence entered in dev is stored
under `dev::`, so premium must be re-activated there.

## Branching

`app/dev.html` solves device testing; it does not solve isolation of the work
itself. For a long-running feature, branch — GitHub Desktop handles it from the
branch dropdown.

A branch beats a duplicated file for this codebase specifically: `dashboard.html`
is one ~650KB file, so a second copy means every prod hotfix has to be applied
twice by hand, and a missed one silently reverts shipped work at merge time.
Git applies a hotfix to the right lines on its own and only raises a conflict
where the same lines genuinely changed.

Rules that keep a long branch cheap:

- Merge `main` into the branch the **same day** as any prod hotfix, not at the
  end. Four weeks of unmerged hotfixes is where the pain actually lives.
- Only branch for work with real blast radius. Additive, paywalled features
  (amortization, CSV export) can go straight to `main` — a free user's
  experience is unchanged, and shipping early beats a dark branch.
- Branch when a change alters what an existing number *means* across tabs.
  Sinking funds touches `extraMonthly`, which Dashboard, Strategy, What-If,
  Cash-Flow and Roadmap all read — that is a branch.

## Testing expectations

Nothing ships without tests run against realistic data.

**`/verify` (`node tools/verify.js`) is the one command before a push** (2027-01-02).
It runs the suite below plus the version, generated-file, private-data and Android
checks, and prints `VERIFY web:` and `VERIFY play:`. Any FAIL blocks the push. On
Kevin's laptop it reads GitHub's results instead, for the exact same files. Details:
`.claude/skills/verify/SKILL.md`. K-Mac has the matching one for the iPhone app.

**Then the walkthrough** (`.claude/skills/verify/WALKTHROUGH.md`, `tools/walk.js`; Kevin,
2027-01-02): when a release changes anything people see, Claude uses the app like a
person, in Simple and Detailed, before the push. Nine scenarios built from the 222
fixes published since April. Not scheduled weekly: it belongs to a release.

**This repo is public, so test data is invented.** Never commit anyone's real backup,
statement or figures, and never put real balances, rates, limits or account names in a
test, a code comment or this file, not even scaled or renamed. Kevin's own exports may
be used in a session to reproduce a bug; describe the finding here without the numbers.
`tools/test-public-data.js` catches backups, keys and undeclared fixtures, but it can't
tell a real amount from an invented one.

**Run the suite with `bash tools/run-tests.sh`** (all tests, ~10-15 min) or
`bash tools/run-tests.sh ask range` (names containing those words). It sets up
what the tests assume and the repo doesn't hold: Chart.js 4.4.0 in
`node_modules/` and `tools/node_modules/`, `test-primary.json` copied to the
root and `tools/`, symlinks `tools/site/app`, `tools/app`,
`tools/dashboard.html`, `axe-core` installed globally, and the repo served on
8911 and 8912. All of that is git-ignored. Playwright must be the globally
installed one (`NODE_PATH=$(npm root -g)`); never npm-install it into the repo.
Logs land in `tools/test-results/`. Failures listed in
`tools/known-failures.txt` are reported as known; anything else is new and
blocks a push. Keep that file honest: remove a line when its test is fixed,
add one only with a reason and a date.

**GitHub runs the same suite on every push to `main` and every pull request**
(`.github/workflows/tests.yml`, added 2026-12-18; Markdown-only and `android/`
-only changes skip it). It installs Playwright 1.63.0, Chromium (linked at
`/opt/pw-browsers/chromium`, the path several tests hard-code), and axe-core,
runs in Eastern time, blocks analytics, fonts, Gumroad, Google sign-in, the
Workers and the live site in `/etc/hosts` (reaching GA4/Clarity would put test
visits into the real data), and calls `tools/run-tests.sh`. The run page shows
a per-test table, an annotation for each new failure and the tail of its log,
readable without signing in.

**Fonts and width checks.** `run-tests.sh` installs the app's font, Atkinson
Hyperlegible (`@fontsource/atkinson-hyperlegible`, from npm), on the machine.
Without it, width checks ("nothing wider than the screen") measure whatever
fallback font the machine has: Inter in the cloud sandbox (narrow, passes),
DejaVu on GitHub's runner (wide, failed `test-a11y` and `test-ask-anywhere`
at 344px on 2026-12-18), or a half-loaded web font. Not tested: the moment on
a phone before the web font arrives, when system-ui (Roboto, San Francisco)
shows. Logs are kept 14 days as
the run's `test-logs` artifact. It cannot block a push: Pages deploys `main`
on its own, so a failing run shows as a red X on the commit plus GitHub's
failure email within ~15 minutes. It does catch pushes that skipped the local
gate, including ones made from GitHub Desktop. If it goes red, fix or revert
before the next release. When you bump Playwright, bump it in the workflow too.

Most tests are Playwright scripts that load `app/dashboard.html` with a seeded
backup and assert on what renders. (An older pattern pulled the app's script
out of the page; the app script is now the 6th of 9 `<script>` blocks, so
"the second block" in older notes is wrong.)

Always verify:

- **Ledger identity** for every debt:
  `balance = originalBalance + accruals + adjustments − non-pending payments`
- **Monotonicity**: more money (monthly extra or lump) must never produce a
  later payoff date or higher interest. Sweep a range, don't spot-check.
- **Cross-tab agreement**: Dashboard, Strategy, What-If, Cash-Flow and Roadmap
  must agree on months and interest for the same inputs.
- **Both tiers**: premium renders a portfolio table, free renders cards, via
  different code paths. A change to one usually needs the other.
- **Both debt views**: the free tier renders cards and premium renders the
  portfolio table, via different code paths. Anything added to one must be
  checked against the other. True Cost (v1.30.1) and the promo/progress data
  (v1.32.0) were each built for cards and silently skipped the table, leaving
  paying users with less information than free ones.
- **State-meaning changes need a sweep, not a patch.** When a change alters what
  a debt's state *means* — balance transfers being the example — grep for every
  site that infers meaning rather than fixing them as they surface. `balance <= 0`
  is treated as "eliminated" in at least nine places: progress %, totalPaid,
  the trophy case, the Wins list, the Wins stat cards, milestone keys,
  celebration payloads, share cards and the payment log. Missing one ships a
  metric that contradicts the others.
- **Fixtures**: `test-primary.json` (9 debts, engineered so all three strategies
  diverge, plus promo expiry, a payment trap, an excluded debt, HTML-escaping
  bait, and a paid-off debt) and `test-minimal.json` (first-run states).

## Compliance — non-negotiable

Kevin works at a major financial firm in a non-licensed capacity. All user-facing
copy stays in personal-experience or neutral-tool framing. No "you should"
advice, no recommending specific financial products. Describe what the math
shows; never tell someone what to do with their money.

## Working style

- Pull him back before building: is this viable, does it solve a real problem?
- Ask clarifying questions before challenging a proposal; show the *why* behind
  objections with specifics, never a bare verdict.
- Flag problems proactively — Claude knows the code better than he does.
- Be a thinking partner, not a yes-man. If data suggests pausing or stopping,
  say so directly.
- Thoroughness over speed on correctness; speed on shipping once decided.
- Concise responses. Skip nitpicky code commentary.
- When a calculation looks wrong, reproduce it computationally before
  explaining. Several real bugs surfaced exactly this way.

## Change log

The app's own version history, written for users, is `RELEASE_NOTES` in
`app/dashboard.html` (mirrored in `app/version.json`). This log adds what those
notes don't cover: site pages, tracking, the Play listing and project setup.
Dates are Kevin's (Eastern time). Newest first.

- **2027-01-02 (later)** — v1.90.2 "Easier to switch", and the walkthrough. Kevin:
  the Simple/Detailed link vanished after switching, and Detailed opened as a wall of
  open sections. Now `#dv-foot` at the bottom of Detailed Home; `collapseForDetailed()`
  closes every section on each Simple -> Detailed switch (not Backup, which both views
  share; people already in Detailed are untouched). No toast for the Home link: it sat
  on the link. "Collapse all" ignores Backup. Headings take taps on their whole strip
  (`.card-title::after`). Found by the first walkthrough and fixed: `recapData()`
  counted transfers as paid off (also on the share card); `_logTapTooSoon()` stops a
  double tap logging the next debt; `_errorBeside()` puts a form message above its row;
  `dueCheckRows()` offers half on split days; `_removeDebtNow()` moves `planBaseline`
  with the date and resets causes, so deleting isn't "sooner"; a ladder of milestones
  shows its top step; "Owed on Dec 31" in January. Tests: `tools/test-walk-finds.js`.
  **Kevin decided, built here:** (1) Estimated interest is free, as v1.30.1 said:
  `processInterestAccrual()` no longer checks Premium. Skips months up to the one a
  debt was typed in and up to its last correction. Free balances missing months up to
  `2027-01` get `#interest-note` (Keep it / Take it out, which subtracts exactly what
  was added), also after restoring an older backup. Off the Premium lists in the app
  and homepage. (2) Simple: a debt's sheet lists its payments with Remove
  (`_svPaysHtml`), and "N paid off" opens those debts (`svPaidOff`). (3) `askPayoff()`
  asks before a payment clears a debt when it is more than what's left, or at least
  twice what the plan has for it this month; not a fixed dollar amount.
  **Found walking the rest:** restoring a backup while the example was showing (every
  new phone) was never saved, because `save()` does nothing in the example and only
  Paste my setup left it first. Live since the example arrived (Aug 2026), in every
  iPhone build up to 32. `applyBackupPayload()` now calls `exitDemo()`; until the App
  Store app has this, people must tap Start with my numbers before Import Backup (the
  iPhone card and user guide say so). A blocked Chart.js threw inside `render()` and
  stopped the rest of the page; both charts now check `typeof Chart`. The transfer
  form starts with the closing payment (`_closingAmount`), not everything ever paid,
  and says the other card's balance isn't changed.
  **Also tested before release (Kevin: updates, sync, in-app browsers and offline,
  screen reader / landscape / many debts / all paid off):** 14 old releases since
  v1.40 updated with data, free and Premium, nothing lost
  (`node tools/check-updates.js`, needs git history, not in the suite); two devices on
  one pretend Drive file (`tools/test-two-devices.js`). Fixed: interest taken out on
  one device came back from the other (accruals now carry `taken`, and a taken row
  always wins the merge); Detailed said "add debts" and Simple's Plan "Add a debt"
  with everything paid off (`allPaidOff()`); the in-app browser warning's headline sat
  under the header; Tab left an open pop-up for the page behind it; three contrast and
  two label flaws (`--t-auto` light is now #9c4a0c).
  **Open, smaller:** recording a transfer is only in Wins > Paid Off Debts > Details;
  the List in Detailed offers a twice-a-month loan's full minimum on its first date;
  locked cards are hard to read at 344px with Largest text.

- **2027-01-02** — One `/verify`, and real figures out of the public repo (no app
  release; handoff from K-Mac). (1) Kevin's real backup in `test-fixtures/` is
  replaced by `test-veteran.json`, same shape, every value invented. Real statement
  figures in `tools/test-scan.js`, and his amounts in comments and in this log, are
  gone too. Later the same day K-Mac rewrote the history of every branch, with
  Kevin's yes, so old commits don't hold them either (a one-off; the "never
  force-push" rule stands). **Commit ids from before then no longer exist, and a
  clone made before then must be deleted and cloned again: pulling or pushing from
  it would bring the old data back.**
  (2) `tools/test-public-data.js` guards the push gate. (3) `tools/verify.js` and the
  `verify` skill. (4) `known-failures.txt` is empty: all seven were outdated tests,
  not app bugs (an old card title, an old version number, "Debt-free date" now
  "Freedom Date", a second Play-only button, a table that scrolls inside its own box,
  and two that depended on the calendar; those now use fixed dates).

- **2027-01-01 (later)** — v1.90.1 "Ends on the 1st". **Rule (Kevin): a promo
  runs through the month it ends in, except one ending on the 1st, which is over
  as that month starts.** `new Date('YYYY-MM-01')` is the evening before in US
  time zones, so interest tracking (`accrualRateFor`) and the True Cost warning
  already stopped a month earlier while the plan (`promoSwitchIndex`) ran on
  through that month; `test-promo-month.js` caught it because it ran on a 1st.
  Now every month-by-month use goes through `promoLastMonth()`; showing the date
  or asking "ended yet?" uses `promoDate()` / `promoLabel()` ("Nov 1, 2027" for a
  1st, "Nov 2027" otherwise). Never `new Date(d.promoEnd)`. The calculators and
  the transfer modeller wrote the 1st to mean "through this month"; both now
  write its last day (`promoEndIso()` in `calc.js`), so their results are
  unchanged. Debts brought over from a calculator before today keep the 1st and
  so count a month short. Calculator pages not rebuilt. Test:
  `tools/test-promo-month.js` (65, fixed dates, five time zones).

- **2027-01-01** — v1.90.0 "Where the lump sum goes". Kevin: changing strategy
  can move an auto lump split and Simple didn't show it (on his
  data, Optimized to Snowball moves about a tenth of a lump between two cards).
  Simple's Plan lists upcoming lump sums under the payoff order, only when there
  are any (`svLumps()`, `_svLumpsHtml()`): one line per date, 3 at most plus a
  count, tap for the split. If the split differs from when Plan was opened
  (`_svRef.lumps`, same date and total) the line says so, opens by itself and
  shows "Was $X". Home's "Includes $X lump sum" line opens it. Undo changes now
  restores the auto split too (`_writeAutoLumpGroup()`, shared with
  `_fitAutoLumpGroup()`). Look only: "Edit in Detailed" (Premium) opens the
  planner. **Rule for Simple (Kevin agreed):** show something only if the person
  already set it up and it changes their date or what they pay; setting up and
  editing stay in Detailed. Next fair candidate: a 0% promo that won't clear in
  time. No new events or saved keys. Tests: `tools/test-simple-view.js`.

- **2026-12-31 (night)** — v1.89.1 "Counted once". Kevin's backup: he logs by
  hand about a week early, and autopay logged the same payment again on the due
  day (four times on three debts), because only +/-5 days counted as "by hand". Now a matching hand
  payment (same tolerance: $1 or 2%) after the previous due day makes
  `processAutopay()` log nothing and push to `_apAsks`; the payment check asks
  "Is this the same payment?" (`apAskRows`, `apAskSame`, `apAskSeparate`), once a
  day until answered. Unanswered days aren't in `debtfree_autopay_done`, so
  nothing new is stored: editing or deleting the hand payment re-decides it.
  Same + paid in an earlier month also skips that month's reminder
  (`setDueSkipped`; not for split days). Payments already doubled are not
  touched. Autopay never changed by itself: kept through updates from 1.71.0,
  1.80.0 and 1.88.1, and through a sync with a stale device. Second fix:
  `checkForUpdates()` copied the data before its 1.5 s wait, so a change made in
  that gap was undone; it now copies as it leaves. No new events (`autopay_logged`
  is not sent for a question; `due_check_open` `rows` includes questions).
  Tests: `tools/test-autopay-double.js` (43). `test-autopay.js` was failing at
  random because Chromium can drop `localStorage` on a `file://` reload; it now
  uses the 8911 server. New tests that reload should too.

- **2026-12-31 (evening)** — v1.89.0 "Simple or Detailed" (tested on
  Kevin's phone in the dev build first). User guide: a note in Home. Kevin's
  wife, family and coworkers: powerful, but overwhelming right after setup.
  Simple is a second face on the same app: Home (`#sv-home`: Freedom Date,
  one month, one-line debts) and Plan (`#sv-plan`: extra, strategy, payoff
  order, Ask). `html.view-simple` hides the Detailed cards; it is set before
  first paint. No math of its own: `getPlanSim()`, `tmMonthItems()`,
  `logPaymentCore()`, `toggleBillPaid()`. Who starts where (`debtfree_view`):
  no saved debts or payments = Simple, otherwise Detailed plus a one-time note
  (`#sv-note`, `debtfree_view_note`). Backups carry `view`; a device's own pick
  (`debtfree_view_set`) wins, and a backup without it opens Detailed. Not in
  the backup hash. `svMonthRows(delta)` splits a month into to do / autopay /
  paid; once this month is fully logged Simple opens on next month
  (`svBaseMonth`), where Log asks whether the payment counts for that month
  (scheduled on its due day) or was paid today. Detailed is unchanged (Kevin).
  Links to a card Simple lacks open Detailed with a "Back to Simple" strip
  (`svReveal`, `svPeek`); any new `expandCollapse(key)` target needs a thought
  there. iPhone: `DFNative.open` handled. Test: `tools/test-simple-view.js`.

- **2026-12-31 (morning)** — Rules only, no release. Kevin created the private
  repo `DebtFreeDashboard/debtfree-ios` so the laptop, K-Mac and cloud sessions
  share the iPhone project and its handoffs. Added "Working across the laptop,
  K-Mac and cloud sessions".

- **2026-12-31** — v1.88.1 "Clear of the edges", from the iOS chat's 1.2
  handoff. (1) Name: the App Store app becomes "DebtFree Dashboard" in 1.2, so
  every page, FAQ, builder and `llms.txt` uses that; Google Play mentions say
  "DebtFree". `terms.html` names both listings. (2) All App Store links are
  `https://apps.apple.com/app/id6846223454`. (3) Side-edge spacing for folding
  phones and landscape moved into `dashboard.html` (body, `.bnav`, `.fab-log`,
  `.modal-overlay`, `#applock-screen`): same properties as `ios-native.js`, so
  both can be present without adding up. (4) Homepage: cards for Calendar and
  Paychecks, A date with a range, Ask your plan and No bank login, no account; the payoff orders card says
  Optimized looks ahead to a 0% promo ending; stale "red-to-green bar" and "On
  iPhone, notifications need the Home Screen app" corrected. (5) The iOS text
  anchors are unchanged and now tested: `tools/test-ios-contract.js`.
  Calculator, compare and Spanish pages were edited with their sources, not
  rebuilt, so their dates and asset versions stand.

- **2026-12-30** — v1.88.0 "Pay a bill early". Kevin, paid Dec 30 instead of
  Jan 1, had nothing to tap for a T-Mobile bill due Jan 10: next month's bill
  could only be marked from the List within 7 days of its date, and the bills
  card's one check meant this month only, so tapping it for January undid
  December. Now `_billMarkBtn(id, name, ym, marked)` / `billMarkTap()` put a
  Mark button on bills in Calendar and Paychecks (this month and next, never
  past or further ahead) and in the List; the bills card has one check per
  month; the Log sheet lists bills (Premium; option values `bill:<id>`,
  `_qlogBill()`, `qlogPick()`), asks for a month and calls `toggleBillPaid()`.
  No debt payment is logged and the payoff plan doesn't move. New optional bill
  field `paidPrev` ('YYYY-MM' or null), present only while a month marked ahead
  skips an unmarked one, so the skipped month isn't claimed and undo restores;
  kept by `sanitizeBill` (backups, sync). Older versions drop it and read the
  skipped month as marked, until updated. `bill_marked` unchanged; no new
  events. Paydays that move for a holiday or weekend still aren't handled.
  Test: `tools/test-bill-early.js` (33, 20,000 random steps).

- **2026-12-26** — v1.87.0 "Look back, look ahead" (Kevin: what happens in a
  3-paycheck month, and can he see last / next month). Paychecks stopped at
  month end, so the last window (Jan 29 to Feb 11, say) left out what was due
  Feb 1-11. Now a paycheck holds everything from its payday to the day before
  the next, across months, and reads the same from either month
  (`tmPaychecks(off)`). `tmMonthItems(delta)` is the one list behind it and
  the other-month calendar: past = logged payments by date, 0 =
  `tmCalendarItems()` + `stillPlannedThisMonth()`, future =
  `getPlanSim().monthlyData[delta].amort` (debts outside the plan through
  `simulate()` alone at their minimum). Lump sums sit on their own date; a
  payment scheduled after the due day no longer counts twice; bills aren't in
  last month (only `paidThrough` is kept). Arrows `#tm-nav`, last / this / next
  only, never on List; other months have no Log button because a log lands in
  this month. Same sweep found split-day debts asking for 1.5x the minimum in
  `tmCalendarItems()` (half, then the whole); each day now carries its half
  (this also corrects `DFNative` snapshot `next`). Pay schedule form in the
  view is a draft (`_payDraftStart`, `_payDraft`, `paySave`): Save / Cancel,
  shows the next three paydays, `payChange()` scrolls to the form; setup step 2
  still saves as you tap. No new events. Weekend paydays still not moved.
  Tests: `tools/test-pay-months.js` (54 schedules x 75 days x 3 months x 4
  cases), `test-paychecks.js`.

- **2026-12-24** — v1.86.0 "Now on iPhone". The App Store app is live. App
  Store badge (`assets/badges/app-store-badge.svg`, Apple's artwork, unaltered)
  beside the Play badge on the homepage, calculators, compare and Spanish
  pages, install page, user guide and `llms.txt`; Safari's Smart App Banner on
  the public pages. iPhone visitors: homepage buttons go to the App Store,
  `/ig/` and `/tt/` offer the App Store or the browser (they used to jump
  straight to the web app), the example screen has the badge, and people with
  debts see a closable card that says how to move them (Export / Import
  Backup). iPad keeps the Home Screen steps. The "would you use an App Store
  version?" question and the iPhone Add to Home Screen banner are gone; setup
  step 3 still offers the Home Screen steps for notifications. Everything new
  is hidden in the App Store build (`IS_IOS_BUILD`, Capacitor). The card keeps
  the id `ios-app-ask` because the iOS build hides it by that id. Tests:
  `tools/test-ios-ask.js`.

- **2026-12-18 (night, later)** — CI runs 1-4 all failed (Kevin got the
  emails) while the runner was brought up; none was an app failure. After the
  font install, `test-a11y` (xl text, dashboard 350px on a 344px screen) and
  `test-ask-anywhere` (Ask sheet Premium button at 344px) still fail on
  GitHub's runner only; same Playwright/Chromium, font installed, both pass in
  the cloud sandbox. Likely a font-rendering difference; not confirmed on a
  real 344px phone (Galaxy Z Fold folded). Workflow sets
  `KNOWN_EXTRA="test-a11y.js test-ask-anywhere.js"`, read by `run-tests.sh`
  as CI-only known failures; the local gate still enforces both. Open: find
  the runner difference, or check a real Fold at Largest text, then remove
  `KNOWN_EXTRA`.

- **2026-12-18 (night)** — v1.85.3 "Messages wait their turn". v1.85.2's
  lump re-split note (`_infoToast`, 0.8 s after an app open) overwrote
  `#toast-root`, so on an open that also logged autopay it wiped "Autopay
  logged · Undo" and its Undo (reproduced on Kevin's backup). Now
  `_toastWhenFree()` waits for the toast area to be empty (up to ~12 s, then
  skips; the split is saved and on the Strategy tab). CI bring-up: runs 1-3
  failed on environment, not app: test-autopay once on runner timing (passed
  on run 3), test-a11y xl and test-ask-anywhere at 344px on the runner's wide
  fallback font. `run-tests.sh` now installs Atkinson Hyperlegible from npm
  (`@fontsource/atkinson-hyperlegible@5.3.1`) and CI blocks Google Fonts
  again; both pass with the real font in the sandbox. Gate on 1.85.3: 46/53,
  no new failures.

- **2026-12-18 (evening)** — CI: `.github/workflows/tests.yml` runs
  `tools/run-tests.sh` on every push to `main` and every PR (see Testing). It
  flags a bad push within ~15 minutes; it can't stop one, because Pages
  deploys `main` directly (blocking would need a protected `main` and
  pull requests; not set up). Kevin on the audit's open
  items: his real backup in `test-fixtures/` stays (reversed Jan 2, 2027: removed). The claude.ai Project instructions and description
  still carry "never build a native app" and "two pricing tiers"; Kevin is
  updating those himself (the tools can't edit them). Today there are two
  options, Free and Premium ($24 one-time, Gumroad on the web, in-app
  purchase on Google Play and the App Store).

- **2026-12-18 (later)** — Rules audit (no app release). Kevin asked for an
  audit after v1.85.2. Found and fixed here: the claude.ai Project
  instructions held an old copy of these rules (CRLF, $12, Kevin commits via
  GitHub Desktop, raw has no CDN lag, no dev/engine regeneration, no rebase or
  test gate); now they point to this file. This file said the repo is CRLF
  (git is LF). The test gate needed undocumented scaffolding (only in a
  claude.ai doc); `tools/run-tests.sh` now sets it up, runs everything and
  checks `tools/known-failures.txt`; scaffolding paths added to `.gitignore`.
  Baseline with full scaffolding at v1.85.2: 46/53 pass; known failures
  amort, calculators, money, play, sw (older) plus promo-rule and recap, which
  read today's date and fail by calendar (recap every Dec 15-Jan 31). v1.85.2
  re-checked under full scaffolding: no new failures vs c0398a0. Open: the
  public repo holds Kevin's real Sept backup (removed Jan 2, 2027); no CI runs the web tests (`android.yml` only builds
  `android/`), so a push from GitHub Desktop has no gate.

- **2026-12-18** — v1.85.2 "Lump sums follow your plan". Kevin's backup: the
  stored split of a planned bonus gave card A more than it would owe while the
  plan sent the extra elsewhere. Reproduced to the cent:
  the split was made while Optimized led with card B (its 0% was ending
  and, without the bonus, couldn't clear in time); adding the bonus clears it
  anyway, so Optimized switched to card A, and the stored split was never
  redone. Plan figures were right (simulate() cascades excess), but the split
  on screen overpaid card A. The stale check
  (`lumpsNeedRedistribution`) had had no caller since v1.28.3. Second bug:
  `projectBalancesAt()` ignored pending payments (every split off by a
  payment still pending), skipped rollover and used the pre-v1.24.2
  cascade. Fixes: `projectBalancesAt()` removed; `_lumpProjection(date)` reads
  balances and that month's order from `simulate()` on `getPlanSim()`'s inputs
  (new `opts.orderAt`, inert when absent); used by `calculateLumpAllocation`
  (so Add a lump sum and Ask your plan's extra money too) and
  `staleLumpTargets`. `syncAutoLumps()` (from `render()`, keyed on
  `_simKeyFor`): an auto lump line more than $1 over what its debt will owe
  that day is cut to it and the difference goes to the next debts in plan
  order with room; lines that fit are kept (optimizer splits survive); same
  totals to the cent; existing entries edited in place (sync-friendly); up to
  4 passes since a fix can reorder Optimized; toast + `lumps_autofit`. Manual
  lumps untouched. On Kevin's data the split now equals the
  optimizer's and the plan is unchanged. Sweeps on his
  backup and both fixtures, 4 strategies x 4 totals x 3 date patterns, fresh
  and deliberately stale splits: no line over what's owed, totals kept,
  idempotent, never more interest or months; extra and lump-size monotonicity
  sweeps clean; both tiers render. `calculators/assets/engine.js` regenerated
  (pages not rebuilt).
- **2026-12-17** — v1.85.1 and Play wrapper 2.1.0: Share to DebtFree in the
  Play app. `android/`: intent filter `SEND` / `SEND_MULTIPLE` `image/*` on
  `LauncherActivity`, meta-data `METADATA_SHARE_TARGET` -> `@string/shareTarget`
  (resValue in `build.gradle`, escaped as Bubblewrap does; also in
  `twa-manifest.json`): the website's share target with action
  `.../app/share-statement?source=twa`. versionName 2.1.0 (2.0.0, the age-check
  wrapper, was never uploaded: no signed GitHub build has run). Web: `sw.js`
  keeps `?source=twa` on its redirect so a share that launches the Play app
  fresh still sets `IS_PLAY_BUILD` (Gumroad hidden). `test-stmt-update.js`
  (38). Kevin: add the 4 signing secrets, run the signed build, upload to
  Internal testing, test, promote to Production before Jan 1 (AB 1043).

- **2026-12-16 (late morning)** — v1.85.0 "Ask from anywhere" (Kevin: Ask
  your plan felt buried in What If; ideas 1-4 approved, desktop included,
  natural wording). The questions render in one of two hosts at a time
  (`_ask.host`): the What If card or `#ask-sheet`, a dialog over the current
  screen (`openAsk(kind, preset, via, hint)`, `renderAskSheet()`,
  `closeAskSheet()`; `_askInnerHtml()` shared, so field ids stay unique; with
  a question open only that question shows, "Ask something else" brings the
  list back). Entry points: + sheet "Ask your plan" (phones); header button
  `#ask-hdr-btn` (over 700px, only with debts); question links
  (`_askLinksHtml()`) in the ? explanations (`_explainAsks()`), the likely-date
  sheet ("What if I miss or skip a month?" = one month of minimums, with a
  hint saying so; "$100 more"), the statement review when the APR goes up
  (rate question at the new rate for that debt, over the review, nothing
  saved), and Paychecks when paid more often than monthly ("What if I add $25
  a paycheck?" -> monthly equivalent, hint). Keeping from the sheet works as
  from the card and closes it. `DFAsk.show()` now opens the sheet over the
  current tab (iPhone handoff updated). Wording: questions are full "What
  if …?" sentences (`ASK_KINDS` order: more, windfall, minimums, cut, rate);
  the minimums note says it shows paying just the minimums and that a fully
  missed payment usually brings a late fee and can raise the rate, which the
  app can't predict; likely date "Holds in a tight month" (was "Holds if a
  month slips") and plainer sheet copy. `ask_open` gains `via`. Tests:
  `tools/test-ask-anywhere.js` (37), `test-ask.js` (39, updated),
  `test-range.js` (24, wording), `test-a11y.js` (sheet added: 15 sheets).

- **2026-12-16 (late night)** — v1.84.1: `window.DFNative`, the contract the
  iPhone app (1.1) uses for Siri / Shortcuts, widgets, the share sheet and
  Dynamic Type. Inert on the web (nothing calls it). `snapshot()` /
  `widgetSnapshot()`: v, at, app, demo, hasDebts, premium, freedom {month,
  label, monthsLeft}, likely {month, label}, owed, paidPct, interestPerMonth,
  thisMonth {logged, target, left}, next[3] {id, name, date, amount,
  autopay}, payday {next, perPaycheck}; sample numbers never included on the
  example screen. `writeSnapshot()` (start of `render()`, debounced 400 ms,
  and when the likely-date job finishes) stores it in localStorage
  `debtfree_widget_snapshot` (ios-native.js already mirrors localStorage to
  native Preferences) and fires `df:snapshot`, only when something changed.
  `debts()`; `logPayment({debtId|debtName, amount, date, note, via})` through
  `logPaymentCore` (name: exact, then unique partial; `ambiguous` / `no_debt`
  come back with `choices`; `bad_amount`; `example`; shows the usual
  "Logged … · Undo" toast unless `toast:false`); `paidAsPlanned()` logs
  `thisMonthModel().batch` (one toast with Undo); `statementFromImages([{data base64, type}])`
  opens Update from a statement (or Fill from statement with no debts);
  `open(where)`; `setTextSize(v)`. Event `native_log`. Privacy policy:
  shared screenshots line now covers the iPhone app too. Test:
  `tools/test-native-hooks.js` (31). Handoff for K-Mac: project doc
  `claude/ios-1.1-handoff-2026-12-16.md`.

- **2026-12-16 (night)** — v1.84.0 "Easier for everyone" (five-feature
  plan, last of five: accessibility). Audited with axe-core (WCAG 2 A/AA +
  best practice) on all five tabs and 13 sheets/views, light and dark, free
  and Premium; now zero violations. Contrast: light `--text-dim` #a0a4a8 ->
  #62666b, dark #6a6d72 -> #9a9da2, light `--accent3` #c2362b -> #a82c22,
  light `--t-other` -> #61676e; opacity-dimmed text (`.plan-row-note`,
  `.hero-excl`, card tags, past paychecks) now uses colours instead. Markup:
  `.app` is `role="main"`; `.page-title` and `.card-title` are headings
  (level 2; collapsible card titles stay buttons, `aria-level` removed);
  Wins track names and the strategy comparison use h3; every sheet overlay
  has `role="dialog"` + a label; What If sliders named; Premium blur previews
  `aria-hidden` + `inert`; confetti/share canvases hidden; This Month calendar
  is a `group`; `#toast-root` is `role="status"` polite. Pinch zoom: the
  viewport no longer sets `maximum-scale` except on iPhone/iPad (early script;
  iOS ignores it for pinch but it stops zoom-on-focus). Focus rings
  (`:focus-visible`, 3px `--accent4`) and a global reduced-motion rule. Text
  size: Settings radio group Standard / Larger / Largest (`setTextSize()`,
  `debtfree_text_size`, `html[data-text=lg|xl]` = 112.5% / 125%, applied
  before first paint; nearly every size is rem). `.btn.money-plan-match`
  wraps (it pushed the page sideways at large text). Explanations: ? buttons
  (`.explain-btn`, 38px touch target) on Total Owed, Interest/mo, Freedom
  Date and Interest saved open `#explain-modal` (`explain(key)`, `EXPLAIN`
  copy, neutral; focus moves in and back). Charts: `chartA11y()` gives the
  payoff chart a spoken summary ("falls from $X now to nothing by <month>")
  and the cash-flow chart a description. Events `text_size`,
  `explain_open`. Test: `tools/test-a11y.js` (26; needs `npm i -g
  axe-core`): axe on every tab and sheet in both themes/tiers, Larger and
  Largest at 344px with no sideways scroll on any tab, the setting, the ?
  buttons, chart labels, live region, viewport per platform, reduced motion.
  `tools/test-privacy.js`: retired the v1.41.1 negative control (the old
  build it loaded is no longer in the repo, so it always failed); the checks
  on the current build stand (7/7). iOS App Store build: Dynamic Type could
  map to `setTextSize()` from `ios-native.js` (in the K-Mac handoff).

- **2026-12-16 (evening)** — v1.83.0 "A date you can trust" (five-feature
  plan, third and fourth of five). (1) Likely-date range: `#stat-range` under
  the Freedom Date ("Very likely by <month>", "Holds if a month slips" when
  slips can't move it, "Needs every month" if over 1 in 10 runs never
  finish). `likelyRange()` runs `simulate()` 240 times on `getPlanSim()`'s
  inputs (`RANGE_RUNS`), each month a 1 in 12 chance of minimums only
  (`RANGE_SLIP`, the same +1e9 schedule lever as Ask your plan), seeded
  (`_rangeRand`, mulberry32) so the answer is identical on every render and
  device; quantiles p50 / p90 / slowest. `renderRange()` (from render, after
  the Freedom Date) shows the cached answer or runs it in chunks of 20 with
  setTimeout so render never waits (~26 ms total on the test machine). Tap
  opens `#range-modal` (`openRangeSheet()`): the assumption, four dates, a
  bar, neutral note. Same inputs and more money never give a later likely
  date (swept). (2) Update from a statement: the Fill-from-statement reader
  pointed at an existing debt. `openStmtUpdate(debtId, via)` opens
  `#scan-sheet` in update mode (`_stmtMode`; `openScan()` from Add a Debt
  resets it); `runScan()` hands the reader's result to `_stmtAfterRead()`
  instead of `scanApply()`. `stmtMatch()` picks the debt (issuer via
  `guessIssuer`, name, type, then balance within 30%; asks when unsure or
  tied). `#stmt-modal` lists only fields read that differ, each ticked
  (balance as of the statement date via `statementDelta`/`applyStatement`, so
  payments logged since still count and the ledger identity holds; a
  statement older than the last one used is offered unticked; minimum
  (mortgage minus escrow, clears `minEstimated`); APR (with an active promo
  it updates `postPromoApr`/`realApr`/`regularApr` and leaves the promo);
  due day (keeps `dueDay2`); credit limit (cards)). `stmtApply()` changes
  only ticked fields; toast Undo (`stmtUndo()`) restores every field, the
  adjustment and the statement-check date. Entry points: + sheet "Update
  from a statement", the This Month row ⋯ sheet "Read it from screenshots".
  Android: `manifest.json` `share_target` (POST `/app/share-statement`,
  images); `sw.js` keeps up to 4 images in cache `debtfree-share` (exempt
  from version cleanup) and redirects to `#share-statement`;
  `stmtFromShare()` reads them, deletes them, and opens the update (or Fill
  from statement with no debts). Works for the Chrome-installed website app;
  the Play app needs a share-target intent in the `android/` wrapper and a
  new Play release (not done). Privacy policy: "Reading a statement" section
  covers updates and shared screenshots. Events `range_open`, `stmt_open`,
  `stmt_saved`. Tests: `tools/test-range.js` (24), `tools/test-stmt-update.js`
  (36: matching, review, promo, mortgage escrow, older statement, undo,
  ledger identity, a real OCR read of a drawn statement, the service-worker
  share hand-off).

- **2026-12-16 (later)** — v1.82.0 "Paychecks" (five-feature plan, second
  of five). This Month gets a third view, Paychecks (`setTmView('pay')`,
  `_tmPaychecksHtml()`, `tmPaychecks()`): windows run from one payday to the
  next (the last payday on or before the 1st, then each one in the month),
  each item sits in the window its date falls in. Items come from
  `tmCalendarItems()` (due days, scheduled payments, Premium bills); the
  plan's extra rides on the debt's last open due day, or goes with the
  current paycheck once the minimum is logged; a debt with no due day sits
  under "Any time this month". Debt totals equal `stillPlannedThisMonth(true)`
  exactly. Summary line: paydays this month and "the plan comes to about $X
  per paycheck" (`planPerPaycheck()`: minimums + `planExtra()`, x 12 / pays a
  year). The plan math is unchanged. Schedule `paySchedule` ({freq, anchor}
  or {freq: semimonthly, days [1,15] | [15,31]}; `sanitizePay`,
  `paydaysBetween`, `nextPayday`; day numbers in UTC so clock changes don't
  drift) in `debtfree_pay`, in backups (so the iPhone setup hand-off carries
  it) and synced as a setting with its own clock (`_SM_SCALARS`; the settings
  snapshot only includes it when set, so the update itself doesn't stamp a
  change). Setup step 2 adds one optional question under the date
  (`#ss2-pay`, `renderSetupPay()`, `ssPayLine()` follows the amount being
  typed); the view asks the same question when no schedule is set, and has
  Change / Remove. Weekend paydays are not moved. Events `pay_set`,
  `pay_clear`. Test: `tools/test-paychecks.js` (56; fixed clock Dec 16 2026).

- **2026-12-16** — v1.81.0 "Ask your plan" (Kevin's 5-feature plan, first of
  five; order and Free/Premium split agreed Dec 15: try anything free, keep it
  with Premium). What If tab, first card (`#ask-card`, `renderAskCard()`):
  five questions (`ASK_KINDS`: cut, windfall, minimums, rate, more), fields per
  question, live answer (debt-free month and total interest vs now, payoff
  dates that move, plain notes). `askPlan(scn)` runs `simulate()` on
  `getPlanSim()`'s exact inputs with the scenario applied through existing
  levers: the monthly schedule simulate already subtracts from the extra
  (sinking funds), a cut adds to it, more subtracts, minimums-only removes the
  extra (never below zero, so a minimum is never skipped); extra money is a
  planned lump allocated by `calculateLumpAllocation` (or to one debt); a rate
  change is new `opts.rateChange` (`d._rc`, read by the interest step and
  `avalancheRateAt`). Changes nothing. Keep: extra money -> planned lump sums
  (Premium, else `goToUnlock()`); more-from-now-on -> plan extra (free, via
  `#extra-payment` + `recalculate()`); temporary changes are previews only.
  `window.DFAsk` (`kinds`, `debts`, `run`, `show`) is the contract for iPhone
  1.1's typed questions (Apple's on-device model turns text into a scenario).
  Events `ask_open`, `ask_answer`, `ask_keep` (kind only). Copy describes the
  numbers, never advice. Test: `tools/test-ask.js` (39: empty question equals
  the plan, sweeps proving more money never later/costlier and less never
  sooner/cheaper, keep matches the answer exactly for both tiers, screen-reader
  states, 400px, DFAsk, example screen). Next in the plan: payday-aligned
  plan (+ one optional "How often are you paid?" in setup step 2), likely-date
  range, statement updates, accessibility; iPhone 1.1 adds Siri, widgets,
  statement share and typed questions. `calculators/assets/engine.js`
  regenerated (simulate and avalancheRateAt changed; calculator pages don't
  use rateChange, so their numbers are unchanged; pages not rebuilt).

- **2026-12-15 (evening)** — v1.80.6: with the bar fixed, Kevin found that
  pulling far past the top of Home in the iPhone Home Screen app dragged the
  whole page down (header and bottom bar with it) until the bar left the
  screen: iOS rubber-band overscroll. The App Store build already turns bounce
  off natively (`bounces=false`, plus `overscroll-behavior: none` in
  ios-native.js), which is why it felt solid. Now `html.bnav-pin` (iOS Home
  Screen only) sets `overscroll-behavior-y: none` on html and body. Safari
  tabs and Android keep their bounce; an installed app has no pull-to-refresh
  to lose. Inner scroll boxes (sheets, the orphan list) are unaffected.
  `test-bnav-pin.js` (39) checks both. Chromium can't show iOS bounce, so this
  needs Kevin's phone to confirm.

- **2026-12-15** — v1.80.5. (1) iPhone Home Screen bar ~68pt high after
  logging a payment from +. Kevin's feedback email (the `_pinBottomBar.log`
  from v1.79.1 paid off): app 812 on a 874 screen, the bar PLACED for 812
  (`good` set, top 720), but `visualViewport` stuck at 744/0 after the keyboard
  closed and iOS DREW the bar 68pt higher, the exact gap. A known iOS 26 bug
  (WebKit 297779, Apple forums 800125): fixed elements follow a stale visual
  viewport. `lagOf()` adds the gap (`innerHeight - (vv.offsetTop + vv.height)`,
  only when not typing, not zoomed and 5-220pt; bigger gaps are a keyboard or
  picker) to the bar's `top`, so iOS draws it at the bottom; it drops back to 0
  when the viewport recovers. `readings()` gains `O` (vv offsetTop); the log
  gains O and lag. Dec 4's case (innerHeight stale too) has no gap and is
  unchanged. `test-bnav-pin.js` (37) now checks where iOS would draw the bar
  (placed minus the gap) and adds the Dec 15 readings. Not reproducible off the
  device: if it recurs, Send feedback again; the log shows the lag used.
  (2) `trueCostOf()`: inPromo compared the exact end date while
  `accrualRateFor()` runs a promo through its end month, and `laterApr` was
  read ON the end date (still 0%). Every trap warning said "jumps to 0% (about
  $0.00/day)", the "includes the jump" note never showed, and a promo that
  ended earlier this month returned `perDayAfter: null`, which `fmtDec` threw
  on and stopped `render()` (found when test-primary.json's Furniture promo
  reached its Dec 15 end). Now both use the month rule (later rate from the
  1st of the next month) and `fmtDec` never throws. Two directive phrases in
  those warnings ("Pay this down before then", "Every extra dollar here
  counts") made neutral. New `tools/test-promo-month.js` (8: ends from 40 days
  ago to 40 ahead, both tiers).

- **2026-12-13** — v1.80.4: deleted-debt leftovers. Found on the iPhone app
  (request written on K-Mac): a restored backup, then every debt deleted,
  left 40+ payments pointing at no debt, and the v1.3.9 integrity banner
  (`position:sticky; top:0; z-index:100`, inserted as the first child of
  `<body>`) listed each one, grew taller than the screen and pushed the
  sticky header down. Now `renderOrphanCard()` fills `#orphan-card`, a normal
  card at the top of Home (after the demo banner): one summary line ("N
  payments and N planned lump sums belong to deleted debts"; payments for
  deleted debts still count in `totalPaid()` via `payInPlan`), Show details
  (list, newest first, max-height 40vh, scrolls), Remove these entries →
  confirm (`orphanRemove()` also drops orphan accruals and adjustments; via
  `save()`, so sync tombstones them) and Keep for now (sessionStorage
  `debtfree_orphan_keep`, back next launch). Also called from `render()`, so
  an import shows it at once; never during the example. `showOrphanBanner()`
  remains as an alias. At the source: `removeDebt(id)` used to delete in one
  tap and leave the debt's payments behind; a debt with payments or lump sums
  now opens `#delete-debt-modal` ("Delete X? Its payment history goes with
  it: …", Cancel / Delete debt and history) and `_removeDebtNow()` removes the
  debt with its payments, lump sums, accruals and adjustments. A debt with no
  history still deletes in one tap. Test: `tools/test-orphan-card.js` (37:
  400px phone, desktop, Home Screen layout, header stays at top on scroll,
  details box, confirm/cancel, keep, delete flow, escaping, example screen).

- **2026-12-11** — v1.80.3: no lender logos in the iPhone App Store build.
  App Store Connect Content Rights is answered "no third-party content", and
  App Review can reject other companies' logos, so `issuerTileHtml` draws the
  lender's initials on its brand colour (`_issuerInitials`: the catalogue
  `mark`, else initials of the name; white brands fall back to the debt-type
  colour) whenever `_noBrandLogos()` (`IS_IOS_BUILD` or Capacitor platform
  ios). Website and Play app keep the logos. The hero by-lender bar and CSV
  were already logo-free. Privacy policy: new "The iPhone app" section (Apple
  handles payment, reminders scheduled on the phone, Face ID handled by iOS,
  native storage copy, no Drive backup or Clarity, matches the App Privacy
  label) and Clarity noted as web-only. Test: `tools/test-ios-no-logos.js`
  (16; both debt views, iPhone and web). Full suite: same 5 old failures as
  main (amort, money, privacy, play, calculators), none new. Same evening, App
  Store Connect listing saved: name "DebtFree: Debt Payoff Tracker", subtitle,
  promotional text, description (Premium list checked against the code),
  keywords, support/marketing URLs, copyright, review notes, sign-in not
  required. Still needed: review contact phone + email (Kevin), iPhone
  screenshots, IAP review screenshot, build 2 from K-Mac.

- **2026-12-08** — v1.80.2: on phones the example's floating "Start with my
  numbers" button sat under the bottom bar. A tap on its left third hit the
  bar's + (which in the example also starts the form, logged as via fab); a tap
  on its words or right side opened What If or Wins in the example. Cause: the base `.fab-log` rule (bottom 20px) comes later in the page
  than the phone rule (bottom 86px) and won on equal weight; true since v1.74.0
  (Nov 18). The phone rule is now `body .fab-log`. The banner's own Start
  button was never covered, so people could still start from there. Found while
  breaking down `first_debt_exit` for Nov 30 to Dec 8 (GA4, 13 events, 5
  users): every exit was on the example or on the untouched empty form, none
  while typing or on an error; one Play user (Galaxy Z Fold4, folded 344px
  wide) opened the form from the floating button on day one and came back three
  times without typing. `time_band`, `focused` and `fields_filled` are still not
  registered as custom dimensions, so whether the keyboard opened is unknown.
  New `test-fab-above-bar.js` (13): 344 and 384px Play phones, button above the
  bar and every tap point reaches it, tap leaves the example; desktop keeps 20px.
  Calculators and the calc engine not rebuilt (still 1.78.2, as on main).

- **2026-12-04** — v1.80.1: the iPhone Home Screen bar floated ~130pt high
  after Kevin logged his lease payment (quick log, typed, saved, closed).
  Reproduced: v1.79.1 trusted `visualViewport.height` whenever the 100lvh
  probe read the full screen, and after the keyboard closes iOS keeps the
  visual viewport short for a while (fed lvh 844 / view 657 on a 790 app, the
  1.80.0 bar ended at 657, ~130pt high, matching his screenshot). So v1.79.1
  caused this one. Fix by rule, not by reading: the app's height is set by the
  screen's shape. Portrait below the status bar (`status-bar-style: black`):
  long side minus 15-80pt; with a top safe-area inset (drawn under the status
  bar): the long side; landscape: the short side. `fits()` keeps only readings
  in that range (lvh, innerHeight, clientHeight, visualViewport) and the tallest
  fitting one this session per width wins (`good[k]`), so stale-short and
  full-screen readings are both ignored; with none yet, the v1.78.3 rule. The
  feedback email's screen line adds the top inset. `test-bnav-pin.js` rewritten
  (31): every wrong reading seen so far, 300 random mixes, nine real sheets
  (quick log + save, edit, add, due days, later, paid as planned, What If, app
  lock) opened, typed in and closed while heights are wrong, small-phone
  landscape, under-status-bar layout, Safari tab and Android untouched.
  Assumes iPhone status bars stay within 15-80pt (20-62pt today).

- **2026-12-01 (night)** — v1.80.0: California age signal (AB 1043). New `android/`
  wrapper (same package, minSdk 24 instead of 23, versionCode 100, versionName
  2.0.0) asks Play Age Signals (0.0.6, beta) for an age range where Play says a
  law requires it; the web app shows under-18 accounts a closable note and
  switches GA4 off for them. Age never leaves the phone and the library
  collects no data (Google), so Play Data safety is unchanged by this. Needs a
  signed bundle uploaded by Dec 15 to be live for Jan 1. Not built or tested
  on a real phone by Claude (Android tools are blocked in its sandbox; GitHub
  Actions compiles it).

- **2026-12-01 (evening)** — v1.79.1: Kevin's iPhone Home Screen app opened
  1.79.0 with the bottom bar ~60-70pt below the screen (a status bar's height),
  so the v1.78.3 100lvh probe can also read too tall. Not reproducible off the
  device; best reading: lvh reported the full screen (status bar included)
  while the app's view sits below the status bar (`status-bar-style: black`).
  `_pinBottomBar` now treats a probe reading of the full screen height in
  portrait as wrong and uses `visualViewport.height` (not while typing); any
  shorter probe reading still wins, so the v1.71.1 stale-short case is
  unchanged. A bar under 30px tall (hidden or not laid out) isn't placed; also
  re-placed on `load`. Each placement logs its numbers (`_pinBottomBar.log`,
  last 12, numbers only), and `bottomBarInfo()` adds them to the Settings
  feedback email in the Home Screen app, so if it happens again Kevin can tap
  Send feedback and the email says what the phone measured.
  `test-bnav-pin.js` (16) now models the status-bar layout (view 790 / screen
  844); the full-screen-lvh case fails on 1.79.0 and passes now.

- **2026-12-01** — v1.79.0 "0% promos paid off in time". Kevin's case:
  Optimize my lump sums split a December bonus so a 0% card still owed a balance when the rate rose, because that split was
  a few dollars cheaper in total interest. Kevin's rule: Optimized and the lump
  optimizer may spend up to `PROMO_GUARD_MAX` ($100) more total interest so
  every 0% promo clears by `promoSwitchIndex(promoEnd)`; deferred-interest
  promos (new debt field `deferredInterest`, Add/Edit checkbox, ticked by Fill
  from statement) must clear whatever it costs when the money allows; on for
  everyone, switch `#promo-rule-toggle` on the Strategy card
  (`debtfree_promo_guard`, device-local, not in backups or sync).
  `computeOptimizedOrder` and `optimizeLumpAllocation` offer every candidate to
  `_promoTracker` and choose with `_promoPick` (`mode`: none / cleared /
  too_costly / not_possible / off); the lump search adds
  `_clearPromosWithLumps` (tops up a promo on lump dates before its end). Banner
  gets a "could clear a 0% promo in time" kind (`lumpChangeKind`). Both debt
  views show "about $X left when 0% ends" from `promoOutlook()`. On Kevin's
  data the 0% card now clears in time for a few dollars more. Event
  `promo_rule`. Tests: `tools/test-promo-rule.js` (29). Known trade-off: with
  the $100 allowance, Optimized can cost a little more than Avalanche when
  Avalanche leaves a promo owing (3 of the 60 random portfolios in
  `test-avalanche.js`, $18-$59); its card then reads "+$X vs lowest · pays off
  0% promos in time", and the test now allows exactly that. The monthly-extra
  sweep still finds no case where more money costs more.

- **2026-11-29** — v1.78.2: `first_debt_exit`. GA4 (platform=play, Nov
  7-29): of 5 outside Play users, 3 saved a first debt (Slidell, North East,
  SM-A166U within a minute), 1 never left the example (Charlotte), and 1
  (Philadelphia, SM-G996U, Nov 20 00:42 ET, v1.75.0) logged `demo_dismissed`
  and then nothing: no `add_debt_started`, no `add_debt_error`. A Galaxy S21+
  sized Chrome run (Playwright, Android UA, `?source=twa`) of v1.75.0 and
  v1.78.1 found no break: form opens on step 1, balance focused, a typed
  balance and APR save and move to step 2 with `debt_added` and `setup_step`.
  Not checked on a real Samsung phone. Silence couldn't say why, so the app
  now sends one `first_debt_exit` on `visibilitychange` hidden / `pagehide`
  while no debt exists (`sendFirstDebtExit()`, `_firstDebtExitStage()`;
  `_firstFormAt` set in `startMyNumbers()`), as a beacon. `via` carries the
  stage so it reads without a new GA4 dimension; `time_band`, `focused`,
  `fields_filled` need registering to read (Kevin, GA admin, optional). No new
  kind of data (app interactions, as other events), so Play Data safety is
  unchanged. Tests: `tools/test-first-debt-exit.js` (20). Calculators rebuilt
  (assets v1.78.2) and engine regenerated for the version.

- **2026-11-28** — v1.78.1: the Play review prompt had never fired (0
  `review_prompt` shown in three weeks; ~6 active devices), and ratings gate
  Google's featuring forms (Apps Innovation Corner needs 4.0+, Featuring
  Nomination 3.0+). Now: opened on 2+ days and 1+ payment on record (autopay
  rows count); asked after a logged payment, after closing a win
  (`closeCelebrate(true)` from Done) or after closing the monthly recap / year
  in review (`closeRecap`, not when it closes to share). "Not now" waits 30
  days; still 3 asks max, no pre-question, no reward. Tests:
  `test-review-prompt.js` (22). Same day, backlog D7: four comparison pages
  under `/compare/` (hub, Undebt.it alternative, Debt Payoff Planner
  alternative, debt payoff without a bank login), built by
  `tools/build-compare.js` with facts from each product's own site or store
  listing, checked Nov 28 (sources listed in the file), each page saying where
  the other product is stronger. Footer link "Compare apps" on calculator pages,
  "Compare debt apps" on the homepage; sitemap lists them (written by
  build-calculators). Calculators rebuilt (assets v1.78.1) and engine
  regenerated. Kevin: submit the sitemap and request indexing for the four
  `/compare/` pages in Search Console. Same day: new Play full description
  (debt snowball / avalanche / payoff calculator / credit card payoff / 0% APR
  keywords; autopay, reminders, twice a month) sent for Google review; watch
  Play search installs on the Traction board.

- **2026-11-22** — v1.78.0 "An App Store version?" (iOS feasibility, Kevin's
  go-ahead). GA: 39% of website visitors are on iPhone (12 of 31, Nov 15-21).
  iPhone/iPad visitors (website only, never the Play app) now see one question
  on the dashboard once first setup is over (`#ios-app-ask`, `renderIosAsk()`,
  `answerIosAsk()`): "Would you use DebtFree from the App Store?" Yes / No
  thanks / ×. The homepage Home Screen guide (`#ios-guide`) adds "I'd use an
  App Store version" (`[data-ig-ask]`). Both share `debtfree_ios_ask`, so a
  device answers once. Events `ios_app_ask_shown`, `ios_app_interest`; counts
  only, nothing else collected. Measure: `ios_app_interest` answer=yes users vs
  `ios_app_ask_shown` users. Same day: the Traction board's iOS bar now counts
  all Play installs since launch (Kevin), split store / direct / website, and
  the daily report records Play-vs-web engagement (GA `platform` user
  property via Supermetrics). Tests: `tools/test-ios-ask.js` (23, needs 8911).

- **2026-11-21 (night)** — v1.77.0 "Fill in a debt from your statement"
  (backlog B3, Kevin's go-ahead after 9 statements, 71/71 fields). Add a Debt
  (regular and setup step 1) shows "Have a statement? Fill from statement"
  (`#scan-cta`). The sheet (`#scan-sheet`) gives four numbered steps (open the
  statement itself, screenshot the balance page and the APR page, pick up to 4,
  check every number), the privacy line and a link to the user guide's new
  "Fill from a statement" section (`user-guide.html#fill-from-statement`, plus
  a troubleshooting card). `openScan()` starts loading Tesseract and the reader
  (`/app/scan/…`, `SCAN_READER_V` = 7, bump with the test page's `?v=`);
  `runScan()` scales and reads each screenshot with a progress bar;
  `scanApply()` only fills the form: name (lender → logo and type guesses),
  type, balance, minimum, due day, credit limit (cards), APR, promo (0% until
  the end date on the whole balance, APR after = purchase APR, transfer fee
  left empty since the fee is in the statement balance). Mortgage minimum =
  amount due − escrow. Deferred-interest promos filled as 0% with a note that
  the plan doesn't include a charge-back. Leases and bills: nothing filled,
  explained. Filled fields get a blue outline (`.scan-filled`, cleared on edit),
  `#scan-banner` lists notes and anything not found, More details opens, and
  nothing is saved until the person saves (`scanFormSaved()` from the add
  reset clears marks). Privacy policy section added. Play Data safety:
  unchanged (images never leave the device; new events are counts). Tests:
  `tools/test-scan-app.js` (18, made-up statements drawn in the browser),
  `tools/test-scan.js` (27).

- **2026-11-21 (evening)** — Statement reader test (backlog B3; no app
  release). Kevin's 8 screenshots (Discover and Bank of America card
  statements, 2 pages each; Synchrony/Sleep Number, 2 pages; car
  lease; Xfinity bill) were read in this session only and not kept. In the
  browser with the self-hosted OCR every checked field came out right: balance,
  minimum or amount due, due date, purchase APR, credit limit, the BofA 0%
  balance-transfer promo and its end date, the Synchrony deferred-interest
  promo, lease payments made. Rules that got it there, all generic: rows built
  from word positions across the whole page; label then value to the right, or
  directly below for column layouts; every copy of a label votes (the payment
  coupon repeats the key numbers); repair of OCR's misread thousands mark and
  dropped decimal point; screenshots scaled up to ~2,400 px before reading; a
  date it can't read is left blank. 4–10 s per statement on a desktop CPU.
  Tuned on these statements, so other lenders are untested. Findings for the
  real feature: card APRs sit on the interest page, so it needs several
  screenshots per debt; a lease and a cable bill have no balance (they belong
  in Bills, which is Premium); the app has no model for deferred interest
  (Synchrony "no interest if paid in full"), which the reader can detect.
  Test page `/app/scan-test.html` for Kevin's iPhone: pick screenshots, mark
  each field right or wrong, Copy results (marks and timing only).
  Same evening, Kevin's first iPhone run (a USAA American Express card):
  balance read as $0 and APR missed. Causes: "New Balance Transfers +$0.00"
  counted as a New Balance line; "Regular Purchases (v)" not seen as the
  purchase row; the title bar's "American Express" beat USAA. Fixed (a label
  must be followed by its value, a month name or the next header label;
  "Regular/Standard Purchases" accepted; the lender named most often wins).
  All 6 statements now 45/45 in the browser. The page loads the reader with
  `?v=`, because the service worker serves scripts cache-first: bump it with
  every reader change.
  Later: Kevin's iPhone runs on Citi Double Cash and Chase Amazon Prime Visa
  (first statements from banks the rules were not written on). Citi: APR,
  promo and statement date missed, limit read as the cash-advance line.
  Chase: typed as a loan (no "Credit Line" wording). Fixes, all generic: a
  value slightly off its label's line still counts; the below-lookup skips
  lines the label excludes ("Includes ... cash"); "Standard Purch" is the
  purchase row; a promo's end date can sit on the next line ("... Rate Expires
  MM/DD/YY"); "Credit Access Line" and the card-only "Minimum Payment Warning"
  mark a card; statement date from "Billing Period", "Opening/Closing Date" or
  "New balance as of" (last date). 8 statements, 63/63 fields in the browser.
  Reader now `?v=3`. Record so far: each new bank needed 1–3 rule fixes.
  Then a mortgage (a small savings bank): lender, type and balance missed
  (amount due, due date, rate, statement date right). Added: type `mortgage`
  (and `student` by servicer names); loan balances from "Outstanding/Unpaid/
  Current Principal (Balance)"; `escrow`, the taxes-and-insurance part of the
  amount due (the "(Taxes/Insurance)" line first, never the escrow account
  balance), so the real feature can use principal + interest as the payment;
  lenders not on the list from "<Name> Savings Bank / Bank / Credit Union /
  ..." including a logo split over two lines, minus payment-slip words
  ("RETURN TO:"). 9 statements, 71/71 in the browser; reader `?v=7`.

- **2026-11-21 (later)** — Spanish demand test (backlog D9; no app release).
  New `/es/` homepage (quick calculator, what the app does, FAQ) and three
  calculators: `calculadora-pago-de-deudas` (twin of debt-payoff-calculator),
  `calculadora-bola-de-nieve` (debt-snowball-calculator),
  `calculadora-tarjeta-de-credito` (credit-card-payoff-calculator). Built by
  `tools/build-es.js`; `es/assets/es.js` uses the same engine, so numbers match
  the English pages and the app. Every page says the app is in English for
  now; the hand-off button says "(en inglés)" and imports the debts as on the
  English calculators. "Sí, la quiero en español" sends `es_interest` (the
  signal for translating the app); nothing else is collected. hreflang both
  ways (English twins get it from `ES` in `tools/build-calculators.js`, the
  homepage by hand), sitemap lists the four pages (written by
  build-calculators), homepage footer links "En español". No Gumroad link;
  the $24 mention is `web-only`. Rebuilding the calculators also moved every
  page's asset version to 1.76.0 and its date to Nov 21. Spanish copy was
  written by Claude and has not been read by a native speaker. Kevin: submit
  the sitemap and request indexing for `/es/` in Search Console. Decide after
  ~6–8 weeks of search data: Spanish search arrivals, `es_interest` taps.

- **2026-11-21** — Homepage (backlog D1, D3, F4; no app release). **D1** hero
  calculator under the headline (`#hero-calc`): total debt, average APR,
  monthly payment → debt-free month, payments, interest, and what $100 more a
  month changes. Runs `DFEngine.run` from `/calculators/assets/engine.js` (same
  math as the app), on the device; no hand-off into the app (a single combined
  balance would fight first setup). Headline capped at 4.4rem so the answer
  is above the fold on laptops. **D3** smart download button
  (`data-smart-cta` on the hero, final and sticky buttons): Android browsers
  (not the Play app) get "Get the free app on Google Play" (utm campaigns
  `home_hero_button`, `home_final_button`, `home_sticky`, sends
  `play_badge_click`), with "or use it in your browser" and the duplicate
  badges hidden; iPhone/iPad get "Get the free app", which opens the Home
  Screen guide (`#ios-guide`): open the app page, Share, Add to Home Screen,
  set up inside the Home Screen app. Inside Instagram/TikTok/Facebook it
  first says to open Safari (`x-safari-https://` link plus Copy the link to
  `/?ios_install=1`, which reopens the guide in Safari). Desktop and the Play
  app unchanged. **F4** hero no longer fades in. New events `home_calc_used`,
  `ios_guide_open`, `ios_guide_safari`, `ios_guide_copy`. Measure: on iPhone,
  `ios_guide_open` → `home_to_app` (`cta_location` ios-guide) and Home Screen
  launches; on Android, `play_badge_click` by location and Play "Third-party
  referrals".

- **2026-11-21** — v1.76.0 "Premium, easier to find". GA4 (platform=play,
  Nov 10-20): outside Play users had a working buy button but none opened
  Settings, the only place it lived; zero `play_purchase_start`. The
  dashboard now shows a Premium offer card (`#premium-offer`, under the stat
  strip) in the Play app only: once first setup is over (finished, or left
  and come back), only while Play's buy button works, never in the example,
  never for Premium users. Its button runs the same `buyOnPlay()` as
  Settings, with Play's own price; Not now or × hides it for good
  (`debtfree_play_offer`) with a toast that Premium is in Settings. No
  Gumroad link or price in it. New events `premium_offer_shown`,
  `premium_offer_dismiss`; `play_purchase_*` gain `via` (`offer`,
  `settings`, already a GA4 custom dimension). No new data collected, so the
  Play Data safety form is unchanged. Test: `node tools/test-premium-offer.js`.

- **2026-11-18** — v1.74.0 "A new look" (Highlighter identity, chosen by
  Kevin 2026-11-17; options and values in the project note
  `theme-directions-2026-11-17`). Graphite and paper; `--hl` #f5d000 is the
  fill for progress, the ring, primary buttons and the + (text on it
  `--on-hl` #1c1e21); `--accent` is the text/border accent (yellow on dark,
  graphite on light: yellow is never text on light). Signals: `--good`
  (#1e6b47 / #6dbb8a) for good news (interest saved, paid off), `--accent4`
  blue (#2d5ca6 / #86aef0) for a heads-up (interest/mo, $/day, credit used,
  promo ending), `--accent3` red only for problems. Debt types: `--t-cc`
  etc. (T3 Ink pack), read by `.debt-type-*` bands, badges and `typeColor()`
  (replaced `TYPE_GLOW`). Atkinson Hyperlegible everywhere (all three font
  tokens). Removed: grain overlay, lender colour washes (`debtGlowStyle`
  returns transparent), glows, red-to-green bars (single `--hl` fill; credit
  used is blue), uppercase spaced labels (sentence case), the pulsing header
  dot (now the app icon). Total Owed in text colour. Share card draws the icon
  (`drawAppIcon`). New icon K1 (today's frame, bars and arrow; yellow arrow on
  graphite) in `assets/icons` (maskable mark at 80%, a heavier small version
  for 32 px) and `assets/logo`; manifest and theme-color #1c1d20 / #f1f2f0.
  Site: homepage, calculators (`calc.css`, rebuilt), user guide, install page,
  thank-you page and `og-card.png` restyled; homepage screens and all three
  videos re-made (`tools/play-store/film.js`, new `film-setup.js`). New Play
  screenshots (8), feature graphic and store icon in `tools/play-store/`,
  sent for Google review Nov 18 (AI declaration: don't label). Gumroad cover
  and thumbnail replaced the same day (`tools/gumroad/`). **Play launcher
  icon** on phones changes only with a new Play release (rebuild in
  PWABuilder, Kevin signs).

- **2026-11-19** — v1.75.0 "Reminders, sooner". GA4 (platform=play): the
  three outside Play users (Nov 9, 10, 15) each added one debt and none turned
  on reminders. Two came before notifications existed; the third reached setup
  step 2 (monthly plan) and left before step 3, the only place reminders were
  offered. One came back on their own 10 days later. Step 2 now shows a
  reminders offer under the debt-free date (`#ss2-remind`, `setupOpenEarly()`,
  `setupPushOnEarly()`): due day + Autopay per debt (same rows as step 3 via
  `_ssDueRows()`), then "Remind me before payments" (needs a due day). Shown
  only where push can be turned on right there (`_ssEarlyOk()`: not an iPhone
  Safari tab, not denied, service not known down); otherwise hidden and step 3
  keeps every fallback. Due days typed there are kept on Back, Next or Skip
  (`setupSaveExtra()` reads `#ss2-due` via `_ssReadDue()`), and step 3 opens
  with them filled in and "Notifications are on" if turned on. `push_on` gains
  `via` (`setup_plan`, `setup_reminders`, `sheet`); register `via` as a GA4
  custom dimension to split them (Kevin, GA admin). Measure: share of new Play
  users with `push_on`, then returns around their first due date.

- **2026-11-17** — Play listing: phone screenshots 2 and 4 replaced. "Set
  up in under a minute" (setup step 2, debt-free date) and "Autopay logs
  itself" (setup step 3) took the places of "Count every win" and "Due dates
  on a calendar". Sent for Google review the same evening; AI asset
  declaration: don't label (real app captures). Sources in
  `tools/play-store/` (commit f80fec9).

- **2026-11-16** — v1.73.1: the hero label (`#hero-label`) reads "Owed in
  Your Plan" when any debt with a balance is excluded, else "Total Owed"
  (Kevin: with an exclusion it isn't the total). The subline drops "in your
  plan" since the label says it. Marketing assets show the example screen,
  which excludes nothing, so they still read "Total Owed". Kevin also asked
  how other tools treat a car lease: no consensus (budgeting tools file it as
  a bill, net-worth tools as a 0% loan); decided not to build lease-specific
  handling. Excluded + the hero line covers it; a lease can also go in Bills.

- **2026-11-15** — v1.73.0 "Total Owed matches your plan". Kevin added a
  car lease marked "not in payoff plan" and it still counted in Total Owed
  while the Freedom Date beside it left it out (deliberate since v1.10.3,
  when excluded meant a mortgage). Now `inPlan(d)` / `payInPlan(p)` scope
  `totalBalance`, `totalOriginal`, `transferredTotal`, `totalPaid`,
  `monthlyInterest` (via `_monthlyInterestOf`), so the hero total, ring, bar,
  by-account split, account count, progress %, Wins figures, `owedAsOf` and
  `recapData`, share cards, the What-If lump slider max and the debt-free
  modal count all describe the plan. `debtfree` milestone = plan cleared.
  `#hero-excluded` under the total: "+$X not in your plan · name (or N
  accounts) · $Y/mo interest". `_msSeedProgress()` notes b.pct / debtfree
  wins quietly (no log date) once per device (`debtfree_plan_scope`) and when
  `saveEditDebt` moves a debt in or out of the plan. Debt list count and
  "eliminated" counts unchanged. User guide's Total Owed card updated.
  Tests: `tools/test-plan-scope.js` (25).

- **2026-11-14 (night)** — v1.72.1: the "What's next?" guide asked "Enter
  what you plan to pay each month" straight after first setup, because the
  setup flow's monthly step (`#ss-amt`) never called `guideMark('plan')`.
  Now `setupGo(3)` (Next or Skip from step 2) and `setupFinish()` mark it.
  Test added to `test-add-flow.js` (56). Homepage: the demo section now
  leads with `assets/videos/setup-demo.mp4` (silent, captioned, real-time
  first setup with an on-screen timer: 0:44; recorded with a CDP screencast
  at 780x1560 from a 390px layout, notifications permission stubbed since
  headless can't grant it), heading "built in under a minute", hero link
  "Watch setup, start to finish". The 38s feature tour moved below the
  screenshots under "Then, every month." Kevin timed a real setup on a new
  iPhone at under a minute.

- **2026-11-14 (evening)** — v1.72.0 "Setup in one flow". Kevin's testers
  found setup much easier; ask was one uninterrupted flow: debts, monthly
  extra, notifications, plan. First setup (`_inFirstSetup()`: no
  `debtfree_setup_finish = done` and no debts, or the example showing) now
  runs as three steps inside the Add a Debt card (`#setup-s1/2/3`,
  `#setup-steps`, `setupGo(n)`): no preview, no finish popup, no tab change,
  milestone cards held until See my plan. Step 2: Extra / Total switch,
  +$50/+$100/+$250/+$500 chips, minimums + extra = total line, live date and
  "sooner than minimums only"; the plan starts at minimums only
  (`_setupStartPlan()`), Skip keeps it there. Step 3: due day + Autopay per
  debt, then notifications (`enablePush`) or, without support, calendar. iPhone
  Safari: Home Screen storage is separate, so step 3 shows Copy my setup
  (`DEBTFREE-SETUP:` + base64 of `buildBackupPayload()` on the clipboard),
  Share > Add to Home Screen, then Paste my setup in the app (`setupPaste()`
  on the example banner and in step 1; clears the clipboard; lands on step 3).
  The Safari install banner hides during first setup and, with debts saved,
  gets a Copy button. Old `#finish-sheet` retired (`_shouldFinishSetup()`
  returns false). Info toasts no longer carry a do-nothing Undo
  (`_infoToast`). Events `setup_step`, `setup_copy`, `setup_paste`;
  `setup_finish_done` gains `autopay`. Tests: `test-add-flow.js` (rewritten
  for the steps, 55), `test-setup-iphone.js` (14).
- **2026-11-14 (later)** — v1.71.1: the iPhone Home Screen app still showed
  the bottom bar floating after saving a sheet (and bobbing while scrolling),
  despite v1.69.1's scroll nudge. `_pinBottomBar()` (iOS standalone only,
  `html.bnav-pin`): the bar is placed with `top` = tallest viewport height seen
  for the current width minus the bar, so a stale, shorter viewport can't lift
  it; hidden (`.bnav-hide`) while the keyboard is up. Safari tabs and Android
  keep `bottom:0`. Tests: `tools/test-bnav-pin.js`. Needs confirming on
  Kevin's iPhone.
- **2026-11-14** — v1.71.0 "Autopay and one-tap logging". Kevin ruled out
  bank linking for good (cost, regulation, day-job conflict; no LLC). Feedback
  from friends and family: setup and logging feel like a lot. Debt fields
  `autopay`, `autopaySince` (ISO day it was turned on; nothing earlier is
  logged), `autopayAmount` (null = current minimum). `processAutopay()` runs at
  boot, on the daily tick and on a new-day return: one payment per due day
  (half each on split days), id from `_apPayId(debtId, date)` so synced devices
  make the same row, done days in `debtfree_autopay_done` so Undo or a deletion
  is never redone, skipped if a payment of about that amount was logged within
  5 days or the month is skipped. Toast with Undo. This Month shows autopay
  still to come as handled (`autopayLeftThisMonth()`), only the plan's extra
  is asked for. Payment check `#due-check-sheet` ("Did these go out?"):
  passed/today rows with nothing logged, once per due day
  (`debtfree_due_asked`), never for a debt added on or after that day; Paid
  (dated the due day), Skip this month, It's on autopay. Autopay debts drop out
  of push reminders. sw.js: on the due day the notification opens
  `#due-check`; with one debt due, Android gets Paid / Different amount
  buttons (`#paid=<debt id>`); an open app gets the tap by postMessage. Reminder
  state now carries debt ids (numbers only, stays on the device). Free tier.
  Tests: `tools/test-autopay.js` (66). Snap a statement is next, on-device,
  after a test on a few of Kevin's own statements.
- **2026-11-13 (night, final)** — v1.70.0 "Recaps and a faster start".
  Transfer fee review done early (the Mon Nov 16 task was cancelled). Leaks
  found: the fee % was derived from `originalBalance`, which edits reset; a
  changed % recharged the fee on the fee-inclusive balance and added it on top
  (3%→5% on $3,000 added $200, not $60); promo off/on added a second fee; the
  edit modal's fee field kept the previous debt's %, so ticking promo charged
  a fee nobody typed. Fix: new debt fields `transferFeeRate` and `transferBase`
  set at creation; `transferFeeRateOf()` / `transferBaseOf()`; a rate change
  moves balance and `originalBalance` by the difference only; fee kept on record
  when promo is turned off; legacy debts get the rate estimated once on load
  (`transferFeeEstimated`, rounded to a 0.5 step within 0.05) and the first
  typed rate corrects the label without changing the dollars. Finish step
  (`#finish-sheet`, once per device, `debtfree_setup_finish`) after a new user's
  first debts: monthly amount slider with live date, due days, reminders.
  Monthly recap and year in review (`#recap-sheet`): `recordMonthSnapshot()`
  stores the plan's debt-free month, owed and % gone at the first open of each
  month (`debtfree_month_snap`, 30 kept); `owedAsOf(date)` reads the ledger;
  auto-shown once per month (`debtfree_recap_seen`) when last month has
  payments, once per year Dec 15 to Jan 31 (`debtfree_yir_seen`); Wins tab
  links; `#month-recap` / `#year-review` open them. Share cards carry no
  dollar amounts. Tests: `tools/test-transfer-fee.js`, `test-recap.js`,
  `test-add-flow.js` (finish step).
- **2026-11-13 (night, last)** — v1.69.2: promo fields in Add and Edit share
  one layout (`.promo-box` / `.promo-grid`: two columns, end date full width,
  no wrapping at 375px). Edit showed the transfer fee % as fee / fee-inclusive
  balance (3% read 2.91%); now fee / (originalBalance − transferFee). Kevin
  has seen the fee % drift on his own data; a full review of transfer-fee
  handling followed the same night in v1.70.0.
- **2026-11-13 (night, latest)** — v1.69.1: iPhone installed app left the
  bottom bar floating above the screen edge after the keyboard closed (seen
  after entering the app-lock PIN). `_fixAfterKeyboard()` nudges the scroll by
  1px and back 320 ms after any input loses focus, the visual viewport grows by
  80px+, or the lock screen hides. Add a Debt: "optional" removed from each
  field inside More details; the summary says "All optional" once.
- **2026-11-13 (night, later)** — Website and guide refresh (commit 6fb0685):
  phone-frame hero loop and 38s demo (`assets/videos/app-hero.mp4`,
  `app-demo.mp4`, filmed with `tools/play-store/film.js`), the 8 Play screenshots
  as WebP in `assets/screens/`, 12 feature cards, 4 payoff orders, overclaim and
  "open the file" copy removed, two FAQs; user guide rewritten for v1.68.
  v1.69.0 "Faster setup": the add form shows name, balance, APR and minimum;
  type, lender, due days, limit and promo sit in `<details id="add-more">`.
  "Save & add another debt" (`addDebtAndAnother()`) saves without the preview,
  clears the form and shows `#add-session` (count, names, debt-free date so
  far); "Save & see my plan" (`addDebtFinish()`) keeps the preview for a single
  debt and ends a session on an empty form. Milestone cards are held during a
  session (`_addSessionDefer`) and shown at the end. Type is guessed from the
  name or lender group until the user picks one (`guessDebtType()`). A blank
  minimum sets `minEstimated` and both debt views show "min (est.)". Events
  `add_another`, `add_session_done`. Tests: `tools/test-add-flow.js`.
- **2026-11-13 (late night)** — v1.68.0: phone notifications. New Worker
  `tools/reminders-worker/worker.mjs` (debtfree-reminders.debtfreedashboard.workers.dev):
  KV `SUBS`, an hourly cron, and a VAPID key it makes itself on first use and keeps in KV
  (no secrets to paste). It sends an empty push. `sw.js` writes the text from
  the `debtfree-reminder-state` cache that the app keeps on the device (names
  and minimums only if the user ticks "show account names"). That cache is
  exempt from the version cleanup. Cadence: before each payment (1/3/7 days and
  on the day, plus the 1st), every Monday, or the 1st, all at 9 AM local time.
  The app re-sends due days quietly when they change (`syncPush()` in
  `render()`). The sheet only offers the button once the service answers
  `/push/key`. iPhone needs the Home Screen app. Privacy policy updated. **Play
  Data safety needs updating** (push token = device ID; due days = other
  financial info, optional, not shared). Bottom bar: `.bnav::after` fills
  below the bar so iPhone Safari's toolbar lift no longer shows content
  underneath. Tests: `tools/test-push.js`.
- **2026-11-13 (late night)** — v1.67.0. Phones (≤700px) get a bottom tab
  bar (`.bnav`): Home, Strategy, +, What If, Wins. Settings becomes a header
  gear (`.hdr-gear`). The top tab row and the floating button are hidden there,
  except the floating button stays during the example (`body.is-demo`). The
  centre + (`bnavPlus()`) follows the floating button's rules on the example or
  with no debts; otherwise it opens a sheet (log / paid as planned / add). The
  brand suffix "Dashboard" hides at ≤440px to make room. This Month gets a
  Calendar view (`tmCalendarItems()`, `debtfree_tm_view`). App lock
  (`debtfree_applock`): a salted SHA-256 PIN plus an optional WebAuthn platform
  passkey checked locally (no server). An early inline script adds
  `html.app-locked` before first paint. It locks again after the chosen time
  away (0/1/5 min). Forgot PIN removes the lock after a 60 s wait, so no one is
  ever locked out of their data. Copy says it's a screen lock, not
  encryption. Tests: `tools/test-applock.js` (runs on the 8911 server and uses
  a CDP virtual authenticator).
- **2026-11-13 (night)** — v1.65.1: iPhone calendar reminders. A data-URL
  .ics does nothing in an installed iPhone web app, so iPhone now links to
  static files in `reminders/` (`tools/make-reminders.js`: card/loan/mortgage
  x day 1-31 x 1/3/7-day alert, plus `checkin.ics`; general titles, no personal
  data). The service worker skips `/reminders/`. The "added" flag moved to
  `debtfree_cal_export2` to reset false marks. v1.66.0: the three ministats
  moved directly under Total Owed (Kevin). A plan check in This Month
  (`planCheckItems()`: promo ending within 60 days, this month's plan amount
  under this month's interest, card at 90%+ of its limit; max 3, neutral
  wording). Statement check-in in the row sheet (`applyStatement()`) records
  one adjustment dated the statement day, after adding back payments,
  accruals and adjustments dated after it.
- **2026-11-13 (evening)** — Homepage testimonials removed (they were placeholder
  copy written at launch, not customer quotes; never add invented reviews). v1.65.0
  "This Month": Coming Up became the monthly routine and moved above the
  Focus card. A ring shows what's logged against the plan for the month
  (`thisMonthModel()`, built on `stillPlannedThisMonth(true)` and
  `upcomingDues()`). "Paid as planned" logs every remaining plan amount
  through `logPaymentCore()`, with one Undo. Swipe right logs a row; swipe left
  opens Later, which schedules a pending payment or skips the month.
  Skips are local only (`debtfree_due_skips`) and do not sync. Rows show the
  plan amount, not just the minimum. Calendar reminders: an .ics file (data URL
  on iOS) or per-event Google Calendar links on Android, private by default, with
  a check-in on the 1st. Nothing leaves the device. Tests:
  `tools/test-this-month.js`; test-due/bills/setter/example-screen were updated
  for the card's new behaviour. Planned next: push and email reminders via
  the existing Cloudflare account plus Resend. Cadence options are before each
  payment (the default), weekly or monthly. The server stores only an address
  and due days.
- **2026-11-12 (late)** — v1.61.0 and v1.62.x: Option B debt cards (lender
  colour glow), Option C Total Owed hero (ring, by-lender split, red-to-green
  bar), shaded Focus box; premium row keeps its glow when tapped. `terms.html`
  added for the Play trader declaration. Six new Play screenshots (3 light, 3
  dark) plus 2 captioned. SEO pass: `llms.txt`, noindex on internal kit/pro
  pages, user-guide meta, sitemap additions. 12 indexing requests in Search
  Console (see the project note `seo-indexing-pass-2026-11-12`).
- **2026-11-13 (later)** — v1.64.0: example screen. The floating button
  says "Start with my numbers" while the example shows (it used to log a
  payment on the sample debts); the "Add due dates" invite is hidden on the
  example; inside Instagram, Facebook and TikTok the "open in your browser"
  warning waits until the visitor starts with their own numbers instead of
  greeting them on arrival. New events `demo_scrolled_half`,
  `demo_scrolled_end` and `demo_tab_view` show how far people get into the
  example. Why: none of the ~7 US web-app visitors in Nov 6–12 left the
  example, and the example offered no way out below the first screen.

- **2026-11-13** — v1.63.0 (PR #7): Google Play badge for Android browsers
  on the app's example screen and the install page (never in the Play app or
  on iPhone). The app's Gumroad buttons now also send `gumroad_click`, and
  Play badges in the app send `play_badge_click`, so the traction report's
  click counts cover the app. Why: GA4 for Nov 5–11 showed only 2 of 23 US
  visitors reached the homepage, where the buy buttons were; most opened the
  app straight from a bio or shared link, and none of the web-app visitors
  left the example screen to enter a debt.

- **2026-11-12 (later)** — v1.58.1: debts saved before issuers existed get
  one guessed from the name once (`issuer === undefined` only; an explicit
  null "Not listed" is kept). v1.59.0: 28 more logos (43 of 52) rasterised at
  build time from Wikimedia Commons to 72px WebP and embedded in `ISSUERS`
  (`img` field); monograms remain for USAA, Credit One, Bread/Comenity,
  Mission Lane, Upstart, Best Egg, MOHELA, Aidvantage, Westlake. v1.59.1:
  `.modal-overlay` scrolls when a modal is taller than the screen (Edit Debt
  Save was unreachable on phones). v1.60.0: strategy picker cards show each
  method's debt-free month and interest on the "Your plan today" basis, with
  a neutral "Lowest interest" chip (`strategyCardResults`, own optimizer memo
  so switching strategies stays fast); Add Debt now shows a preview and only
  saves on "Confirm and save" (`addDebt(true)`).
- **2026-11-12** — Process: Claude pushes straight to `main` again (see
  Shipping rules). v1.57.0 "See your progress at a glance": red-to-green
  payoff bar on every debt (cards and premium table share one helper),
  debt-type colour bands, add-debt field guide, light theme for new users
  only, theme applied before first paint. v1.58.0 "Logos and credit
  limits": new debt fields `issuer` (52-entry bundled catalog, 15 Simple
  Icons logos, brand-colour monograms for the rest; bundled so no lender
  name leaves the device) and `creditLimit` (credit cards only) with a
  credit-used bar. Next planned (Release 3): strategy cards showing the
  user's own months/interest per method, and a preview before saving a debt.
- **2026-11-10** — Calculator pages `debt-snowball-spreadsheet`,
  `debt-payoff-spreadsheet` and `debt-payoff-planner` added (PR #4), with a
  free CSV download of the payoff schedule and print, and added to
  `sitemap.xml`. GA4 `arrive_from_search` / `arrive_from_ai` added to every
  calculator page and the hub (PR #5). Kevin resubmitted the sitemap and
  requested indexing for the three pages in Search Console.
- **2026-11-10** — v1.56.0 "Pay twice a month" (PR #3): optional second payment
  day per debt (`dueDay2`); Coming Up shows half the minimum by the earlier day
  and the rest by the later one; payoff math unchanged. Confirmed live on
  Kevin's iPhone.
- **2026-11-10** — v1.55.3 and v1.55.4: the Play app explains that buying
  Premium needs Chrome; Microsoft Clarity no longer loads in the Play app
  (website unchanged). New Play short description and six captioned
  screenshots sent for Google review. Trader status declared in Play Console.
- **2026-11-08** — v1.55.1: Play billing retries; Play-build detection limited
  to our own app.
- **2026-11-07** — Android app live on Google Play ($24 Premium, same as
  Gumroad). v1.55.0: Play review prompt, any orientation. Google Play badge on
  the homepage and calculator pages.
