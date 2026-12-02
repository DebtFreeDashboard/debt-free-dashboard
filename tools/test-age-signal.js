// v1.80.0 — California age signal from the Play app (no browser needed).
// Runs the dashboard's first inline script with a fake location, history and
// sessionStorage, then the under-18 note's render code with a fake card.
//   node tools/test-age-signal.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'dashboard.html'), 'utf8');
const head = /<head>\s*<script>([\s\S]*?)<\/script>/.exec(html)[1];
const noteJs = /\/\/ v1\.80\.0 — under-18 note[\s\S]*?function hideAgeNote\(\) \{[\s\S]*?\n\}/.exec(html)[0];

let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); }

function run(search, stored) {
  const store = Object.assign({}, stored || {});
  const loc = { search, pathname: '/app/dashboard.html', hash: '#x', href: '' };
  const replaced = [];
  const ctx = {
    location: loc,
    document: { referrer: '', documentElement: { classList: { add() {} } } },
    navigator: { userAgent: 'Android' },
    sessionStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    history: { state: null, replaceState: (s, t, url) => replaced.push(url) },
    URLSearchParams,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(head, ctx);
  return { ctx, store, replaced };
}

// Adult from the Play app: kept for the launch, taken out of the address, analytics on.
let r = run('?source=twa&age=adult');
ok(r.ctx.DF_AGE === 'adult', 'adult signal kept for the launch');
ok(r.replaced[0] === '/app/dashboard.html?source=twa#x', 'age removed from the address, source=twa kept: ' + r.replaced[0]);
ok(!r.ctx['ga-disable-G-NCP56TD9BG'], 'analytics stays on for an adult');
ok(r.ctx.IS_PLAY_BUILD === true, 'still detected as the Play app');

// Minor: analytics off for the launch.
r = run('?source=twa&age=minor');
ok(r.ctx.DF_AGE === 'minor', 'minor signal kept');
ok(r.ctx['ga-disable-G-NCP56TD9BG'] === true, 'analytics switched off for a minor');
ok(r.replaced[0] === '/app/dashboard.html?source=twa#x', 'minor: age removed from the address');

// Only age in the query: no stray "?".
r = run('?age=minor');
ok(r.replaced[0] === '/app/dashboard.html#x', 'no empty query left behind: ' + r.replaced[0]);

// Anything else is ignored but still removed from the address.
r = run('?source=twa&age=17');
ok(r.ctx.DF_AGE === null, 'unknown value ignored');
ok(r.replaced[0] === '/app/dashboard.html?source=twa#x', 'unknown value removed from the address');

// No signal: nothing changes.
r = run('?source=twa');
ok(r.ctx.DF_AGE === null && r.replaced.length === 0, 'no signal, no change');

// Later page loads in the same launch keep the answer.
r = run('', { debtfree_age: 'minor' });
ok(r.ctx.DF_AGE === 'minor' && r.ctx['ga-disable-G-NCP56TD9BG'] === true, 'answer survives a reload in the same launch');

// The note: shown for a minor, hidden for an adult or unknown, closable.
function note(age) {
  const card = { hidden: true };
  const ctx = { DF_AGE: age, document: { getElementById: id => (id === 'age-note' ? card : null) } };
  vm.createContext(ctx);
  vm.runInContext(noteJs + '\nrenderAgeNote();', ctx);
  return { card, ctx };
}
let n = note('minor');
ok(n.card.hidden === false, 'note shown for a minor');
vm.runInContext('hideAgeNote();', n.ctx);
ok(n.card.hidden === true, 'note closes');
vm.runInContext('renderAgeNote();', n.ctx);
ok(n.card.hidden === true, 'stays closed for the rest of the launch');
ok(note('adult').card.hidden === true, 'no note for an adult');
ok(note(null).card.hidden === true, 'no note without a signal');

// The card exists and nothing about age is sent to analytics.
ok(/id="age-note"/.test(html), 'note card is in the page');
const ageTracked = /track(Share|Once)\([^)]*\b(age|DF_AGE)\b/.test(html) || /gtag\([^)]*DF_AGE/.test(html);
ok(!ageTracked, 'age never passed to analytics');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
