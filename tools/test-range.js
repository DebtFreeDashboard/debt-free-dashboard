// v1.83.0 — likely-date range. Same answer every time for the same plan
// (seeded); never sooner than the plan's date; more money never makes the
// likely date later; minimums only gives "holds"; the line appears on its own
// after render without blocking; the sheet explains in neutral words; both
// tiers; 344px. Needs the repo served (PORT, default 8911).
const { chromium } = require('playwright');
const path = require('path');
const PORT = process.env.PORT || 8911;
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 400) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({ id: 1, name: 'Visa', balance: 6200, originalBalance: 8000, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 160 }, base),
  Object.assign({ id: 2, name: 'Car loan', balance: 11400, originalBalance: 18000, apr: 7.9, realApr: 7.9, regularApr: 7.9, minPayment: 310, type: 'auto', loanType: 'installment' }, base),
  Object.assign({ id: 3, name: 'Store card', balance: 1450, originalBalance: 2000, apr: 29.99, realApr: 29.99, regularApr: 29.99, minPayment: 45 }, base)
];
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 400, height: 860 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, extra, prem]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d),
      debtfree_payments: '[]', debtfree_lumpsums: '[]', debtfree_extra: String(extra), debtfree_strategy: 'avalanche', debtfree_premium: prem ? '1' : '0' }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [o.debts || DEBTS, o.extra == null ? 250 : o.extra, !!o.prem]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(2026, 11, 16, 10) });
  await p.goto('http://localhost:' + PORT + '/app/dashboard.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.openDueCheck = function () {}; document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; });
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);
  console.log('Engine');
  const e = await p.evaluate(() => {
    const t0 = performance.now(); const r1 = likelyRange(240); const ms = performance.now() - t0;
    const r2 = likelyRange(240);
    const sweep = [0, 50, 100, 250, 400, 600, 900].map(x => { document.getElementById('extra-payment').value = x; extraMonthly = x; recalculate(); _range.key = null; const r = likelyRange(); return [x, r.plan, r.p50, r.p90]; });
    return { r1, r2, ms, sweep, plan: getPlanSim().months };
  });
  ok(JSON.stringify(e.r1) === JSON.stringify(e.r2), 'same plan, same answer (seeded)', [e.r1, e.r2]);
  ok(e.r1.plan === e.r1.p50 || e.r1.p50 >= e.r1.plan, 'never sooner than the plan date', e.r1);
  ok(e.r1.p90 >= e.r1.p50 && e.r1.worst >= e.r1.p90 && e.r1.p90 > e.r1.plan, 'plan <= half <= 9 in 10 <= slowest; slips move a $250 extra plan', e.r1);
  ok(e.r1.stuck === 0 && e.r1.runs === 240, 'every run finished', e.r1);
  ok(e.ms < 2500, 'runs in ' + Math.round(e.ms) + ' ms on the test machine');
  const s = e.sweep;
  ok(s.every((x, i) => i === 0 || (x[1] <= s[i - 1][1] && x[3] <= s[i - 1][3])), 'more extra never makes the plan date or the likely date later', s);
  ok(s[0][3] === s[0][1], 'minimums only: nothing to slip, the likely date is the plan date', s[0]);
  console.log('Tile');
  await p.evaluate(() => { document.getElementById('extra-payment').value = 250; extraMonthly = 250; recalculate(); _range = { key: null, sim: null, out: null, job: null }; render(); });
  const t1 = await p.evaluate(() => document.getElementById('stat-range').hidden);
  await p.waitForTimeout(3000);
  let v = await p.evaluate(() => ({ h: document.getElementById('stat-range').hidden, t: document.getElementById('stat-range').textContent, a: document.getElementById('stat-range').getAttribute('aria-label'), r: likelyRange() }));
  ok(t1 === true && v.h === false, 'the line appears after render, without holding it up');
  ok(/^Very likely by [A-Z][a-z]{2} \d{4}/.test(v.t) && /Very likely debt-free by [A-Z][a-z]+ \d{4}\. How sure is this date\?/.test(v.a), 'tile reads "Very likely by …", with a full spoken label', v);
  await p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')));
  await p.click('#stat-range');
  v = await p.evaluate(() => ({ open: !document.getElementById('range-modal').classList.contains('hidden'), text: document.getElementById('range-body').textContent,
    rows: [...document.querySelectorAll('.rg-list div')].map(d => d.textContent), ev: window.__events.filter(x => x[0] === 'range_open').length }));
  ok(v.open && v.rows.length === 4 && /Every month goes to plan/.test(v.rows[0]) && /9 in 10 runs/.test(v.rows[2]), 'tap opens the explanation with four dates', v.rows);
  ok(/ran your plan 240 times/.test(v.text) && /one month in twelve/.test(v.text) && /not a promise/.test(v.text), 'it says what was assumed', v.text);
  ok(!/you should|we recommend|consider paying|try to/i.test(v.text), 'no advice wording');
  ok(v.ev === 1, 'range_open sent');
  await p.click('#range-modal .dd-actions .btn');
  ok(await p.evaluate(() => document.getElementById('range-modal').classList.contains('hidden')), 'Got it closes it');
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('Minimums only, Premium, 344px');
  ({ ctx, p, errs } = await open(b, { extra: 0, prem: true, vp: { width: 344, height: 800 } }));
  await p.waitForTimeout(2500);
  v = await p.evaluate(() => { const el = document.getElementById('stat-range'), tile = el.closest('.ministat').getBoundingClientRect(), r = el.getBoundingClientRect();
    return { h: el.hidden, t: el.textContent, fits: r.right <= tile.right + 0.5 && r.left >= tile.left - 0.5, docW: document.documentElement.scrollWidth }; });
  ok(!v.h && /Holds if a month slips/.test(v.t), 'minimums only: "Holds if a month slips"', v);
  ok(v.fits && v.docW <= 344, 'fits the narrow tile at 344px', v);
  await p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')));
  await p.click('#stat-range');
  v = await p.evaluate(() => document.getElementById('range-body').textContent);
  ok(/minimums only, so there is no extra to slip/.test(v), 'the sheet says why', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('Minimum below the interest');
  ({ ctx, p, errs } = await open(b, { extra: 450, debts: [Object.assign({ id: 9, name: 'Big card', balance: 20000, originalBalance: 20000, apr: 30, realApr: 30, regularApr: 30, minPayment: 300 }, base)] }));
  await p.waitForTimeout(2500);
  v = await p.evaluate(() => { const r = likelyRange(); return { r: { plan: r.plan, p90: isFinite(r.p90) ? r.p90 : 'inf', stuck: r.stuck }, t: document.getElementById('stat-range').textContent, h: document.getElementById('stat-range').hidden }; });
  ok(!v.h && (v.r.p90 === 'inf' ? /Needs every month/.test(v.t) : /Very likely by/.test(v.t)), 'a slip that lets interest outrun the minimum still gives an honest line', v);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); openRangeSheet(); });
  v = await p.evaluate(() => document.getElementById('range-body').innerHTML);
  ok(!/NaN|Infinity|undefined/.test(v), 'the sheet never shows NaN or Infinity', v.slice(0, 300));
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('No debts');
  ({ ctx, p, errs } = await open(b, { debts: [] }));
  v = await p.evaluate(() => document.getElementById('stat-range').hidden);
  ok(v === true, 'no debts: no line');
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
