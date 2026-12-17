// v1.84.0 — Update from a statement. Picks the right debt (lender, type,
// balance) or asks; shows only what was read and differs; nothing changes
// until Update; the balance goes in as of the statement date so payments
// logged since still count (ledger identity holds); the rate after a 0% promo
// updates the post-promo rate and leaves the promo alone; mortgage minimum
// leaves out escrow; Undo puts every field back; one real end-to-end read of
// a made-up statement through the OCR; Android Share hand-off through sw.js.
// Statements here are made up and drawn in the browser. Needs the repo served
// (PORT, default 8911).
const { chromium } = require('playwright');
const path = require('path'), os = require('os');
const PORT = process.env.PORT || 8911;
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 500) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({}, base, { id: 1, name: 'Citi Double Cash', issuer: 'citi', balance: 4100, originalBalance: 4100, apr: 21.99, realApr: 21.99, regularApr: 21.99, originalApr: 21.99, minPayment: 80, dueDay: 12, creditLimit: 7000 }),
  Object.assign({}, base, { id: 2, name: 'Discover it', issuer: 'discover', balance: 3000, originalBalance: 3000, apr: 0, realApr: 26.99, regularApr: 26.99, minPayment: 60, dueDay: 5,
    hasPromo: true, promoApr: 0, promoEnd: '2027-06-30', postPromoApr: 26.99 }),
  Object.assign({}, base, { id: 3, name: 'House', balance: 212900, originalBalance: 212900, apr: 5.25, realApr: 5.25, regularApr: 5.25, minPayment: 1200, dueDay: 1, type: 'mortgage', loanType: 'installment', includeInStrategy: false }),
  Object.assign({}, base, { id: 4, name: 'Chase Freedom', issuer: 'chase', balance: 900, originalBalance: 900, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 35, dueDay: 20 }),
  Object.assign({}, base, { id: 5, name: 'Chase Sapphire', issuer: 'chase', balance: 2500, originalBalance: 2500, apr: 22.99, realApr: 22.99, regularApr: 22.99, minPayment: 50, dueDay: 22 })
];
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 400, height: 860 }, serviceWorkers: o.sw ? 'allow' : 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, pays]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d),
      debtfree_payments: JSON.stringify(pays), debtfree_lumpsums: '[]', debtfree_extra: '200', debtfree_strategy: 'avalanche' }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [o.debts || DEBTS, o.payments || []]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(2026, 11, 16, 10) });
  await p.goto('http://localhost:' + PORT + '/app/dashboard.html'); await p.waitForTimeout(2000);
  await p.evaluate(() => { window.openDueCheck = function () {}; document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; });
  return { ctx, p, errs };
}
const ledger = () => debts.map(d => {
  const paid = payments.filter(x => x.debtId === d.id && !x.pending).reduce((s, x) => s + x.amount, 0);
  const acc = accruals.filter(x => x.debtId === d.id).reduce((s, x) => s + x.amount, 0);
  const adj = adjustments.filter(x => x.debtId === d.id).reduce((s, x) => s + x.amount, 0);
  return Math.abs(round2(d.originalBalance + acc + adj - paid) - d.balance) < 0.01;
}).every(Boolean);

