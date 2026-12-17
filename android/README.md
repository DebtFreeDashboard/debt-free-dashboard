# DebtFree Google Play app (Android wrapper)

The Play app is the website inside a Trusted Web Activity. This folder is the
small Android shell around it. Almost every change still ships by merging the
website; this folder only changes when the shell itself has to.

It was rebuilt in December 2026 (Bubblewrap template, same package
`com.mydebtdashboard.app`) so the shell can ask Google Play for an age range,
which California's Digital Age Assurance Act (AB 1043) requires from
January 1, 2027.

## What the age check does

- When the app opens, it asks Google Play whether a law requires an age check
  for this user. Only where Play says yes (California from Jan 1, 2027) does it
  ask for the age range. Everyone else sees nothing new.
- Play's answer is turned into one word, `adult` or `minor`, and passed to the
  web app in the launch address. Nothing else (no birthday, no exact age).
- The web app keeps that word for the session only, removes it from the
  address, never sends it anywhere, and turns analytics off for a minor.
- A minor sees a closable note that DebtFree is made for adults. To make it
  silent instead, set `MINOR_NOTICE = 'off'` in `app/dashboard.html`. Blocking
  minors would be a separate change.
- If Play is slow (over 2.5 seconds), unavailable, or the user declines, the
  app simply opens as before.
- You can preview the note in any browser:
  `https://mydebtdashboard.com/app/dashboard.html?age=minor`

Code: `app/src/main/java/com/mydebtdashboard/app/LauncherActivity.java`
(Android) and the `DF_AGE` / `age-note` code in `../app/dashboard.html` (web).
Tests: `node tools/test-age-signal.js` (web) and the Android unit test that
GitHub runs.

## Share to DebtFree (version 2.1.0, Dec 2026)

Screenshots shared from Photos or any other app ("Share" > DebtFree) open
Update from a statement in the app, which reads them on the phone and asks
before changing anything. How it works:

- `AndroidManifest.xml`: an intent filter for `SEND` / `SEND_MULTIPLE` with
  `image/*`, and the `METADATA_SHARE_TARGET` meta-data pointing at
  `@string/shareTarget`.
- `build.gradle`: `shareTarget` is the same target as the website's
  `manifest.json` (POST `/app/share-statement`, field `shots`, images),
  plus `?source=twa` so the page knows it is the Play app even on a fresh
  launch (no Gumroad links).
- Android Browser Helper hands the files to Chrome, Chrome POSTs them to the
  site, and `sw.js` keeps them in the phone's cache only until the app reads
  and deletes them (`stmtFromShare()` in `app/dashboard.html`).
- Needs the site's service worker, which installs on the first normal open.
  A share that opens the app fresh doesn't carry the age word (adult/minor)
  for that session; the next normal launch does.

Test after installing: open Photos, pick 1–2 statement screenshots, Share >
DebtFree. The app should open and show "From your statement" with the right
debt picked. Nothing changes until you tap Update.

## Differences from the PWABuilder build

- **Minimum Android 7** (was Android 6). Play will stop offering updates to
  Android 6 phones; they keep the app they have.
- **Version code 100**, version name 2.1.0 (2.0.0 plus Share to DebtFree; 2.0.0 was never uploaded). Play needs a higher number than
  the last bundle you uploaded. Check Play Console > Test and release >
  App bundle explorer; if the last one is 100 or more, type a bigger number
  when you run the build.
- Same package, name, icon, colours, Play Billing and notifications.

## Building a bundle for Play (Kevin)

GitHub builds it, because the Android tools can't run in Claude's sandbox.
Every pull request that touches this folder builds an unsigned copy to prove
it compiles. The copy you upload has to be signed with your **upload key**,
the `.keystore` file PWABuilder gave you (its zip also has a text file with
the alias and passwords). Claude never sees or types these.

One-time setup, in GitHub: the repo > Settings > Secrets and variables >
Actions > New repository secret. Add four:

| Secret | Value |
| --- | --- |
| `DEBTFREE_KEYSTORE_BASE64` | The keystore file as text (below) |
| `DEBTFREE_KEYSTORE_PASSWORD` | The keystore (store) password |
| `DEBTFREE_KEY_ALIAS` | The key alias |
| `DEBTFREE_KEY_PASSWORD` | The key password |

To turn the keystore file into text:

- Windows (PowerShell, in the folder with the file):
  `[Convert]::ToBase64String([IO.File]::ReadAllBytes("signing.keystore")) | Set-Clipboard`
- Mac (Terminal): `base64 -i signing.keystore | pbcopy`

Then paste into the secret. If you no longer have the upload key, Play Console
can reset it from its App integrity page.

Each release:

1. GitHub > Actions > **Android app** > Run workflow. Enter the version code.
   (This button appears once this folder is on `main`.)
2. When it finishes, download `debtfree-play-bundle-<number>` from the run
   and unzip it to get `app-release.aab`.
3. Play Console > Test and release > Internal testing > Create new release,
   upload the `.aab`, roll it out to yourself.
4. On your phone: install from the internal test link, open the app, check it
   opens full screen (no browser address bar), Premium opens Google's
   purchase sheet, and reminders still ask for permission.
5. Promote the same release to Production.

Google says updates are published as soon as possible, but a review can take
up to 7 days. The age check must be live by **January 1, 2027**, so submit as
soon as possible (the Dec 15 target was missed).

## Data safety

Nothing to change for the age check: Google says the Age Signals library
collects no data, and the age word never leaves the phone. (The two reminder
items from v1.75.0, "Device or other IDs" and "Other financial info", are a
separate open item.)
