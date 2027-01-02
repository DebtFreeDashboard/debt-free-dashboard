// v1.89.0 — Simple view. Who starts where; the same numbers as Detailed on
// four data sets, both tiers and three dates; logging, bills, autopay and next
// month; Plan (extra, strategy, undo); links that lead to a Detailed screen;
// first setup; backups; sizes, themes and axe. Serves the page itself.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const HTML = fs.readFileSync(process.env.DF_HTML || path.join(__dirname, '../app/dashboard.html'), 'utf8');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
const fx = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../test-fixtures', f), 'utf8'));
let AXE = null; try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) {}
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 900) : ''); } };
const mk = (id, name, balance, apr, minPayment, dueDay, o) => Object.assign({ id, name, balance, originalBalance: balance, apr, realApr: apr, regularApr: apr, minPayment, dueDay, includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false }, o || {});
const MIX = { version: 2, strategy: 'optimized', extraMonthly: 300, payments: [], lumpSums: [{ id: 5, debtId: 1, debtName: 'Card A', amount: 900, date: '2027-02-20', mode: 'manual' }],
  debts: [mk(1, 'Card A', 6200, 24.99, 160, 12), mk(2, 'Auto <b>x</b>', 9000, 7.9, 310, 25, { autopay: true, autopaySince: '2026-01-01' }), mk(3, 'Split', 5000, 21, 150, 5, { dueDay2: 20 }), mk(4, 'No day', 2500, 15, 60, null),
    mk(5, 'Mortgage', 210000, 6.1, 1450, 1, { includeInStrategy: false, type: 'mortgage', loanType: 'installment' }), mk(6, 'Promo', 7000, 0, 70, 28, { hasPromo: true, promoApr: 0, promoEnd: '2027-06-30', postPromoApr: 27.99, realApr: 27.99, regularApr: 27.99, autopay: true, autopaySince: '2026-01-01', autopayAmount: 200 })],
  bills: [{ id: 1, name: 'Phone', amount: 80, dueDay: 14, paidThrough: '2026-11' }, { id: 2, name: 'Rent', amount: 1200, dueDay: 2 }] };
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route('**/*', r => { const u = r.request().url();
    if (/chart/.test(u)) return r.fulfill({ path: CHART, contentType: 'application/javascript' });
    if (/localhost:8911\/app\/dashboard\.html/.test(u)) return r.fulfill({ body: HTML, contentType: 'text/html' });
    return r.abort(); });
  await ctx.addInitScript(x => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear(); Object.entries(x).forEach(([k, v]) => localStorage.setItem(k, v)); },
    Object.assign({ debtfree_last_seen_version: '99.0.0', debtfree_badges_seeded: '1' }, o.ls || {}));
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /Simple view/.test(m.text())) errs.push(m.text()); });
  await p.clock.install({ time: new Date(o.now || '2026-12-10T10:00:00-05:00') });
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(900);
  if (o.data) await p.evaluate(([d, v, prem]) => { if (_demoMode) exitDemo(true); localStorage.setItem('debtfree_setup_finish', 'done'); if (v) setView(v, 'settings'); applyBackupPayload(d); isPremium = !!prem; applyPremiumState(); render(); }, [o.data, o.view === undefined ? 'simple' : o.view, o.prem]);
  await p.waitForTimeout(500); await hide(p);
  return { ctx, p, errs };
}
const hide = p => p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.openDueCheck = window.maybeShowDueCheck = window.maybeShowRecap = window.checkMilestones = function () {}; });
const vis = (p, s) => p.evaluate(q => { const e = document.querySelector(q); return !!e && e.checkVisibility({ visibilityProperty: true }); }, s);
const seed = d => ({ debtfree_debts: JSON.stringify(d.debts), debtfree_payments: '[]', debtfree_strategy: 'avalanche', debtfree_extra: '100', debtfree_setup_finish: 'done' });

