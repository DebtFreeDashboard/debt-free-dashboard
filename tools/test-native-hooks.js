// v1.84.1 — window.DFNative, the iPhone app's contract for Siri / Shortcuts,
// widgets, the share sheet and Dynamic Type. Snapshot matches what the screen
// shows and is written after each render; logging by id or by name (exact,
// then unique partial; asks when unsure); bad input refused; Paid as planned;
// screenshots handed in as base64 reach the statement flow; open() routes;
// nothing works on the example screen. Needs the repo served (PORT, default 8911).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const PORT = process.env.PORT || 8911;
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 500) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({}, base, { id: 1, name: 'Discover it', balance: 3000, originalBalance: 3000, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 75, dueDay: 20 }),
  Object.assign({}, base, { id: 2, name: 'Chase Freedom', balance: 1200, originalBalance: 1200, apr: 21.99, realApr: 21.99, regularApr: 21.99, minPayment: 35, dueDay: 28 }),
  Object.assign({}, base, { id: 3, name: 'Chase Sapphire', balance: 2500, originalBalance: 2500, apr: 22.99, realApr: 22.99, regularApr: 22.99, minPayment: 50, dueDay: 25 }),
  Object.assign({}, base, { id: 4, name: 'Car <b>loan</b>', balance: 9000, originalBalance: 12000, apr: 6.9, realApr: 6.9, regularApr: 6.9, minPayment: 280, dueDay: 2, type: 'auto', loanType: 'installment' })
];
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, demo]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    const kv = { debtfree_last_seen_version: '9.9.9', debtfree_payments: '[]', debtfree_lumpsums: '[]', debtfree_extra: '200', debtfree_strategy: 'avalanche',
      debtfree_pay: JSON.stringify({ freq: 'biweekly', anchor: '2026-12-04' }) };
    if (demo) { localStorage.setItem('debtfree_last_seen_version', '9.9.9'); return; }
    if (!demo) Object.assign(kv, { debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d) });
    Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [DEBTS, !!o.demo]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(2026, 11, 16, 10) });
  await p.goto('http://localhost:' + PORT + '/app/dashboard.html'); await p.waitForTimeout(2800);
  await p.evaluate(() => { window.openDueCheck = function () {}; document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); });
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);
  console.log('Snapshot');
  let v = await p.evaluate(() => ({ s: DFNative.snapshot(), ls: JSON.parse(localStorage.getItem('debtfree_widget_snapshot') || 'null'),
    date: document.getElementById('stat-date').textContent, range: document.getElementById('stat-range').textContent }));
  const s = v.s;
  ok(s.v === 1 && s.hasDebts && !s.demo && s.app === (await p.evaluate(() => APP_VERSION)), 'versioned, knows there are debts', s);
  ok(s.freedom && s.freedom.label === v.date && /^\d{4}-\d{2}$/.test(s.freedom.month), 'Freedom Date matches the tile', [s.freedom, v.date]);
  ok(s.likely && v.range.indexOf(s.likely.label) >= 0, 'likely date matches the tile line', [s.likely, v.range]);
  ok(s.owed === 15700 && typeof s.paidPct === 'number' && s.interestPerMonth > 0, 'owed, % paid, interest a month', s);
  ok(s.next.length === 3 && s.next[0].name === 'Discover it' && s.next[0].date === '2026-12-20' && s.next.every((x, i) => i === 0 || x.date >= s.next[i - 1].date), 'next three due, soonest first, from today', s.next);
  ok(s.payday && s.payday.next === '2026-12-18' && s.payday.perPaycheck > 0, 'next payday and the plan per paycheck', s.payday);
  ok(s.thisMonth && s.thisMonth.target > 0, 'this month: logged and target', s.thisMonth);
  ok(v.ls && v.ls.owed === s.owed && v.ls.freedom.month === s.freedom.month, 'written to localStorage after render (for the native side)', v.ls);
  v = await p.evaluate(async () => { const got = []; window.addEventListener('df:snapshot', e => got.push(e.detail)); extraMonthly = 600; document.getElementById('extra-payment').value = 600; recalculate();
    await new Promise(r => setTimeout(r, 1500)); return { n: got.length, m: got.length ? got[got.length - 1].freedom.month : null, before: JSON.parse(localStorage.getItem('debtfree_widget_snapshot')).freedom.month }; });
  ok(v.n >= 1 && v.m === v.before, 'df:snapshot fires when the plan changes', v);
  v = await p.evaluate(async () => { const got = []; window.addEventListener('df:snapshot', e => got.push(1)); render(); render(); await new Promise(r => setTimeout(r, 900)); return got.length; });
  ok(v === 0, 'no event when nothing changed', v);

  console.log('Siri: log a payment');
  v = await p.evaluate(() => ({
    byId: DFNative.logPayment({ debtId: 1, amount: 150 }),
    byName: DFNative.logPayment({ debtName: 'discover IT', amount: '75.5' }),
    partial: DFNative.logPayment({ debtName: 'sapphire', amount: 50 }),
    ambiguous: DFNative.logPayment({ debtName: 'chase', amount: 50 }),
    none: DFNative.logPayment({ debtName: 'amex', amount: 50 }),
    bad: [DFNative.logPayment({ debtId: 1, amount: 0 }), DFNative.logPayment({ debtId: 1, amount: -5 }), DFNative.logPayment({ debtId: 1, amount: 'abc' })],
    future: DFNative.logPayment({ debtId: 2, amount: 40, date: '2026-12-28' }),
    bal: debts.find(d => d.id === 1).balance, pays: payments.length
  }));
  ok(v.byId.ok && v.byId.debtName === 'Discover it' && v.byId.amount === 150 && v.byId.status === 'logged', 'by id', v.byId);
  ok(v.byName.ok && v.byName.amount === 75.5 && Math.abs(v.bal - 2774.5) < 0.005 && v.byName.balance === v.bal, 'by name, any case; balance comes back', [v.byName, v.bal]);
  ok(v.partial.ok && v.partial.debtName === 'Chase Sapphire', 'a unique part of the name works', v.partial);
  ok(!v.ambiguous.ok && v.ambiguous.error === 'ambiguous' && v.ambiguous.choices.join() === 'Chase Freedom,Chase Sapphire', 'two Chase cards: asks which, with the choices', v.ambiguous);
  ok(!v.none.ok && v.none.error === 'no_debt' && v.none.choices.length === 4, 'unknown debt: says so, lists the debts', v.none);
  ok(v.bad.every(r => !r.ok && r.error === 'bad_amount'), 'zero, negative or non-numbers refused', v.bad);
  ok(v.future.ok && v.future.status === 'future', 'a future date schedules it', v.future);
  ok(v.pays === 4, 'exactly four payments recorded', v.pays);
  v = await p.evaluate(() => { const r = DFNative.logPayment({ debtId: 3, amount: 20 }); const t = (document.querySelector('#toast-root .toast') || {}).textContent || '';
    document.querySelector('#toast-root .toast-undo').click(); return { t, gone: !payments.some(x => x.id === r.paymentId), quiet: (DFNative.logPayment({ debtId: 3, amount: 5, toast: false }), 1) }; });
  ok(/Logged \$20\.00 to Chase Sapphire/.test(v.t) && v.gone, 'the app shows "Logged … · Undo", and Undo removes it', v);
  v = await p.evaluate(() => DFNative.debts());
  ok(v.length === 4 && v[0].plannedThisMonth >= 0 && v.find(d => d.id === 4).name === 'Car <b>loan</b>' && 'dueDay' in v[0], 'debts() lists names, balances, minimums, plan amounts', v);

  console.log('Paid as planned');
  v = await p.evaluate(() => { const before = payments.length; const left = thisMonthModel().batch.length; const r = DFNative.paidAsPlanned(); const again = DFNative.paidAsPlanned(); return { r, again, added: payments.length - before, left }; });
  ok(v.r.ok && v.r.count === v.left && v.added === v.left && v.r.total > 0, 'logs every row the plan has left', v);
  ok(await p.evaluate(() => /Logged \d+ payments?/.test((document.querySelector('#toast-root .toast') || {}).textContent || '')), 'with one toast and Undo');
  ok(!v.again.ok && v.again.error === 'nothing_left', 'a second time: nothing left', v.again);

  console.log('Share sheet and routing');
  const png = fs.readFileSync(path.join(__dirname, '..', 'assets', 'icons', 'icon-192.png')).toString('base64');
  v = await p.evaluate((png) => { let got = null; window.runScan = function (inp) { got = inp.files.length; }; const r = DFNative.statementFromImages([{ data: png, type: 'image/png' }, { data: '' }]);
    return { r, got, mode: _stmtMode, empty: DFNative.statementFromImages([]) }; }, png);
  ok(v.r.ok && v.r.mode === 'update' && v.got === 1 && v.mode && v.mode.debtId === null, 'images become files for Update from a statement (empty ones dropped)', v);
  ok(!v.empty.ok, 'no images: refused');
  v = await p.evaluate(() => { const out = {};
    DFNative.open('paychecks'); out.pay = [document.querySelector('.section.active').id, tmView()];
    DFNative.open('what-if'); out.wi = document.querySelector('.section.active').id;
    DFNative.open('settings'); out.st = document.querySelector('.section.active').id;
    DFNative.open('log'); out.log = !document.getElementById('quicklog-modal').classList.contains('hidden');
    DFNative.open('home'); out.home = document.querySelector('.section.active').id;
    out.ts = DFNative.setTextSize('lg'); out.fs = getComputedStyle(document.documentElement).fontSize; DFNative.setTextSize('md');
    return out; });
  ok(v.pay.join() === 'section-dashboard,pay' && v.wi === 'section-whatif' && v.st === 'section-settings' && v.log && v.home === 'section-dashboard', 'open() routes to each place', v);
  ok(v.ts === 'lg' && v.fs === '18px', 'setTextSize for Dynamic Type', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('Example screen');
  ({ ctx, p, errs } = await open(b, { demo: true }));
  v = await p.evaluate(() => ({ demo: _demoMode, s: DFNative.snapshot(), log: DFNative.logPayment({ debtId: 1, amount: 10 }), batch: DFNative.paidAsPlanned(), ls: JSON.parse(localStorage.getItem('debtfree_widget_snapshot') || 'null') }));
  ok(v.demo && v.s.demo && !v.s.owed && !v.s.freedom, 'snapshot carries no sample numbers', v.s);
  ok(!v.log.ok && v.log.error === 'example' && !v.batch.ok, 'Siri can’t log into the example', [v.log, v.batch]);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
