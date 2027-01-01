/*
 * test-autopay-double.js — v1.89.1: a payment logged by hand earlier in the
 * same cycle is asked about, never logged twice; and a change made while an
 * update is being fetched survives it. Simple and Detailed.
 */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const CHART = fs.readFileSync(path.join(__dirname, '../node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-primary.json'), 'utf8'));
const res = [];
const check = (l, ok, d) => { res.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (!ok && d !== undefined) console.log('      ' + JSON.stringify(d)); };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  // One debt on autopay, due the 10th, $80, on since Nov 14; `pays` by hand.
  async function boot(at, pays, o) {
    o = o || {};
    const ctx = await b.newContext({ viewport: { width: o.w || 402, height: 874 }, timezoneId: 'America/New_York' });
    await ctx.route(/^https:/, r => /chart/.test(r.request().url()) ? r.fulfill({ contentType: 'application/javascript', body: CHART }) : r.abort());
    await ctx.route('**/app/version.json*', r => r.fulfill({ contentType: 'application/json', body: '{"version":"9.9.9"}' }));
    await ctx.addInitScript(() => { localStorage.setItem('debtfree_last_seen_version', '99.0.0'); localStorage.setItem('debtfree_demo_dismissed', '1'); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date('2026-11-14T09:00:00-05:00') });
    await page.goto('http://localhost:8911/app/dashboard.html'); await page.waitForTimeout(500);
    const data = JSON.parse(JSON.stringify(FIX)), d = data.debts.find(x => x.id === 1);
    data.debts = [d]; data.lumpSums = []; data.accruals = []; data.adjustments = []; data.interestAccrualEnabled = false; data.bills = []; data.rolledMinimums = [];
    Object.assign(d, { name: 'Card <A>', balance: 5000, originalBalance: 5000, minPayment: 80, dueDay: 10, dueDay2: null, hasPromo: false, autopay: true, autopaySince: '2026-11-14', autopayAmount: 80 }, o.debt || {});
    data.payments = (pays || []).map((p, i) => ({ id: 1700000000000 + i, debtId: 1, debtName: d.name, amount: p[1], date: p[0], eliminated: false }));
    d.balance = 5000 - data.payments.reduce((t, p) => t + p.amount, 0);
    await page.evaluate(([x, v]) => { applyBackupPayload(x); setView(v, 'settings'); save(); }, [data, o.view || 'detailed']);
    await page.waitForTimeout(200);
    // The monthly recap would open first and hold the question back.
    const seen = a => page.evaluate(x => { localStorage.setItem('debtfree_recap_seen', x.slice(0, 7)); localStorage.setItem('debtfree_yir_seen', String(+x.slice(0, 4) - (x.slice(5, 7) === '01' ? 1 : 0))); }, a);
    await page.clock.setSystemTime(new Date(at)); await seen(at); await page.reload(); await page.waitForTimeout(600); await page.clock.runFor(4500); await page.waitForTimeout(150);
    const st = () => page.evaluate(() => ({ auto: payments.filter(p => p.autopay).map(p => p.date), n: payments.length, bal: debts[0].balance, open: !document.getElementById('due-check-sheet').classList.contains('hidden'),
      title: document.getElementById('dc-title').textContent, list: document.getElementById('dc-list').innerText, asks: apAskRows().length, due: dueCheckRows().length, skip: isDueSkipped(1, currentMonthKey()) }));
    const again = async at2 => { if (at2) { await page.clock.setSystemTime(new Date(at2)); await seen(at2); } await page.reload(); await page.waitForTimeout(600); await page.clock.runFor(4500); await page.waitForTimeout(150); return st(); };
    return { page, ctx, errs, st, again };
  }
  const J = '2027-01-10T09:00:00-05:00', D = '2026-12-10T09:00:00-05:00';

  for (const view of ['detailed', 'simple']) {
    console.log(`\n--- ${view} ---`);
    // Paid Dec 3, due Dec 10: same calendar month.
    let t = await boot(D, [['2026-12-03', 80]], { view }); let s = await t.st();
    check('paid by hand 7 days before: nothing logged, question shown', s.auto.length === 0 && s.bal === 4920 && s.open && s.title === 'Is this the same payment?' && /You logged \$80(\.00)? on/.test(s.list), s);
    check('only one question, not "did it go out" as well', s.asks === 1 && s.due === 0, s);
    if (view === 'simple') await t.page.screenshot({ path: '/tmp/ask-simple.png' });
    s = await t.again('2026-12-10T15:00:00-05:00'); check('not asked twice in a day, still nothing logged', !s.open && s.auto.length === 0, s);
    s = await t.again('2026-12-11T09:00:00-05:00'); check('asked again the next day if unanswered', s.open && s.asks === 1, s);
    await t.page.click('.dc-ask .btn-primary'); s = await t.st();
    check('Same payment: nothing logged, balance unchanged', s.auto.length === 0 && s.bal === 4920 && /covers it/.test(s.list), s);
    check('same month: no skip needed', !s.skip, s);
    s = await t.again('2026-12-20T09:00:00-05:00'); check('answer sticks', !s.open && s.auto.length === 0 && s.asks === 0 && s.due === 0, s);
    s = await t.again(J); check('next due day logs as normal', s.auto.join() === '2027-01-10' && s.bal === 4840, s);
    check('no page errors', !t.errs.length, t.errs); await t.ctx.close();

    // Paid Dec 30 for Jan 10: crosses the month.
    t = await boot(J, [['2026-12-08', 80], ['2026-12-30', 80]], { view }); s = await t.st();
    check('paid Dec 30 for Jan 10: asked', s.open && s.asks === 1 && s.auto.length === 0 && s.due === 0, s);
    await t.page.click('.dc-ask .btn-primary'); s = await t.st();
    check('Same: January is settled, no second question', s.skip && s.bal === 4840 && s.due === 0, s);
    s = await t.again('2027-01-15T09:00:00-05:00'); check('still settled days later', !s.open && s.due === 0 && s.auto.length === 0, s);
    await t.ctx.close();

    t = await boot(J, [['2026-12-08', 80], ['2026-12-30', 80]], { view });
    await t.page.click('.dc-ask .btn-ghost'); s = await t.st();
    check('Separate: logged once on the due day', s.auto.join() === '2027-01-10' && s.bal === 4760, s);
    s = await t.again('2027-01-11T09:00:00-05:00'); check('not logged again', s.auto.length === 1 && !s.open, s);
    await t.ctx.close();

    t = await boot(J, [['2026-12-08', 80], ['2026-12-30', 80]], { view });
    await t.page.click('.dc-ask .btn-ghost'); await t.page.evaluate(() => document.querySelector('#dc-list .dc-links button').click()); s = await t.st();
    check('Undo removes it', s.auto.length === 0 && s.bal === 4840, s);
    s = await t.again('2027-01-11T09:00:00-05:00'); check('and it is not made or asked again', s.auto.length === 0 && s.asks === 0, s);
    await t.ctx.close();
  }

  console.log('\n--- what does not ask ---');
  const quiet = async (l, at, pays, o, want) => { const t = await boot(at, pays, o); const s = await t.st(); check(l, s.asks === 0 && s.auto.join() === want, s); await t.ctx.close(); };
  await quiet('nothing by hand: logs', D, [], {}, '2026-12-10');
  await quiet('within 5 days: skipped quietly, as before', D, [['2026-12-07', 80]], {}, '');
  await quiet('a different amount: logs', D, [['2026-12-01', 250]], {}, '2026-12-10');
  await quiet('a payment before the previous due day: logs', D, [['2026-11-09', 80]], {}, '2026-12-10');
  await quiet('a late payment for the previous due day: logs', D, [['2026-11-12', 80]], {}, '2026-12-10');
  await quiet('split days: a payment for the 1st half does not block the 2nd', '2026-12-20T09:00:00-05:00', [['2026-12-10', 40]], { debt: { dueDay: 10, dueDay2: 20 } }, '2026-11-20,2026-12-20');
  { const t = await boot(D, [['2026-12-03', 80]]);
    await t.page.evaluate(() => { closeDueCheck(); logPaymentCore(1, 80, '2026-12-16'); }); await t.page.clock.setSystemTime(new Date('2026-12-17T09:00:00-05:00'));
    const s = await t.again(); check('logged by hand after the due day: question goes away', s.asks === 0 && s.auto.length === 0 && !s.open, s); await t.ctx.close(); }
  { const t = await boot(D, [['2026-12-03', 80]]);
    await t.page.evaluate(() => { closeDueCheck(); deletePayment(1700000000000); });
    const s = await t.again('2026-12-11T09:00:00-05:00'); check('hand payment deleted: autopay logs', s.auto.join() === '2026-12-10' && s.bal === 4920, s); await t.ctx.close(); }
  { const t = await boot(D, [['2026-12-03', 80]]);
    await t.page.evaluate(() => { closeDueCheck(); debts[0].autopay = false; save(); });
    const s = await t.again('2026-12-11T09:00:00-05:00'); check('autopay turned off: no question', s.asks === 0 && s.auto.length === 0, s); await t.ctx.close(); }

  console.log('\n--- layout and updates ---');
  { const t = await boot(D, [['2026-12-03', 80]], { w: 320 });
    const o = await t.page.evaluate(() => { const m = document.querySelector('#due-check-sheet .modal'); return [m.scrollWidth - m.clientWidth, [...m.querySelectorAll('.dc-ask .btn')].map(x => x.getBoundingClientRect().height)]; });
    check('fits 320px, buttons at least 44px', o[0] <= 0 && o[1].every(h => h >= 44), o); await t.ctx.close(); }
  { const t = await boot('2026-11-20T09:00:00-05:00', []);
    await t.page.evaluate(() => { checkForUpdates(); }); await t.page.waitForTimeout(200);
    await t.page.evaluate(() => { openEditModal(1); document.getElementById('edit-autopay').checked = false; saveEditDebt(); logPaymentCore(1, 25, '2026-11-20'); });
    await t.page.clock.runFor(1600); await t.page.waitForTimeout(1200); await t.page.clock.runFor(1500);
    const s = await t.page.evaluate(() => ({ url: location.search, ap: debts[0].autopay, n: payments.length, left: localStorage.getItem('debtfree_pending_restore') }));
    check('a change made while updating is kept', /v=9\.9\.9/.test(s.url) && s.ap === false && s.n === 1 && !s.left, s); await t.ctx.close(); }

  await b.close();
  const ok = res.filter(Boolean).length; console.log(`\n${ok}/${res.length} passed`); process.exit(ok === res.length ? 0 : 1);
})();