(async () => {
  const b = await chromium.launch();
  // Logged after the statement date: must still count.
  let { ctx, p, errs } = await open(b, { payments: [{ id: 50, debtId: 1, debtName: 'Citi Double Cash', amount: 150, date: '2026-12-10', note: '' }] });
  await p.evaluate(() => { debts[0].balance = 3950; save(); });

  console.log('Matching');
  let v = await p.evaluate(() => ({
    citi: stmtMatch({ lender: 'Citi', kind: 'card', balance: 4321 }),
    disc: stmtMatch({ lender: 'DISCOVER', kind: 'card', balance: 2900 }),
    house: stmtMatch({ lender: 'Riverside Savings Bank', kind: 'mortgage', balance: 212400 }),
    chase: stmtMatch({ lender: 'Chase', kind: 'card', balance: 2400 }),
    chaseSame: stmtMatch({ lender: 'Chase', kind: 'card', balance: 50000 }),
    none: stmtMatch({ lender: null, kind: 'card', balance: 4000 })
  }));
  ok(v.citi === 1 && v.disc === 2, 'lender picks the debt (Citi, Discover)', v);
  ok(v.house === null, 'a lender the app can’t tie to a debt: asks rather than guesses', v);
  ok(v.chase === 5, 'two Chase cards: the balance decides', v);
  ok(v.chaseSame === null, 'two Chase cards and no balance clue: asks', v);
  ok(v.none === null, 'no lender read: asks', v);

  console.log('Review: card');
  await p.evaluate(() => { _stmtFound = { lender: 'Citi', kind: 'card', balance: 4321.09, minimum: 87, dueDate: '2026-12-15', apr: 22.49, creditLimit: 8000, statementDate: '2026-12-01' }; _stmtReview(stmtMatch(_stmtFound)); });
  v = await p.evaluate(() => ({ open: !document.getElementById('stmt-modal').classList.contains('hidden'), pick: document.getElementById('stmt-pick').value,
    rows: [...document.querySelectorAll('.stmt-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()), go: document.getElementById('stmt-go').textContent,
    bal: debts[0].balance, min: debts[0].minPayment }));
  ok(v.open && v.pick === '1', 'review opens on the matched debt', v.pick);
  ok(v.rows.length === 5 && /Balance on Dec 1, 2026 \$4,100\.00 → \$4,321\.09/.test(v.rows[0]) && /\$150 logged since then still counts/.test(v.rows[0]), 'balance compared as of the statement date ($3,950 now + $150 logged since)', v.rows[0]);
  ok(/Minimum payment \$80\.00 → \$87\.00/.test(v.rows[1]) && /22\.49%/.test(v.rows[2]) && /12th → 15th/.test(v.rows[3]) && /\$8,000\.00/.test(v.rows[4]), 'minimum, rate, due day and limit offered', v.rows);
  ok(v.bal === 3950 && v.min === 80 && v.go === 'Update Citi Double Cash', 'nothing changed yet; button names the debt', v);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden):not(#stmt-modal)').forEach(m => m.classList.add('hidden')); document.querySelector('.stmt-row:nth-child(5) input').click(); });   // untick credit limit
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden):not(#stmt-modal)').forEach(m => m.classList.add('hidden')); document.getElementById('stmt-go').click(); });
  v = await p.evaluate((L) => { const d = debts[0]; return { bal: d.balance, min: d.minPayment, apr: [d.apr, d.realApr, d.regularApr], due: d.dueDay, lim: d.creditLimit, est: d.minEstimated,
    adj: adjustments.filter(a => a.debtId === 1).map(a => [a.amount, a.date, a.note]), ledger: eval(L)(), toast: (document.querySelector('#toast-root .toast') || {}).textContent,
    ev: window.__events.filter(e => e[0] === 'stmt_saved').map(e => e[1]) }; }, '(' + ledger.toString() + ')');
  ok(Math.abs(v.bal - 4171.09) < 0.005, 'balance: statement $4,321.09 minus the $150 logged since = $4,171.09', v.bal);
  ok(v.adj.length === 1 && Math.abs(v.adj[0][0] - 221.09) < 0.005 && v.adj[0][1] === '2026-12-01', 'one adjustment, dated the statement day', v.adj);
  ok(v.ledger, 'ledger identity holds for every debt');
  ok(v.min === 87 && v.est === false && v.apr.every(x => x === 22.49) && v.due === 15 && v.lim === 7000, 'ticked fields changed; unticked limit kept', v);
  ok(/Citi Double Cash updated from its statement/.test(v.toast) && v.ev.length === 1 && v.ev[0].fields === 4 && v.ev[0].balance === 'yes', 'toast with Undo; stmt_saved counts only', v.ev);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); document.querySelector('#toast-root .toast-undo').click(); });
  v = await p.evaluate((L) => { const d = debts[0]; return { bal: d.balance, min: d.minPayment, apr: d.apr, due: d.dueDay, adj: adjustments.filter(a => a.debtId === 1).length, ledger: eval(L)(), chk: _stmtChecks()[1] || null }; }, '(' + ledger.toString() + ')');
  ok(v.bal === 3950 && v.min === 80 && v.apr === 21.99 && v.due === 12 && v.adj === 0 && v.ledger && v.chk === null, 'Undo puts every field back', v);

  console.log('Review: 0% promo card');
  await p.evaluate(() => { _stmtFound = { lender: 'Discover', kind: 'card', balance: 3000, minimum: 60, apr: 28.24, promo: { apr: 0, until: '2027-06-30' }, statementDate: '2026-12-02' }; _stmtReview(2); });
  v = await p.evaluate(() => [...document.querySelectorAll('.stmt-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  ok(v.length === 1 && /Rate after the promo 26\.99% → 28\.24%/.test(v[0]) && /0% promo stays/.test(v[0]), 'only the rate after the promo is offered; balance and minimum match', v);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden):not(#stmt-modal)').forEach(m => m.classList.add('hidden')); document.getElementById('stmt-go').click(); });
  v = await p.evaluate(() => { const d = debts[1]; return [d.apr, d.promoApr, d.promoEnd, d.postPromoApr, d.realApr, d.hasPromo]; });
  ok(v[0] === 0 && v[1] === 0 && v[2] === '2027-06-30' && v[3] === 28.24 && v[4] === 28.24 && v[5] === true, 'promo untouched; later rate updated', v);

  console.log('Review: mortgage, pick by hand');
  await p.evaluate(() => { _stmtFound = { lender: 'Riverside Savings Bank', kind: 'mortgage', balance: 212400, minimum: 1689.25, escrow: 450, apr: 5.25, dueDate: '2026-12-01', statementDate: '2026-11-15' }; _stmtReview(stmtMatch(_stmtFound)); });
  v = await p.evaluate(() => ({ pick: document.getElementById('stmt-pick').value, rows: document.querySelectorAll('.stmt-row').length, dis: document.getElementById('stmt-go').disabled }));
  ok(v.pick === '' && v.rows === 0 && v.dis, 'no match: asks which debt, Update disabled', v);
  await p.selectOption('#stmt-pick', '3');
  v = await p.evaluate(() => [...document.querySelectorAll('.stmt-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  ok(v.length === 2 && /Minimum payment \$1,200\.00 → \$1,239\.25/.test(v[1]) && /minus \$450\.00 escrow/.test(v[1]), 'mortgage minimum leaves out escrow', v);

  console.log('Older statement, nothing new');
  await p.evaluate(() => { closeStmt(); applyStatement(4, 900, '2026-12-05'); _stmtFound = { lender: 'Chase', kind: 'card', balance: 850, statementDate: '2026-11-05', minimum: 35, apr: 24.99 }; _stmtReview(4); });
  v = await p.evaluate(() => [...document.querySelectorAll('.stmt-row')].map(r => [r.innerText.replace(/\s+/g, ' ').trim(), r.querySelector('input').checked]));
  ok(v.length === 1 && /older than the statement you used on Dec 5, 2026/.test(v[0][0]) && v[0][1] === false, 'an older statement’s balance is offered unticked, with why', v);
  await p.evaluate(() => { _stmtFound = { lender: 'Chase', kind: 'card', balance: 900, minimum: 35, apr: 24.99, statementDate: '2026-12-05' }; _stmtReview(4); });
  v = await p.evaluate(() => (document.querySelector('.stmt-same') || {}).textContent);
  ok(/already matches Chase Freedom/.test(v || ''), 'everything matches: says so', v);
  await p.evaluate(() => { _stmtFound = {}; _stmtReview(4); });
  v = await p.evaluate(() => (document.querySelector('.stmt-same') || {}).textContent);
  ok(/Nothing could be read/.test(v || ''), 'nothing read: says so', v);
  await p.evaluate(() => closeStmt());

  console.log('Entry points');
  v = await p.evaluate(() => { bnavPlus(); return [...document.querySelectorAll('#plus-sheet .plus-btn')].map(x => x.textContent); });
  ok(v.some(t => /Update from a statement/.test(t)), '+ sheet offers Update from a statement', v);
  await p.evaluate(() => plusDo('stmt'));
  v = await p.evaluate(() => ({ t: document.getElementById('scan-title').textContent, mode: _stmtMode, open: !document.getElementById('scan-sheet').classList.contains('hidden') }));
  ok(v.open && v.t === 'Update from a statement' && v.mode && v.mode.debtId === null, 'it opens the reader in update mode', v);
  await p.evaluate(() => { closeScan(); openScan(); });
  v = await p.evaluate(() => ({ t: document.getElementById('scan-title').textContent, mode: _stmtMode }));
  ok(v.t === 'Fill from a statement' && v.mode === null, 'opening it from Add a Debt afterwards is the add flow again', v);
  await p.evaluate(() => closeScan());
  await p.evaluate(() => { openDueLater(1); _laterId = 1; document.querySelector('button[onclick*="openStmtUpdate(_i"]').click(); });
  v = await p.evaluate(() => ({ mode: _stmtMode, open: !document.getElementById('scan-sheet').classList.contains('hidden') }));
  ok(v.open && v.mode && v.mode.debtId === 1, 'This Month row ⋯: reads for that debt', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('End to end: a drawn statement through the reader');
  const pg = await b.newPage({ viewport: { width: 1206, height: 1400 } });
  await pg.setContent(`<!doctype html><html><body style="margin:0;font:22px Arial,sans-serif;color:#111;background:#fff;width:1206px"><div style="padding:40px">
<div style="font-size:34px;font-weight:bold">CITI</div>
<table style="width:560px;margin-top:30px"><tr><td>New balance</td><td align=right>$4,321.09</td></tr><tr><td>Minimum payment due</td><td align=right>$87.00</td></tr>
<tr><td>Payment due date</td><td align=right>12/15/2026</td></tr><tr><td>Credit limit</td><td align=right>$8,000</td></tr></table>
<p style="margin-top:30px">Minimum Payment Warning: If you make only the minimum payment each period, you will pay more in interest.</p>
<div style="margin-top:40px;font-weight:bold">Interest charge calculation</div>
<table style="width:1100px;margin-top:10px"><tr><td>Balance type</td><td>APR</td><td>Balance</td></tr><tr><td>Standard Purch</td><td>22.49% (V)</td><td>$4,321.09</td></tr></table></div></body></html>`);
  const shot = path.join(os.tmpdir(), 'df-stmtupd-' + process.pid + '.png');
  await pg.screenshot({ path: shot, fullPage: true }); await pg.close();
  ({ ctx, p, errs } = await open(b));
  await p.evaluate(() => openStmtUpdate(null, 'plus'));
  await p.setInputFiles('#scan-files', [shot]);
  await p.waitForFunction(() => !document.getElementById('stmt-modal').classList.contains('hidden') || document.getElementById('scan-error').style.display === 'block', null, { timeout: 120000 });
  v = await p.evaluate(() => ({ pick: document.getElementById('stmt-pick').value, rows: [...document.querySelectorAll('.stmt-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
    scanHidden: document.getElementById('scan-sheet').classList.contains('hidden'), addTouched: document.getElementById('debt-balance').value }));
  ok(v.scanHidden && v.pick === '1', 'read on the device, matched to the Citi card', v);
  ok(v.rows.some(r => /\$4,321\.09/.test(r)) && v.rows.some(r => /22\.49%/.test(r)) && v.rows.some(r => /\$87\.00/.test(r)), 'balance, rate and minimum offered from the screenshot', v.rows);
  ok(v.addTouched === '', 'the Add a Debt form is left alone', v.addTouched);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('Android Share hand-off (service worker)');
  ({ ctx, p, errs } = await open(b, { sw: true }));
  await p.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
  await p.reload(); await p.waitForTimeout(1500);
  const res = await p.evaluate(async () => {
    const blob = await (await fetch('/assets/icons/icon-192.png')).blob();
    const fd = new FormData(); fd.append('shots', new File([blob], 'a.png', { type: 'image/png' })); fd.append('shots', new File(['x'], 'b.txt', { type: 'text/plain' }));
    const r = await fetch('/app/share-statement', { method: 'POST', body: fd, redirect: 'manual' });
    const c = await caches.open('debtfree-share'); const keys = await c.keys();
    const fd2 = new FormData(); fd2.append('shots', new File([blob], 'b.png', { type: 'image/png' }));
    const r2 = await fetch('/app/share-statement?source=twa', { method: 'POST', body: fd2 });
    const fd3 = new FormData(); fd3.append('shots', new File([blob], 'c.png', { type: 'image/png' }));
    const r3 = await fetch('/app/share-statement', { method: 'POST', body: fd3 });
    const c2 = await caches.open('debtfree-share');
    return { type: r.type, status: r.status, keys: keys.map(k => new URL(k.url).pathname), play: r2.url, web: r3.url, left: (await c2.keys()).length };
  });
  ok(res.keys.join() === '/__share/0', 'shared images held in the share cache (non-images dropped)', res);
  ok(res.type === 'opaqueredirect' || res.status === 303, 'answers with a redirect to the app', res);
  ok(/\/app\/dashboard\.html\?source=twa$/.test(res.play.split('#')[0]), 'from the Play app (?source=twa) the redirect keeps source=twa, so Gumroad stays hidden', res.play);
  ok(/\/app\/dashboard\.html$/.test(res.web.split('#')[0]), 'from the website: plain app address', res.web);
  v = await p.evaluate(async () => { window.runScan = function (inp) { window.__got = inp.files.length; }; location.hash = '#share-statement'; await stmtFromShare();
    const c = await caches.open('debtfree-share'); return { got: window.__got, left: (await c.keys()).length, mode: _stmtMode, hash: location.hash }; });
  ok(v.got === 1 && v.left === 0 && v.mode && v.hash === '', 'the app reads them, empties the cache, opens the update flow', v);
  const man = await p.evaluate(async () => (await (await fetch('/manifest.json')).json()).share_target);
  ok(man && man.action === '/app/share-statement' && man.method === 'POST' && man.params.files[0].accept[0] === 'image/*', 'manifest declares the share target', man);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
