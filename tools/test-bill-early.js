// v1.88.0 — marking a bill paid for next month (Kevin, Dec 30: T-Mobile due
// Jan 10, paid from an early paycheck, nothing to tap). Checks:
//   * each month's mark is its own: 20,000 random taps, saves and month
//     changes never move the other month's mark
//   * Mark on this and next month's bills in Calendar and Paychecks, in the
//     List, on the bills card and in the Log sheet, and all of them agree
//   * totals drop, the payoff plan and debts don't move, no bills for free users
// Serves app/dashboard.html itself (DF_HTML = another file).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const HTML = fs.readFileSync(process.env.DF_HTML || path.join(__dirname, '../app/dashboard.html'), 'utf8');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 900) : ''); } };
const debt = (id, name, balance, dueDay) => ({ id, name, balance, originalBalance: balance + 500, apr: 20, realApr: 20, regularApr: 20, minPayment: 100, dueDay, includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false });
const BILL = { id: 77, name: 'T-Mobile <b>x</b>', amount: 140, dueDay: 10 };
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 400, height: 860 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route('**/*', r => { const u = r.request().url();
    if (/chart/.test(u)) return r.fulfill({ path: CHART, contentType: 'application/javascript' });
    if (/localhost:8911\/app\/dashboard\.html/.test(u)) return r.fulfill({ body: HTML, contentType: 'text/html' });
    return r.abort(); });
  await ctx.addInitScript(x => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear(); Object.entries(x).forEach(([k, v]) => localStorage.setItem(k, v)); },
    Object.assign({ debtfree_last_seen_version: '99.0.0', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_badges_seeded: '1', debtfree_yir_seen: '2026', debtfree_recap_seen: '2027-01',
      debtfree_debts: JSON.stringify([debt(1, 'Visa', 4000, 20), debt(2, 'Store', 900, 3)]), debtfree_payments: '[]', debtfree_extra: '200', debtfree_premium: o.free ? '0' : '1',
      debtfree_bills: JSON.stringify([Object.assign({}, BILL, o.bill)]), debtfree_pay: JSON.stringify({ freq: 'biweekly', anchor: '2027-01-01' }) }, o.ls || {}));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: o.now || new Date(2026, 11, 30, 18) });
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(1000);
  await p.evaluate(f => { isPremium = !f; applyPremiumState(); window.openDueCheck = () => {}; render(); const h = document.createElement('style'); h.textContent = '#recap-sheet{display:none!important}'; document.head.appendChild(h); }, !!o.free);
  return { ctx, p, errs };
}
const state = p => p.evaluate(() => ({ dec: billMarkedFor(bills[0], '2026-12'), jan: billMarkedFor(bills[0], '2027-01'), b: bills[0] }));

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b), v;

  console.log('Kevin: Dec 30, bill due Jan 10');
  await p.click('#tmv-pay'); await p.click('#tm-next');
  const jan1 = () => p.evaluate(() => { const w = tmPaychecks(1).pays.find(x => x.date.getDate() === 1); return { total: Math.round(w.total), bill: w.items.find(i => i.kind === 'bill').status }; });
  const before = await jan1(), plan0 = await p.evaluate(() => [getPlanSim().months, getPlanSim().totalInterest, totalBalance(), payments.length].join());
  ok(before.bill === 'bill' && await p.locator('#upcoming-body [data-bill="77-2027-01"]').count() === 1, 'the Jan 1 paycheck holds the bill, now with a Mark button', before);
  ok(await p.locator('#upcoming-body [data-bill^="77-2027-02"]').count() === 0, 'nothing further ahead can be marked');
  await p.click('#upcoming-body [data-bill="77-2027-01"]'); v = await state(p);
  const after = await jan1();
  ok(v.jan && !v.dec, 'January marked; December is not claimed as paid', v);
  ok(before.total - after.total === 140 && after.bill === 'done', 'the paycheck has $140 less to cover', [before, after]);
  ok(await p.evaluate(() => document.getElementById('tm-nav-name').textContent === 'January 2027' && document.activeElement.dataset.bill === '77-2027-01'), 'still on January, focus stays on the button');
  ok(await p.evaluate(() => [getPlanSim().months, getPlanSim().totalInterest, totalBalance(), payments.length].join()) === plan0, 'debts, payments and the payoff plan are untouched');
  await p.click('#tmv-cal'); await p.click('#tm-next');
  ok(await p.getAttribute('#upcoming-body [data-bill="77-2027-01"]', 'aria-pressed') === 'true', 'Calendar agrees');
  await p.click('.tmc-cell:has-text("10")'); await p.click('#upcoming-body [data-bill="77-2027-01"]'); v = await state(p);
  ok(!v.jan && !v.dec && v.b.paidThrough === null, 'tapping it again on Jan 10 undoes it, as if never marked', v);
  ok(await p.evaluate(() => /Sun, Jan 10/.test(document.getElementById('upcoming-body').innerText) && !document.querySelector('#upcoming-body b b')), 'the day stays open, the name is escaped');
  await p.click('#tm-prev'); await p.click('.tmc-cell:has-text("10")');
  ok(await p.locator('#upcoming-body [data-bill="77-2026-12"]').count() === 1, 'this month’s calendar has the button too');
  ok(!errs.length, 'no page errors', errs); await ctx.close();

  console.log('Bills card: a check for each month');
  ({ ctx, p, errs } = await open(b, { bill: { paidThrough: '2026-12' } }));
  const card = ym => p.evaluate(y => { const e = document.querySelector('#bills-list [data-bill="77-' + y + '"]'); e.click(); return document.querySelector('#bills-list [data-bill="77-' + y + '"]').textContent.trim() + '|' + document.querySelector('#bills-list [data-bill="77-' + y + '"]').getAttribute('aria-label'); }, ym);
  let t = await card('2027-01'); v = await state(p);
  ok(v.jan && v.dec && t === '✓ Jan|Unmark T-Mobile <b>x</b> as paid for January', 'marking January keeps December', [t, v]);
  await card('2026-12'); v = await state(p); ok(v.jan && !v.dec, 'December can be undone alone', v);
  await card('2026-12'); v = await state(p); ok(v.jan && v.dec && !('paidPrev' in v.b), 'and marked again', v);
  await card('2027-01'); v = await state(p); ok(!v.jan && v.dec, 'January undone, December still marked', v);
  await ctx.close();
  ({ ctx, p, errs } = await open(b, { bill: { paidThrough: '2026-11' } }));
  await card('2027-01'); v = await p.evaluate(() => upcomingDues().filter(r => r.kind === 'bill').map(r => r.status + ' ' + r.markYm)[0]); const s1 = await state(p);
  ok(v === 'passed 2026-12' && s1.jan && !s1.dec, 'December open on a bill marked by hand: still shown after January is marked', [v, s1]);
  await p.reload(); await p.waitForTimeout(800); const s2 = await state(p); ok(s2.jan && !s2.dec, 'survives a reload', s2);
  const rt = await p.evaluate(() => { const x = JSON.parse(JSON.stringify(buildBackupPayload())); bills.length = 0; applyBackupPayload(x); return [billMarkedFor(bills[0], '2026-12'), billMarkedFor(bills[0], '2027-01')]; });
  ok(rt.join() === 'false,true', 'and a backup', rt);
  await card('2027-01'); v = await state(p); ok(v.b.paidThrough === '2026-11', 'undoing January goes back to November', v);
  ok(!errs.length, 'no page errors', errs);

  console.log('Every order of taps');
  const bad = await p.evaluate(() => { const bad = []; let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
    const S = save, R = render; window.save = () => {}; window.render = () => {}; save = () => {}; render = () => {};
    const RD = Date; let ym = [2026, 11];
    const setNow = () => { const t = new RD(ym[0], ym[1], 1 + rnd(28), 12).getTime(); Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }; };
    for (let run = 0; run < 400 && !bad.length; run++) {
      ym = [2026, 11]; setNow(); bills = [sanitizeBill({ id: 1, name: 'B', amount: 5, dueDay: 1 + rnd(31), paidThrough: [null, '2026-10', '2026-11', '2026-12'][rnd(4)] })]; const log = [];
      for (let k = 0; k < 50; k++) {
        if (rnd(12) === 0) { const keep = billMarkedFor(bills[0], _ymShift(currentMonthKey(), 1)); ym[1]++; if (ym[1] > 11) ym = [ym[0] + 1, 0]; setNow(); log.push('month'); if (billMarkedFor(bills[0], currentMonthKey()) !== keep) bad.push(['roll', log.slice(-6), bills[0]]); continue; }
        const cur = currentMonthKey(), nxt = _ymShift(cur, 1), a = rnd(2) ? cur : nxt, o = a === cur ? nxt : cur, was = [billMarkedFor(bills[0], a), billMarkedFor(bills[0], o)], from = JSON.stringify(bills[0]);
        toggleBillPaid(1, a); if (rnd(3) === 0) bills = [sanitizeBill(JSON.parse(JSON.stringify(bills[0])))]; log.push(a);
        if (billMarkedFor(bills[0], a) === was[0] || billMarkedFor(bills[0], o) !== was[1]) { bad.push([from, a, bills[0], log.slice(-6)]); break; }
        const u = upcomingDues().filter(r => r.kind === 'bill'); if (u.length !== 1 || u[0].marked !== billMarkedFor(bills[0], u[0].markYm)) { bad.push(['row', bills[0], u[0]]); break; }
      } }
    Date = RD; save = S; render = R; return bad.slice(0, 3); });
  ok(!bad.length, '20,000 random steps: a tap changes its own month only, and the List row agrees', bad); await ctx.close();

  console.log('Log sheet');
  ({ ctx, p, errs } = await open(b));
  await p.evaluate(() => openQuickLog());
  const vis = () => p.evaluate(() => ({ amt: document.getElementById('qlog-amount-row').offsetParent !== null, month: document.getElementById('qlog-bill-row').offsetParent !== null, go: document.getElementById('qlog-go').textContent, dis: document.getElementById('qlog-go').disabled, m: document.getElementById('qlog-bill-month').value, opts: [...document.querySelectorAll('#qlog-bill-month option')].map(o => o.textContent), open: !document.getElementById('quicklog-modal').classList.contains('hidden') }));
  v = await vis(); ok(v.amt && !v.month && v.go === 'Log Payment', 'opens on a debt, as before', v);
  await p.selectOption('#qlog-debt-select', 'bill:77'); v = await vis();
  ok(!v.amt && v.month && v.go === 'Mark paid' && v.m === '2027-01' && /January \(due Jan 10\)/.test(v.opts[1]), 'a bill asks for the month and starts on January', v);
  await p.click('#qlog-go'); v = await state(p);
  ok(v.jan && !(await vis()).open && /T-Mobile <b>x<\/b> marked paid for January\./.test(await p.innerText('#toast-root')) && await p.evaluate(() => payments.length === 0), 'marked, sheet closed, says so, no debt payment logged', v);
  await p.evaluate(() => { toggleBillPaid(77, '2026-12'); openQuickLog(); }); await p.selectOption('#qlog-debt-select', 'bill:77'); v = await vis();
  ok(v.dis && v.opts.every(o => /already marked/.test(o)), 'both marked: nothing to tap', v);
  await p.selectOption('#qlog-debt-select', '1'); await p.fill('#qlog-amount', '50'); await p.click('#qlog-go');
  ok(await p.evaluate(() => payments.length === 1 && payments[0].debtId === 1 && payments[0].amount === 50), 'a debt payment still logs');
  await p.evaluate(() => logFromDue(2)); v = await vis(); ok(v.amt && await p.inputValue('#qlog-debt-select') === '2', 'Log on a debt row still opens on that debt', v);
  ok(!errs.length, 'no page errors', errs); await ctx.close();
  ({ ctx, p, errs } = await open(b, { free: true }));
  await p.evaluate(() => openQuickLog()); ok(await p.locator('#qlog-debt-select optgroup').count() === 0 && await p.innerText('#qlog-who-label') === 'Debt Account', 'free: only debts, unchanged'); await ctx.close();

  console.log('Small phone, largest text');
  ({ ctx, p, errs } = await open(b, { w: 344, ls: { debtfree_text_size: 'xl' }, bill: { paidThrough: '2027-01' } }));
  for (const f of ["setTmView('pay');tmMonthStep(1)", "setTmView('cal');tmMonthStep(1)", "showSection('strategy');document.getElementById('bills-card').classList.remove('card-collapsed');document.getElementById('bills-card').scrollIntoView()", "openQuickLog();document.getElementById('qlog-debt-select').value='bill:77';qlogPick()"]) {
    const o = await p.evaluate(x => { (0, eval)(x); return document.documentElement.scrollWidth - innerWidth; }, f); ok(o <= 0, 'no sideways scroll: ' + f.slice(0, 34), o);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/b' + f.length + '.png' });
  }
  await ctx.close(); await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