(async () => {
  const b = await chromium.launch();
  console.log('Who starts where');
  { const { ctx, p, errs } = await open(b);
    ok(await p.evaluate(() => _demoMode && svOn() && localStorage.getItem('debtfree_view') === 'simple'), 'a new visitor sees the example in Simple');
    ok(await vis(p, '#sv-home') && await vis(p, '#demo-banner') && !(await vis(p, '#hero-card')) && !(await vis(p, '#chart-card')) && !(await vis(p, '#add-debt-card')), 'example: Simple Home and the banner, nothing else');
    ok(!(await vis(p, '.bnav-item[data-sec=whatif]')) && !(await vis(p, '#guide-btn')) && await vis(p, '.hdr-gear'), 'two tabs, and Settings stays reachable');
    await p.evaluate(() => startMyNumbers()); await p.waitForTimeout(500);
    ok(await vis(p, '#debt-balance') && !(await vis(p, '#sv-home')) && !(await vis(p, '#sv-add-back')), 'Start with my numbers shows only the form');
    await p.fill('#debt-name', 'Visa'); await p.fill('#debt-balance', '4000'); await p.fill('#debt-apr', '22'); await p.fill('#debt-min', '90');
    await p.click('#add-save-btn'); await p.waitForTimeout(500);
    ok(await vis(p, '#setup-s2') && !(await vis(p, '#sv-home')), 'setup step 2 still alone on screen');
    await p.evaluate(() => { setupGo(3); setupFinish(); }); await p.waitForTimeout(500);
    ok(await vis(p, '#sv-home') && !(await vis(p, '#add-debt-card')) && !(await vis(p, '#hero-card')), 'after setup: Simple Home, form gone');
    await p.reload(); await p.waitForTimeout(900);
    ok(await p.evaluate(() => svOn() && debts.length === 1) && !(await vis(p, '#sv-note')), 'still Simple after a reload, and no note about it');
    await p.waitForTimeout(1500); await hide(p); await p.evaluate(() => goAddDebt()); await p.waitForTimeout(600);
    ok(await vis(p, '#debt-balance') && await vis(p, '#sv-add-back'), 'adding another debt has a way back');
    await p.click('#sv-add-back button'); ok(await vis(p, '#sv-home') && !(await vis(p, '#add-debt-card')), 'Back to Home works');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const { ctx, p, errs } = await open(b, { ls: seed(MIX) });
    ok(await p.evaluate(() => svView === 'detailed') && await vis(p, '#hero-card') && !(await vis(p, '#sv-home')), 'someone with saved debts stays on Detailed');
    ok(await vis(p, '#sv-note'), 'and is told once that Simple exists');
    await p.click('#sv-note .btn-ghost'); await p.reload(); await p.waitForTimeout(900);
    ok(!(await vis(p, '#sv-note')) && await p.evaluate(() => svView === 'detailed'), 'Not now: note gone for good, still Detailed');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const { ctx, p } = await open(b, { ls: seed(MIX) }); await p.click('#sv-note .btn-primary'); await p.waitForTimeout(300);
    ok(await vis(p, '#sv-home') && !(await vis(p, '#sv-note')), 'Try Simple switches'); await ctx.close(); }

  console.log('Backups');
  for (const [m, view, want, first] of [['old backup on a new phone', undefined, 'detailed'], ['a Simple backup', 'simple', 'simple'], ['a Detailed backup', 'detailed', 'detailed'], ['own choice beats the backup', 'detailed', 'simple', 'simple']]) {
    const { ctx, p } = await open(b, { data: Object.assign({}, MIX, view ? { view } : {}), view: first || null });
    ok(await p.evaluate(() => svView) === want, m + ' opens ' + want); await ctx.close();
  }
  { const { ctx, p } = await open(b, { data: MIX });
    const r = await p.evaluate(() => { const a = buildBackupPayload(), h = driveCurrentHash(); setView('detailed', 'settings'); const h2 = driveCurrentHash(); setView('simple', 'settings');
      const L = JSON.parse(JSON.stringify(a)), R = JSON.parse(JSON.stringify(a)); R.view = 'detailed'; const m1 = mergeBackups(L, R).payload.view; delete L.view; const m2 = mergeBackups(L, R).payload.view; return { v: a.view, same: h === h2, m1, m2 }; });
    ok(r.v === 'simple' && r.same && r.m1 === 'simple' && r.m2 === 'detailed', 'view is in the backup, is not a change to back up, and each device keeps its own', r); await ctx.close(); }

  console.log('Same numbers as Detailed');
  const sets = { mix: MIX, primary: fx('test-primary.json'), minimal: fx('test-minimal.json'), veteran: fx('test-veteran.json') };
  for (const [k, data] of Object.entries(sets)) for (const prem of [false, true]) for (const now of ['2026-12-10T10:00:00-05:00', '2026-12-31T15:00:00-05:00', '2027-02-01T09:00:00-05:00']) {
    const { ctx, p, errs } = await open(b, { data, prem, now }); await p.waitForTimeout(400);
    const bad = await p.evaluate(async () => {
      const out = [], T = q => (document.querySelector(q) || {}).textContent || '';
      for (const [s, e] of [[strategy, extraMonthly], ['optimized', 0], ['avalanche', 250], ['snowball', 1500]]) {
        document.getElementById('extra-payment').value = e || ''; selectStrategy(s); await new Promise(r => setTimeout(r, 0));
        const act = _activePlanDebts(), sim = getPlanSim();
        if (act.length && !sim.diverged && T('#sv-date') !== T('#stat-date')) out.push(['date', s, e, T('#sv-date'), T('#stat-date')]);
        if (T('#sv-left') !== T('#stat-total')) out.push(['left', T('#sv-left'), T('#stat-total')]);
        if (act.length && !sim.diverged && !T('#sv-plan .sv-ans').includes(fmt(sim.totalInterest))) out.push(['interest', s, e]);
        for (const dl of [0, 1, 2]) {
          const m = svMonthRows(dl), mine = {};
          m.todo.filter(x => x.kind !== 'bill' && x.state === 'open').concat(m.auto).forEach(x => { mine[x.id] = (mine[x.id] || 0) + (x.plan === undefined ? x.amount : x.plan); });
          const want = {}; if (dl === 0) (stillPlannedThisMonth(true).rows || []).forEach(r => { want[r.id] = r.amount; });
          else act.forEach(d => { const r = sim.monthlyData[dl], a = r && r.amort && r.amort[d.id]; if (a && a.paid >= 1) want[d.id] = a.paid; });
          act.forEach(d => { if (isDueSkipped(d.id, _tmYm(dl))) return; if (Math.abs((mine[d.id] || 0) - (want[d.id] || 0)) > 1.01) out.push(['month', dl, s, e, d.name, mine[d.id], want[d.id]]); });
        }
      }
      return out;
    });
    ok(!bad.length && !errs.length, k + (prem ? ', Premium' : ', free') + ', ' + now.slice(0, 10) + ': date, total, interest and 3 months x 4 plans agree', bad.length ? bad : errs); await ctx.close();
  }

  console.log('Logging');
  { const { ctx, p, errs } = await open(b, { data: MIX, prem: true });
    const t = await p.innerText('#sv-month');
    ok(/Was due Dec 5, not logged yet/.test(t) && /Any time this month/.test(t) && !/missed|late|overdue/i.test(t), 'past and undated payments are worded neutrally', t);
    ok(/Phone/.test(t) && !/Rent/.test(t), 'a bill nobody marks is not chased after its day');
    ok(!/<b>x/.test(await p.evaluate(() => document.querySelector('#sv-home').innerHTML.replace(/&lt;b&gt;x/g, ''))), 'names are escaped');
    ok(await p.evaluate(() => { const m = svMonthRows(0), a = m.auto.find(x => x.id === 6); return a && a.amount === 200; }), 'autopay amount is the one that was set');
    const b0 = await p.evaluate(() => { const x = _svRows.findIndex(r => r.id === 1 && r.state === 'open'), o = { i: x, amt: _svRows[x].amount, bal: debts.find(d => d.id === 1).balance }; svLog(x); return o; });
    const a0 = await p.evaluate(() => ({ bal: debts.find(d => d.id === 1).balance, toast: document.getElementById('toast-root').innerText, row: svMonthRows(0).todo.find(r => r.id === 1).state }));
    ok(Math.abs(b0.bal - b0.amt - a0.bal) < 0.02 && /Logged/.test(a0.toast) && a0.row === 'paid', 'Log takes the shown amount off the balance and marks the row paid', { b0, a0 });
    await p.click('.toast-undo'); ok(await p.evaluate(() => debts.find(d => d.id === 1).balance) === b0.bal, 'Undo puts it back');
    await p.waitForTimeout(700); await p.evaluate(() => svLog(_svRows.findIndex(r => r.kind === 'bill' && r.state === 'open')));
    ok(await p.evaluate(() => billMarkedFor(bills[0], '2026-12') && payments.length === 0), 'a bill is marked, not logged as a payment');
    await p.click('.toast-undo'); ok(await p.evaluate(() => !billMarkedFor(bills[0], '2026-12')), 'and can be undone');
    await p.click('#sv-month [data-step="1"]'); ok(/January 2027/.test(await p.innerText('#sv-month')) && !(await p.$('#sv-month [data-log]')), 'next month has no Log buttons');
    await p.click('#sv-month [data-step="-1"]'); await p.click('#sv-month [data-step="-1"]');
    ok(/November/.test(await p.innerText('#sv-month')) && await p.getAttribute('#sv-month [data-step="-1"]', 'aria-disabled') === 'true', 'last month, and no further');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const { ctx, p, errs } = await open(b, { data: MIX, prem: true, now: '2026-12-29T10:00:00-05:00' });
    await p.evaluate(() => { let g = 0; while (g++ < 30) { const i = _svRows.findIndex(r => r.state === 'open'); if (i < 0 || _svRows[i].delta > 0) break; svLog(i); } });
    ok(await p.evaluate(() => svMonthRows(0).left === 0) && /January/.test(await p.innerText('#sv-month .sv-h')) && /December is done/.test(await p.innerText('#sv-month')), 'a finished month opens the next one', await p.innerText('#sv-month'));
    ok(await p.evaluate(() => { setView('detailed', 'settings'); setTmView('cal'); const r = document.getElementById('tm-nav-name').textContent; setView('simple', 'settings'); return r; }) === 'December 2026', 'Detailed still opens on this month');
    const bal = await p.evaluate(() => { const i = _svRows.findIndex(r => r.id === 1 && r.state === 'open'); svLog(i); return debts.find(d => d.id === 1).balance; });
    ok(await vis(p, '#sv-sheet'), 'next month\u2019s payment asks which month it is for');
    await p.click('#sv-sheet .sv-opt >> nth=0');
    ok(await p.evaluate(v => { const q = payments[payments.length - 1]; return q.pending && q.date === '2027-01-12' && debts.find(d => d.id === 1).balance === v; }, bal) && /Scheduled for Jan 12/.test(await p.innerText('#sv-month')), 'counted for January: scheduled, balance unchanged until then');
    await p.click('.toast-undo');
    await p.evaluate(() => svLog(_svRows.findIndex(r => r.id === 1 && r.state === 'open'))); await p.click('#sv-sheet .sv-opt >> nth=1');
    ok(await p.evaluate(v => { const q = payments[payments.length - 1]; return !q.pending && q.date === '2026-12-29' && debts.find(d => d.id === 1).balance < v; }, bal), 'paid today: logged now');
    ok(await p.evaluate(() => debts.every(d => Math.abs(d.balance - (d.originalBalance + accruals.filter(x => x.debtId === d.id).reduce((t, x) => t + x.amount, 0) + adjustments.filter(x => x.debtId === d.id).reduce((t, x) => t + x.amount, 0) - payments.filter(x => x.debtId === d.id && !x.pending).reduce((t, x) => t + x.amount, 0))) < 0.02)), 'ledger holds for every debt');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }

  console.log('Plan');
  { const { ctx, p, errs } = await open(b, { data: MIX, prem: true });
    await p.click('.bnav-item[data-sec=strategy]');
    const was = await p.innerText('#sv-plan .sv-ans strong');
    await p.click('#sv-plan .sv-step button:last-of-type'); await p.click('#sv-plan .sv-step button:last-of-type'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => extraMonthly === 400 && localStorage.getItem('debtfree_extra') === '400'), '+ twice adds $100 and saves it');
    await p.fill('#sv-extra', '1,250'); await p.press('#sv-extra', 'Enter'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => extraMonthly === 1250) && /sooner than before/.test(await p.innerText('#sv-plan')), 'typed amounts work, commas included');
    await p.click('#sv-plan [data-s=snowball]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => strategy === 'snowball' && document.getElementById('card-snowball').classList.contains('selected')) && await p.getAttribute('#sv-plan [data-s=snowball]', 'aria-checked') === 'true', 'strategy changes here and in Detailed');
    await p.click('text=Undo changes'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => strategy === 'optimized' && extraMonthly === 300) && await p.innerText('#sv-plan .sv-ans strong') === was, 'Undo changes restores both');
    ok(!(await p.$('#sv-plan [data-s=hybrid]')), 'own order is offered only to those using it');
    await p.evaluate(() => { selectStrategy('hybrid'); showSection('strategy'); }); ok(!!(await p.$('#sv-plan [data-s=hybrid][aria-checked=true]')), 'someone on their own order sees it');
    await p.evaluate(() => { const o = []; for (let e = 0; e <= 2000; e += 100) { document.getElementById('extra-payment').value = e; selectStrategy('optimized'); o.push([getPlanSim().months, getPlanSim().totalInterest]); } window.__o = o; });
    ok(await p.evaluate(() => __o.every((x, i) => !i || (x[0] <= __o[i - 1][0] && x[1] <= __o[i - 1][1] + 0.01))), 'more extra is never later or costlier');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }

  console.log('Ways into Detailed, and back');
  { const { ctx, p, errs } = await open(b, { data: MIX, prem: true });
    for (const [m, fn, card] of [['Wins', () => showSection('milestones'), '#section-milestones'], ['What If', () => showSection('whatif'), '#section-whatif'], ['Bills', () => guideToCard('strategy', 'bills', 'bills-card'), '#bills-card'], ['iPhone paychecks', () => DFNative.open('paychecks'), '#upcoming-card']]) {
      await p.evaluate(fn); await p.waitForTimeout(250);
      ok(await vis(p, card) && await vis(p, '#sv-peek'), m + ' opens, with a way back'); await p.click('#sv-peek button'); ok(await vis(p, '#sv-home') && !(await vis(p, '#sv-peek')), '  back to Simple');
    }
    await p.evaluate(() => { setTmView('list'); DFNative.open('this-month'); }); ok(await vis(p, '#sv-month') && !(await vis(p, '#sv-peek')), 'iPhone this-month stays in Simple');
    await p.evaluate(() => DFNative.open('ask')); ok(await vis(p, '#ask-sheet') && await p.evaluate(() => svOn()), 'Ask opens over Simple'); await hide(p);
    await p.evaluate(() => goToBudget()); await p.waitForTimeout(300); ok(await p.evaluate(() => document.activeElement.id) === 'sv-extra', 'links to the monthly plan land on the extra');
    await p.evaluate(() => { showSection('whatif'); }); await p.reload(); await p.waitForTimeout(900); ok(await p.evaluate(() => svOn()), 'a reload comes back to Simple');
    await hide(p); await p.evaluate(() => svDebt(6)); ok(/0% until Jun 2027, then 27.99%/.test(await p.innerText('#sv-sheet')) && /28th, on autopay/.test(await p.innerText('#sv-sheet')), 'debt sheet shows the 0% end date and autopay');
    await p.keyboard.press('Escape'); ok(!(await vis(p, '#sv-sheet')), 'Escape closes it');
    await p.evaluate(() => svDebtDo('edit', 1)); ok(await vis(p, '#edit-modal'), 'Edit opens the usual form'); await hide(p);
    ok(!(await vis(p, '#dv-foot')), 'Simple shows one switch link, its own');
    await p.evaluate(() => { _collapseState.debts = 0; _collapseState.backup = 0; }); await p.click('#sv-home .sv-foot >> text=Switch to Detailed'); await p.waitForTimeout(200);
    const open2 = () => p.evaluate(() => [...document.querySelectorAll('[data-collapse]')].filter(c => !c.classList.contains('card-collapsed')).map(c => c.dataset.collapse).join());
    ok(await vis(p, '#hero-card') && await open2() === 'backup', 'Detailed from Simple starts with every section closed (Backup in Settings keeps its state)', [await open2()]);
    await p.click('#chart-card .card-title'); await p.waitForTimeout(300); ok(await p.evaluate(() => document.getElementById('payoffChart').offsetHeight > 50 && document.getElementById('payoffChart').offsetWidth > 200), 'the chart draws when its section is opened');
    await p.reload(); await p.waitForTimeout(900); await hide(p); ok(await open2() === 'chart,backup', 'an opened section stays open after a reload', [await open2()]);
    for (let i = 0; i < 2; i++) {
      ok(await vis(p, '#dv-foot'), 'Detailed has the link at the bottom of Home'); await p.click('#dv-foot button'); await p.waitForTimeout(200);
      ok(await vis(p, '#sv-home .sv-foot') && !(await vis(p, '#dv-foot')) && await p.evaluate(() => svOn()), 'it goes to Simple, which has its own'); await p.click('#sv-home .sv-foot >> text=Switch to Detailed'); await p.waitForTimeout(200);
    }
    ok(await open2() === 'backup', 'switching again closes the sections again');
    ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const all = JSON.parse(JSON.stringify(MIX)); all.debts.forEach(d => { d.balance = 0; }); all.lumpSums = [];
    const { ctx, p, errs } = await open(b, { data: all }); ok(/Debt-free/.test(await p.innerText('#sv-date')) && !(await vis(p, '#add-debt-card')) && !errs.length, 'everything paid off: says so', errs); await ctx.close(); }

  console.log('Lump sums on Plan (v1.90.0)');
  const LUMP = (o) => Object.assign({ version: 2, strategy: 'snowball', extraMonthly: 400, payments: [], bills: [],
    debts: [mk(1, 'High <i>rate</i>', 5000, 27, 120, 12), mk(2, 'Small', 3000, 9, 60, 15), mk(3, 'Middle', 6000, 18, 120, 20)],
    lumpSums: [{ id: 11, debtId: 1, debtName: 'High', amount: 5200, date: '2027-03-12', mode: 'auto', groupId: 7 }, { id: 12, debtId: 3, debtName: 'Middle', amount: 1800, date: '2027-03-12', mode: 'auto', groupId: 7 }] }, o || {});
  const split = p => p.evaluate(() => { const o = {}; lumpSums.forEach(l => { o[l.date + ' ' + l.debtId] = (o[l.date + ' ' + l.debtId] || 0) + Math.round(l.amount * 100); }); return o; });
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), L = '#sv-lump-2027-03-12';
  for (const prem of [true, false]) { const t = prem ? 'Premium' : 'free';
    const { ctx, p, errs } = await open(b, { data: LUMP(), view: 'simple', prem });
    ok(/Includes \$7,000 lump sum on Mar 12/.test(await p.innerText('#sv-home')), t + ': Home line');
    await p.click('#sv-home >> text=Includes $7,000'); await p.waitForTimeout(300);
    ok(await vis(p, '#sv-plan') && await p.getAttribute(L, 'aria-expanded') === 'true' && await p.evaluate(q => document.activeElement === document.querySelector(q), L), t + ': it opens the split on Plan');
    await p.evaluate(() => { showSection('dashboard'); showSection('strategy'); }); await p.waitForTimeout(200);
    const s0 = await split(p), txt0 = await p.innerText('#sv-strategy');
    ok(await p.getAttribute(L, 'aria-expanded') === 'false' && /Mar 12, 2027\s+Across \d debts\s+\$7,000/.test(txt0) && !/Was \$/.test(txt0), t + ': one closed line to start', txt0);
    await p.click(L); const rows = await p.$$eval('.sv-lump .sv-num', e => e.map(x => +x.innerText.replace(/[$,]/g, ''))), want = Object.values(s0).map(c => Math.round(c / 100)).sort((a, b) => b - a);
    ok(JSON.stringify(rows) === JSON.stringify(want), t + ': rows equal the saved split', { rows, want });
    ok((await p.$$('#sv-strategy >> text=Edit in Detailed')).length === (prem ? 1 : 0), t + ': Edit link only with Premium');
    await p.evaluate(() => svPlanOpened()); await p.evaluate(() => svStrat('avalanche')); await p.waitForTimeout(500);
    const s1 = await split(p), txt1 = await p.innerText('#sv-strategy');
    ok(JSON.stringify(s1) !== JSON.stringify(s0) && sum(s1) === sum(s0), t + ': (the strategy change moved the split, same total)', { s0, s1 });
    ok(await p.getAttribute(L, 'aria-expanded') === 'true' && /Split changed to fit this plan/.test(txt1) && (txt1.match(/Was \$/g) || []).length >= 2, t + ': it opens by itself and shows what it was', txt1);
    const was = await p.$$eval('.sv-lump', e => e.map(x => [x.querySelector('.sv-m'), x.querySelector('.sv-num')].map(y => y ? +y.innerText.replace(/[^\d]/g, '') : null)).map(x => x[0] === null ? x[1] : x[0]).reduce((a, c) => a + c, 0));
    ok(Math.abs(was - 7000) <= 2, t + ': the old amounts add up too', was);
    await p.click(L); await p.evaluate(() => render()); ok(await p.getAttribute(L, 'aria-expanded') === 'false', t + ': Hide sticks');
    await p.click('#sv-plan >> text=Undo changes'); await p.waitForTimeout(500);
    ok(JSON.stringify(await split(p)) === JSON.stringify(s0) && await p.evaluate(() => strategy === 'snowball') && !/Was \$|Undo changes/.test(await p.innerText('#sv-plan')), t + ': Undo puts strategy and split back to the cent', await split(p));
    await p.evaluate(() => svStrat('avalanche')); await p.evaluate(() => svStrat('optimized')); await p.evaluate(() => svStrat('snowball')); await p.waitForTimeout(300);
    const back = JSON.stringify(await split(p)) === JSON.stringify(s0);
    ok(back || /Undo changes/.test(await p.innerText('#sv-plan')), t + ': round trip through the buttons: same split, or Undo offered', { back });
    const id = await p.evaluate(() => { const ids = lumpSums.map(l => l.id); return { n: ids.length, u: new Set(ids).size, saved: JSON.parse(localStorage.getItem('debtfree_lumps') || localStorage.getItem('debtfree_lumpsums') || 'null') }; });
    ok(id.n === id.u, t + ': no duplicate entries');
    if (prem) { await p.evaluate(() => svLumpToggle('2027-03-12')); if (!(await p.$('#sv-strategy >> text=Edit in Detailed'))) await p.evaluate(() => svLumpToggle('2027-03-12'));
      await p.click('#sv-strategy >> text=Edit in Detailed'); await p.waitForTimeout(400);
      ok(await vis(p, '#lump-sum-list') && await vis(p, '#sv-peek'), 'Edit opens the planner in Detailed, with Back to Simple');
      await p.click('#sv-peek button'); ok(await vis(p, '#sv-home') && await p.evaluate(() => svView === 'simple'), 'and back'); }
    ok(!errs.length, t + ': no errors', errs); await ctx.close(); }
  { const { ctx, p } = await open(b, { data: LUMP({ lumpSums: [] }), view: 'simple', prem: true }); await p.evaluate(() => showSection('strategy'));
    ok(!/lump/i.test(await p.innerText('#sv-plan') + await p.innerText('#sv-home')), 'none planned: nothing about lump sums'); await ctx.close(); }
  { const many = ['2027-02-05', '2027-03-05', '2027-04-05', '2028-01-05', '2028-02-05'].map((d, i) => ({ id: 20 + i, debtId: i % 2 ? 1 : 3, amount: 100 + i, date: d, mode: 'manual' })).concat([{ id: 40, debtId: 1, amount: 999, date: '2026-12-01', mode: 'manual' }]);
    const { ctx, p } = await open(b, { data: LUMP({ lumpSums: many }), view: 'simple', prem: true }); await p.evaluate(() => showSection('strategy')); const t = await p.innerText('#sv-strategy'), h = await p.innerText('#sv-home').catch(() => '');
    ok((await p.$$('[id^="sv-lump-"]')).length === 3 && /And 2 more, \$207 in all/.test(t) && !/999/.test(t) && /To High <i>rate<\/i>/.test(t) && /Edit in Detailed/.test(t), 'five planned: three lines and a count; past ones left out; names escaped', t);
    await p.evaluate(() => showSection('dashboard')); ok(/Includes \$510 in planned lump sums/.test(await p.innerText('#sv-home')), 'Home totals them');
    await p.evaluate(() => { showSection('strategy'); svStrat('avalanche'); }); await p.waitForTimeout(300); ok(!/Was \$/.test(await p.innerText('#sv-plan')), 'splits set by hand never show as changed'); await ctx.close(); }

  console.log('Words, sizes, contrast');
  for (const [w, ts, theme, prem] of [[320, null, 'light', false], [344, 'xl', 'dark', false], [390, 'lg', 'light', true], [1280, null, 'dark', true]]) {
    const { ctx, p } = await open(b, { data: fx('test-primary.json'), prem, vp: { width: w, height: 860 }, ls: Object.assign({ debtfree_theme: theme }, ts ? { debtfree_text_size: ts } : {}) });
    await p.evaluate(t => { theme = t; applyTheme(); }, theme);
    const wide = [], ax = []; if (AXE) await p.addScriptTag({ content: AXE });
    for (const s of ['dashboard', 'strategy', 'settings', 'sheet']) {
      await p.evaluate(x => { if (x === 'sheet') { showSection('dashboard'); svAutoToggle(); svDebt(debts.find(d => d.balance > 0).id); } else showSection(x); if (x === 'strategy') { svLumps().forEach(g => { _svLumpOpen[g.date] = true; }); svRender(); } }, s); await p.waitForTimeout(450);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > w) wide.push([s, sw]);
      if (AXE) ax.push(...await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'], resultTypes: ['violations'] })).violations.map(v => v.id + ': ' + v.nodes[0].target.join(' '))));
      const txt = await p.evaluate(() => document.body.innerText); if (/you should|we recommend/i.test(txt)) ax.push('advice on ' + s);
      if (s !== 'settings' && /gumroad|license|website|google play|android/i.test(await p.evaluate(() => document.querySelector('#sv-home').innerText + document.querySelector('#sv-plan').innerText))) ax.push('store words on ' + s);
    }
    ok(!wide.length && !ax.length, w + 'px, ' + theme + (ts ? ', text ' + ts : '') + ': fits, axe clean, no advice or store names', { wide, ax }); await ctx.close();
  }
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
