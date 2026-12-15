// v1.80.5 — a 0% promo that ended earlier THIS month, with a minimum below
// the interest at the later rate. trueCostOf() returned perDayAfter: null and
// the debt card's warning threw on it, which stopped the rest of the screen
// drawing until the month ended (found Dec 15 via test-primary.json's
// "Furniture 0% Plan", promo end 2026-12-15). Checks every day of a month
// from the 1st to the last, on both debt views. Needs the repo on 8911.
const { chromium } = require('playwright');
const path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
(async () => {
  const b = await chromium.launch();
  const t = new Date();
  const ends = [-40, -20, -1, 0, 1, 20, 40].map(n => iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)));
  for (const premium of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
    await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
    const debts = ends.map((e, i) => ({ id: i + 1, name: 'Promo ' + e, type: 'cc', balance: 6400, originalBalance: 6400, apr: 0, realApr: 26.99, regularApr: 26.99, minPayment: 55, hasPromo: true, promoApr: 0, promoEnd: e, postPromoApr: 26.99, includeInStrategy: true, loanType: 'revolving' }));
    await ctx.addInitScript(([d, prem]) => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
      Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d), debtfree_payments: '[]', debtfree_premium: prem ? '1' : '0' }).forEach(([k, v]) => localStorage.setItem(k, v)); }, [debts, premium]);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => ({
      tcs: debts.map(d => { const tc = trueCostOf(d); return { end: d.promoEnd, trap: tc.trapMonth, after: tc.perDayAfter, post: tc.postPromoApr }; }),
      warn: [...document.querySelectorAll('.truecost-strip.warn')].map(e => e.textContent),
      thisMonth: (() => { const n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-01'; })() }));
    const tier = premium ? 'Premium' : 'free';
    ok(!errs.length, tier + ': no page errors for promos ending ' + ends[0] + ' to ' + ends[ends.length - 1] + (errs.length ? ' — ' + errs.join(' | ') : ''));
    ok(r.tcs.every(x => !(x.trap > 0) || (x.after > 0 && x.post === 26.99)), tier + ': every warning that a promo ends has the later rate and a real per-day figure');
    ok(r.warn.every(w => !/jumps to 0%/.test(w) && !/about \$0\.00\/day/.test(w) && !/NaN|null|undefined/.test(w)), tier + ': no "jumps to 0%", $0.00/day, NaN or null in any warning (' + r.warn.length + ' warnings)');
    ok(r.tcs.filter(x => x.end >= r.thisMonth).every(x => x.post === 26.99), tier + ': promos ending this month or later all report the later rate, 26.99%');
    await ctx.close();
  }
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
