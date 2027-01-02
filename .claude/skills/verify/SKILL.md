---
name: verify
description: Checks a DebtFree release two ways - every automated test for the website and Google Play with one pass/fail summary, and a walkthrough where Claude uses the app like a person to find confusing, hidden or broken things. Use before any push to main, when Kevin asks "is it ready?", "run the checks", "walk through it" or "verify", and after changing test data.
---

# /verify (DebtFree Dashboard, website and Google Play)

Two parts. Neither pushes, uploads or touches a signing key.

1. **The checks** (this page): does everything still do what we said it does?
2. **The walkthrough** ([WALKTHROUGH.md](WALKTHROUGH.md)): would a person understand it? Claude uses the app and looks at every screen. Required when a release changes anything people see; skip it for docs, tests and invisible fixes, and say so.

## The checks

```
node tools/verify.js
```

| Command | What it does | Time |
|---|---|---|
| `node tools/verify.js` | website, Google Play, and the newest iPhone result | about 18 min in a cloud session; seconds on Kevin's laptop |
| `node tools/verify.js web` / `play` | one platform | |
| `node tools/verify.js --fast recap autopay` | only tests whose name contains a word, plus the iPhone contract test. **Not a push gate** | 1-3 min |
| `node tools/verify.js --github` | GitHub's results instead of running the browser tests | seconds |

**Kevin's Windows laptop:** any terminal (PowerShell is fine) in the repo folder; it needs Node and git, not bash. The browser tests can't run there (they use Linux paths), so the command reads GitHub's results by itself. They count only if the files on the laptop are exactly what GitHub tested: pull first. In a cloud session the full run passes the tool's 10-minute limit, so start it in the background and read the output when it ends.

## What it checks

| Check | What it protects |
|---|---|
| no private data | this repo is public: no real backups, undeclared test data, keys or tokens |
| versions match | dashboard.html, sw.js and version.json carry one version |
| generated files | `app/dev.html` and the calculator engine match dashboard.html |
| web tests | the push gate, `tools/run-tests.sh`: every test, including `test-ios-contract.js` (what the iPhone build relies on) |
| Play app tests | Play mode, no Gumroad or outside price, age signal, Premium offer, review prompt |
| Android app | unit tests and an unsigned bundle: here if JDK 17 and the Android SDK are installed, otherwise GitHub's newest run, if `android/` hasn't changed since |
| iPhone (info) | the newest check result in `debtfree-ios/STATUS.md`, if that private repo sits beside this one. Nothing iPhone-side runs here |

## Reading the result

- A FAIL blocks the push. Fix it first; never push around it. Logs: `tools/test-results/`.
- Tell Kevin one plain line per FAIL, no code.
- `known failures:` after a PASS lists what `tools/known-failures.txt` excuses. It should be empty.
- The signed Play bundle is only ever built by the GitHub workflow.

## Adding a check

Add `tools/test-<name>.js` (exit 1 on failure); the gate picks it up. If it guards something the iPhone app relies on, leave a note in `debtfree-ios/handoffs/`.
