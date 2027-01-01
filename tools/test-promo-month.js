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
  // Fixed days, so the calendar can't decide the result: mid-month, and both
  // sides of a month and year change.
  for (const now of ['2026-12-15', '2026-12-31', '2027-01-01', '2027-01-02', '2027-02-28']) {
  console.log(now);
  const t = new Date(now + 'T12:00:00');
  const ends = [-40, -20, -1, 0, 1, 20, 40].map(n => iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n)));
  for (const premium of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, serviceWorkers: 'block' });
    await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
    await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
    const debts = ends.map((e, i) => ({ id: i + 1, name: 'Promo ' + e, type: 'cc', balance: 6400, originalBalance: 6400, apr: 0, realApr: 26.99, regularApr: 26.99, minPayment: 55, hasPromo: true, promoApr: 0, promoEnd: e, postPromoApr: 26.99, includeInStrategy: true, loanType: 'revolving' }));
    await ctx.addInitScript(([d, prem]) => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
      Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d), debtfree_payments: '[]', debtfree_premium: prem ? '1' : '0' }).forEach(([k, v]) => localStorage.setItem(k, v)); }, [debts, premium]);
    const p = await ctx.newPage(); await p.clock.setFixedTime(t); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => ({
      tcs: debts.map(d => { const tc = trueCostOf(d); return { end: d.promoEnd, trap: tc.trapMonth, after: tc.perDayAfter, post: tc.postPromoApr }; }),
      warn: [...document.querySelectorAll('.truecost-strip.warn')].map(e => e.textContent),
      thisMonth: localDateStr().slice(0, 8) + '01' }));
    const tier = premium ? 'Premium' : 'free';
    ok(!errs.length, tier + ': no page errors for promos ending ' + ends[0] + ' to ' + ends[ends.length - 1] + (errs.length ? ' — ' + errs.join(' | ') : ''));
    ok(r.tcs.every(x => !(x.trap > 0) || (x.after > 0 && x.post === 26.99)), tier + ': every warning that a promo ends has the later rate and a real per-day figure');
    ok(r.warn.every(w => !/jumps to 0%/.test(w) && !/about \$0\.00\/day/.test(w) && !/NaN|null|undefined/.test(w)), tier + ': no "jumps to 0%", $0.00/day, NaN or null in any warning (' + r.warn.length + ' warnings)');
    ok(r.tcs.filter(x => x.end > r.thisMonth).every(x => x.post === 26.99), tier + ': promos ending after the 1st of this month all report the later rate, 26.99%');
    await ctx.close();
  }
  }

  // v1.90.1 — ends on the 1st = over as that month starts, everywhere.
  console.log('ends on the 1st');
  for (const tz of ['America/New_York', 'America/Los_Angeles', 'Pacific/Honolulu', 'UTC', 'Asia/Tokyo']) {
    const ctx = await b.newContext({ viewport: { width: 400, height: 900 }, serviceWorkers: 'block', timezoneId: tz });
    await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
    await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.setFixedTime(new Date('2027-01-10T20:00:00Z'));
    await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const mk = e => ({ id: 1, name: 'P', type: 'cc', balance: 6000, originalBalance: 6000, apr: 0, realApr: 24, regularApr: 24, postPromoApr: 24, promoApr: 0, hasPromo: true, promoEnd: e, minPayment: 200, includeInStrategy: true, loanType: 'revolving' });
      // Last month at 0% in the plan (idx) and in interest tracking (acc).
      const last = e => {
        const d = mk(e), sim = simulate([mk(e)], 0, 0, 'avalanche', []);
        let acc = 0; while (acc < 40 && accrualRateFor(d, new Date(2027, acc, 1)) === 0) acc++;
        return { acc, idx: promoSwitchIndex(e), label: promoLabel(e), interest: Math.round(sim.totalInterest * 100) };
      };
      return { first: last('2027-11-01'), eve: last('2027-10-31'), second: last('2027-11-02'), jan1: last('2028-01-01'), dec31: last('2027-12-31'), now1: last('2027-01-01') };
    });
    ok(!errs.length && r.first.idx === 10 && r.first.acc === 10 && r.eve.idx === 10 && r.second.idx === 11 && r.second.acc === 11, tz + ': Nov 1 stops after October in the plan and in interest tracking; Nov 2 runs through November ' + (errs[0] || ''));
    ok(r.first.interest === r.eve.interest && r.second.interest < r.first.interest && r.jan1.interest === r.dec31.interest, tz + ': a promo ending on the 1st costs the same as one ending the day before, over New Year too');
    ok(r.now1.idx === 0 && r.now1.acc === 0, tz + ': ended on the 1st of this month: over');
    ok(r.first.label === 'Nov 1, 2027' && r.eve.label === 'Oct 2027' && r.second.label === 'Nov 2027' && r.jan1.label === 'Jan 1, 2028', tz + ': labels show the real date ' + JSON.stringify([r.first.label, r.eve.label, r.second.label, r.jan1.label]));
    const tr = await p.evaluate(() => { debts = [{ id: 1, name: 'C', type: 'cc', balance: 4000, originalBalance: 4000, apr: 25, realApr: 25, regularApr: 25, minPayment: 120, includeInStrategy: true, loanType: 'revolving' }];
      const s = buildTransferScenario([{ id: 1, amount: 4000 }], 'new', 12, 3, 27); return s && { end: s.promoEnd, idx: promoSwitchIndex(s.promoEnd) }; }).catch(e => ({ err: e.message }));
    ok(tr && tr.end === '2027-12-31' && tr.idx === 12, tz + ': a 12-month transfer still gets 12 months ' + JSON.stringify(tr));
    await ctx.close();
  }
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
