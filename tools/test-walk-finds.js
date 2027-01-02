// What the first walkthrough found (v1.90.2). node tools/test-walk-finds.js (needs the 8911 server)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js'), HOME = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-fixtures/test-household.json')));
const debtsEq = (o, l) => l.every((b, i) => Math.abs(o[i + 1].bal - b) < 0.011);
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (c || d === undefined ? '' : ' ' + JSON.stringify(d))); };
(async () => {
  const b = await chromium.launch();
  const open = async (day, view, data) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'America/New_York' });
    await ctx.route(u => u.hostname !== 'localhost', r => /chart/.test(r.request().url()) ? r.fulfill({ path: CHART, contentType: 'application/javascript' }) : r.abort());
    await ctx.addInitScript(() => localStorage.setItem('debtfree_last_seen_version', '99.0.0'));
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date(day + 'T10:00:00-05:00') });
    await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(800);
    if (data) await p.evaluate(([d, v]) => { window.maybeShowRecap = window.maybeShowDueCheck = function () {}; exitDemo(true); localStorage.setItem('debtfree_setup_finish', 'done'); setView(v, 'settings'); applyBackupPayload(d); render(); document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); }, [data, view]);
    await p.waitForTimeout(300); return { ctx, p, errs };
  };
  const shown = p => p.evaluate(() => { const e = document.getElementById('celebrate-overlay'); return e.classList.contains('hidden') ? '' : e.innerText; });

  { const { ctx, p, errs } = await open('2027-01-05', 'simple', HOME);
    await p.locator('#sv-month [data-log]').first().scrollIntoViewIfNeeded(); const r = await p.locator('#sv-month [data-log]').first().boundingBox(), n = await p.evaluate(() => payments.length);
    for (let i = 0; i < 2; i++) { await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(90); }
    await p.waitForTimeout(300); ok(await p.evaluate(() => payments.length) === n + 1, 'a double tap on Log records one payment');
    await p.waitForTimeout(700); await p.locator('#sv-month [data-log]').first().click(); ok(await p.evaluate(() => payments.length) === n + 2, 'the next tap a moment later still works');
    const was = await p.evaluate(() => { dismissToast(); const m = monthsSooner(); window.__w = currentFreedomYM(); _removeDebtNow(4); return m; }); await p.waitForTimeout(400);
    ok(!(await shown(p)) && await p.evaluate(() => monthsSooner()) === was && await p.evaluate(() => currentFreedomYM() < window.__w), 'deleting a debt moves the date but celebrates nothing and adds no "months sooner"', [await shown(p), was, await p.evaluate(() => [monthsSooner(), window.__w, currentFreedomYM()])]);
    ok(!errs.length, 'no errors', errs); await ctx.close(); }

  { const { ctx, p } = await open('2027-01-16', 'detailed', HOME);
    const amt = () => p.evaluate(() => (dueCheckRows().find(r => r.id === 5) || {}).amount);
    ok(await amt() === 60, 'twice a month: the payment check offers the half that is due', await amt());
    ok(await p.evaluate(() => dueCheckRows().find(r => r.id === 1).amount) === 500, 'other debts keep the plan amount');
    await p.clock.setSystemTime(new Date('2027-01-29T10:00:00-05:00')); ok(await amt() === 120, 'both days passed: the whole payment', await amt());
    await p.evaluate(() => openYearReview(2026)); ok(/Owed on Dec 31/.test(await p.innerText('#rc-body')), 'last year: Owed on Dec 31');
    await p.evaluate(() => openYearReview(2027)); ok(/Owed now/.test(await p.innerText('#rc-body')), 'this year: Owed now'); await ctx.close(); }

  for (const kb of [844, 500]) { const { ctx, p } = await open('2027-01-05'); await p.setViewportSize({ width: 390, height: kb });
    await p.evaluate(() => startMyNumbers()); await p.waitForTimeout(600);
    const near = (q, box) => p.evaluate(([q, box]) => { const e = document.getElementById(box).getBoundingClientRect(), f = document.getElementById(q).getBoundingClientRect(); return e.height > 10 && e.top > 60 && e.bottom < innerHeight && f.top > 0 && f.bottom < innerHeight && e.bottom <= f.top; }, [q, box]);
    await p.fill('#debt-balance', '5000'); await p.click('#add-another-btn'); await p.waitForTimeout(700);
    ok(await near('debt-apr', 'add-debt-error'), kb + 'px: missing rate, message and box both on screen');
    await p.fill('#debt-apr', '24'); await p.click('#add-more > summary'); await p.evaluate(() => { const c = document.getElementById('debt-has-promo'); c.click(); }); await p.click('#add-another-btn'); await p.waitForTimeout(700);
    ok(await near('debt-post-promo-apr', 'add-debt-error'), kb + 'px: missing later rate, message and box both on screen');
    await p.fill('#debt-post-promo-apr', '24'); await p.click('#add-another-btn'); await p.waitForTimeout(500); ok(await p.evaluate(() => debts.length === 1 && getComputedStyle(document.getElementById('add-debt-error')).display === 'none'), kb + 'px: fixed, saved, message gone');
    await p.evaluate(() => { _addSessionDefer = false; openEditModal(debts[0].id); document.getElementById('edit-post-promo-apr').value = ''; saveEditDebt(); }); await p.waitForTimeout(700);
    ok(await near('edit-post-promo-apr', 'edit-debt-error'), kb + 'px: Edit does the same'); await ctx.close(); }

  { const { ctx, p } = await open('2027-01-05', 'simple', HOME);
    const t = await p.evaluate(() => { const pct = interestAvoidedPct(); shownMilestones = shownMilestones.filter(k => !/^c\.int/.test(k)); _msCauseAt.p = Date.now(); let got = null; const o = celebrateMilestone; celebrateMilestone = k => { got = k; }; checkMilestones(); celebrateMilestone = o; return [pct, got]; });
    ok(t[1] === 'c.int.' + [5, 10, 25, 50, 75, 90, 95].filter(x => x <= t[0]).pop(), 'the celebration is the highest step reached', t); await ctx.close(); }
  // Kevin, Jan 2: interest for everyone, Remove in Simple, ask before a surprising payoff
  { const old = JSON.parse(JSON.stringify(HOME)); old.accruals = old.debts.map((d, i) => ({ id: 300 + i, debtId: d.id, month: '2026-10', amount: 0, apr: 0, date: '2026-10-01' }));
    old.adjustments = [{ id: 400, debtId: 2, amount: 0.01, date: '2026-12-15', note: 'Statement balance' }]; old.payments = []; old.debts.forEach(d => { d.originalBalance = d.balance; }); old.debts[1].originalBalance -= 0.01;
    old.debts[3].autopay = false;
    const { ctx, p, errs } = await open('2027-01-05', 'simple', old);
    const st = () => p.evaluate(() => { const o = {}; debts.forEach(d => { const a = accruals.filter(x => x.debtId === d.id).reduce((t, x) => t + x.amount, 0), j = adjustments.filter(x => x.debtId === d.id).reduce((t, x) => t + x.amount, 0), y = payments.filter(x => x.debtId === d.id).reduce((t, x) => t + x.amount, 0);
      o[d.id] = { n: accruals.filter(x => x.debtId === d.id && x.amount > 0).map(x => x.month).join(), led: Math.abs(d.originalBalance + a + j - y - d.balance) < 0.011, bal: d.balance }; }); return o; });
    const before = await p.evaluate(() => { isPremium = false; const b = debts.map(d => d.balance); processInterestAccrual(); render(); return b; }), a = await st();
    ok(a[1].n === '2026-11,2026-12,2027-01' && a[1].bal > before[0], 'free: the missing months are added', a[1]);
    ok(a[2].n === '2027-01', 'a balance corrected in December only gets January', a[2]); ok(a[3].n === '', 'a 0% promo gets nothing');
    ok(Object.values(a).every(x => x.led), 'every balance still equals its history');
    const note = () => p.evaluate(() => { const e = document.getElementById('interest-note'); return e.checkVisibility() ? e.innerText : ''; });
    ok(/November to January/.test(await note()), 'Simple says so once', await note());
    await p.evaluate(() => { processInterestAccrual(); render(); }); ok((await st())[1].bal === a[1].bal, 'never added twice');
    await p.reload(); await p.waitForTimeout(900); ok(/Interest was added/.test(await note()), 'the note waits for an answer'); await p.evaluate(() => { document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); });
    await p.click('#interest-note .btn-ghost'); const c = await st(); ok(debtsEq(c, before) && !(await note()), 'Take it out puts every balance back', [c, before]);
    await p.clock.setSystemTime(new Date('2027-02-02T10:00:00-05:00')); await p.evaluate(() => { processInterestAccrual(); render(); });
    const f = await st(); ok(f[1].n === '2027-02' && !(await note()), 'February is added as usual, without a note', f[1]);
    ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const { ctx, p } = await open('2027-01-05'); const n = await p.evaluate(() => { const b = debts.map(d => d.balance); processInterestAccrual(); return [_demoMode, JSON.stringify(b) === JSON.stringify(debts.map(d => d.balance)), !document.getElementById('interest-note').hidden]; });
    ok(n.join() === 'true,true,false', 'the example never changes', n);
    const t = await p.evaluate(() => { exitDemo(true); const id = Date.now() * 1000 + 7; debts = sanitizeDebts([{ id, name: 'From a calculator', type: 'cc', balance: 1000, originalBalance: 1000, apr: 24, realApr: 24, regularApr: 24, minPayment: 40, loanType: 'revolving', includeInStrategy: true }]); accruals = []; processInterestAccrual(); return debts[0].balance; });
    ok(t === 1000, 'a balance typed in today gets no interest for this month', t); await ctx.close(); }

  { const { ctx, p, errs } = await open('2027-01-05', 'simple', HOME);
    await p.evaluate(() => svDebt(1)); const rows = await p.$$eval('#sv-sheet [aria-label^="Remove "]', x => x.length); ok(rows === 3, 'a debt in Simple lists its latest payments', rows);
    const b0 = await p.evaluate(() => [debts[0].balance, payments.length]); await p.click('#sv-sheet [aria-label^="Remove "]'); ok(/Remove this payment\?/.test(await p.innerText('#sv-sheet')), 'it asks first');
    await p.click('#sv-sheet >> text=Keep it'); ok(await p.evaluate(() => payments.length) === b0[1], 'Keep it changes nothing');
    await p.click('#sv-sheet [aria-label^="Remove "]'); await p.click('#sv-sheet .btn-danger'); const b1 = await p.evaluate(() => [debts[0].balance, payments.length]);
    ok(Math.abs(b1[0] - b0[0] - 460) < 0.01 && b1[1] === b0[1] - 1, 'Remove puts the balance back', [b0, b1]); await p.click('#sv-sheet .modal-close');

    const ask = () => p.evaluate(() => { const m = document.getElementById('payoff-modal'); return m.classList.contains('hidden') ? '' : document.getElementById('pf-body').textContent; });
    const quick = async (id, amt) => { await p.evaluate(([id, a]) => { openQuickLog(); document.getElementById('qlog-debt-select').value = id; document.getElementById('qlog-amount').value = a; quickLogPayment(); }, [id, amt]); return ask(); };
    const n0 = await p.evaluate(() => payments.length);
    ok(/You entered \$9,000\.00, but \$3,784\.41 is left/.test(await quick(2, '9000')), 'more than is left: asks', await ask()); await p.click('#payoff-modal .btn-ghost');
    ok(await p.evaluate(() => payments.length) === n0 && await p.evaluate(() => document.getElementById('qlog-amount').value) === '9000', 'Change the amount logs nothing and keeps the form');
    ok(/Your plan has \$110/.test(await quick(2, '3784.41')), 'the whole balance when the plan has $110: asks', await ask()); await p.click('#pf-yes');
    ok(await p.evaluate(() => debts[1].balance === 0), 'Yes logs it'); await p.evaluate(() => { closeCelebrate(); closeQuickLog(); });
    ok(await quick(1, '3000') === '', 'a big payment that leaves a balance is not questioned'); await p.evaluate(() => { debts[2].balance = 88; render(); }); ok(await quick(3, '88') === '', 'a last payment as planned is not questioned'); ok(!errs.length, 'no errors', errs); await ctx.close(); }
  { const { ctx, p } = await open('2027-01-05', 'simple', HOME);
    await p.click('#sv-home >> text=1 paid off'); await p.click('#sv-sheet >> text=Old gas card'); const t = await p.innerText('#sv-sheet');
    ok(/Paid off\./.test(t) && !/Log a payment|Not at this pace/.test(t) && /Remove/.test(t), 'Simple opens a paid-off debt, with its payments', t);
    await p.click('#sv-sheet [aria-label^="Remove "]'); await p.click('#sv-sheet .btn-danger'); ok(await p.evaluate(() => debts[5].balance === 640 && /Old gas card/.test(document.getElementById('sv-home').innerText)), 'removing the payoff brings the debt back');
    const m = await p.evaluate(() => { logPaymentCore(2, debts[1].balance, localDateStr()); closeCelebrate(); openClosedDebtModal(2); return [document.getElementById('cdm-amount').value, document.getElementById('cdm-dest-note').textContent]; });
    ok(m[0] === '3784.41' && /doesn.t change the other card/.test(m[1]), 'a transfer starts at what was moved, and says the other card is not changed', m); await ctx.close(); }
  { // a new phone: the example is showing, and the person restores their file
    const c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(1200);
    const st = () => p.evaluate(() => [_demoMode, debts.length, JSON.parse(localStorage.getItem('debtfree_debts') || '[]').length]);
    ok((await st())[0] === true, 'a new phone shows the example');
    await p.setInputFiles('input[onchange*="importData"]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await p.waitForTimeout(500);
    ok((await st())[0] === true, 'a file that is not a backup leaves the example alone');
    await p.setInputFiles('input[onchange*="importData"]', require('path').join(__dirname, '../test-fixtures/test-household.json')); await p.waitForTimeout(900);
    ok(/Backup restored: 6 debts/.test(await p.innerText('#toast-root')), 'restoring says so');
    await p.reload(); await p.waitForTimeout(1200); const a = await st(); ok(!a[0] && a[1] === 6 && a[2] === 6, 'a backup restored over the example is still there at the next open', a); await c.close(); }
  { const { ctx, p } = await open('2027-01-05', 'simple', HOME); await p.evaluate(() => svDebt(1)); let inside = true;
    for (const k of ['Tab', 'Shift+Tab']) for (let i = 0; i < 12; i++) { await p.keyboard.press(k); inside = inside && await p.evaluate(() => !!document.activeElement.closest('#sv-sheet')); }
    ok(inside, 'Tab stays inside an open pop-up, both ways'); await ctx.close(); }
  for (const view of ['simple', 'detailed']) { const { ctx, p } = await open('2027-01-05', view, HOME);
    const r = await p.evaluate(() => { debts.forEach(d => { if (d.balance > 0) { payments.push({ id: nextId++, debtId: d.id, debtName: d.name, amount: d.balance, date: '2027-01-04', eliminated: true }); d.balance = 0; } }); lumpSums = []; save(); render();
      return [document.getElementById('stat-date').textContent, document.getElementById('stat-months').textContent, document.getElementById('sv-plan').textContent, document.getElementById('stat-range').checkVisibility()]; });
    ok(r[0] === 'Debt-free' && r[1] === 'all paid off' && (view !== 'simple' || /Every debt here is paid off/.test(r[2])) && !r[3], 'everything paid off reads as a finish, ' + view, r); await ctx.close(); }
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
