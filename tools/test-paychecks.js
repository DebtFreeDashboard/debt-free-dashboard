// v1.82.0 — Paychecks. The plan stays monthly; this view groups this month's
// payments by the paycheck they come after. Checks the payday maths for each
// schedule (month ends, February, daylight saving, year end), that the view's
// totals add up to exactly what This Month still plans, logging, autopay, debts
// with no due day, the setup question and its per-paycheck line, backups and
// sync, escaping, and a 344px phone. The clock is fixed at Wed Dec 16, 2026.
// Needs the repo on 8911.
const { chromium } = require('playwright');
const path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 400) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({ id: 1, name: 'Visa', balance: 6200, originalBalance: 8000, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 160, dueDay: 3 }, base),
  Object.assign({ id: 2, name: 'Car loan', balance: 11400, originalBalance: 18000, apr: 7.9, realApr: 7.9, regularApr: 7.9, minPayment: 310, dueDay: 18, type: 'auto', loanType: 'installment' }, base),
  Object.assign({ id: 3, name: 'Store <b>card</b>', balance: 1450, originalBalance: 2000, apr: 29.99, realApr: 29.99, regularApr: 29.99, minPayment: 45, dueDay: 25 }, base)
];
const NOW = new Date(2026, 11, 16, 10, 0, 0);
async function open(b, opts) {
  opts = opts || {};
  const ctx = await b.newContext({ viewport: opts.vp || { width: 400, height: 860 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, extra]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries(Object.assign({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d),
      debtfree_payments: '[]', debtfree_lumpsums: '[]', debtfree_extra: '250', debtfree_strategy: 'avalanche', debtfree_premium: '0' }, extra || {}))
      .forEach(([k, v]) => localStorage.setItem(k, v));
  }, [opts.debts || DEBTS, opts.ls]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: NOW });
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(2200);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.openDueCheck = function () {}; window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; });
  return { ctx, p, errs };
}
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);

  console.log('Payday maths');
  const m = await p.evaluate(() => {
    const L = (a, z, s) => paydaysBetween(a, z, s).map(d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    return {
      weekly: L(new Date(2026, 11, 1), new Date(2027, 0, 1), { freq: 'weekly', anchor: '2026-12-04' }),
      weeklyPast: L(new Date(2026, 11, 1), new Date(2027, 0, 1), { freq: 'weekly', anchor: '2025-01-03' }),
      biweekly: L(new Date(2026, 11, 1), new Date(2027, 0, 1), { freq: 'biweekly', anchor: '2026-12-04' }),
      biweeklyFuture: L(new Date(2026, 11, 1), new Date(2027, 0, 1), { freq: 'biweekly', anchor: '2027-03-12' }),
      dst: L(new Date(2027, 2, 1), new Date(2027, 3, 1), { freq: 'biweekly', anchor: '2027-02-26' }),
      dstFall: L(new Date(2027, 9, 25), new Date(2027, 10, 20), { freq: 'weekly', anchor: '2027-01-01' }),
      semi1: L(new Date(2027, 1, 1), new Date(2027, 2, 1), { freq: 'semimonthly', days: [1, 15] }),
      semiLast: L(new Date(2027, 1, 1), new Date(2027, 2, 1), { freq: 'semimonthly', days: [15, 31] }),
      semiLeap: L(new Date(2028, 1, 1), new Date(2028, 2, 1), { freq: 'semimonthly', days: [15, 31] }),
      monthly31: L(new Date(2027, 0, 1), new Date(2027, 4, 1), { freq: 'monthly', anchor: '2026-12-31' }),
      yearEnd: L(new Date(2026, 11, 20), new Date(2027, 0, 20), { freq: 'biweekly', anchor: '2026-12-18' }),
      next: iso2(nextPayday(new Date(2026, 11, 16), { freq: 'biweekly', anchor: '2026-12-04' })),
      nextToday: iso2(nextPayday(new Date(2026, 11, 18), { freq: 'biweekly', anchor: '2026-12-04' })),
      san: [sanitizePay({ freq: 'nope' }), sanitizePay({ freq: 'weekly', anchor: 'x' }), sanitizePay({ freq: 'semimonthly', days: [3, 9] }), sanitizePay(null), sanitizePay({ freq: 'monthly', anchor: '2026-12-31', junk: '<b>' })],
      per: [planPerPaycheck({ freq: 'weekly', anchor: '2026-12-04' }), planPerPaycheck({ freq: 'biweekly', anchor: '2026-12-04' }), planPerPaycheck({ freq: 'semimonthly', days: [1, 15] }), planPerPaycheck({ freq: 'monthly', anchor: '2026-12-01' })]
    };
    function iso2(d) { return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : null; }
  });
  ok(m.weekly.join() === '2026-12-04,2026-12-11,2026-12-18,2026-12-25', 'weekly from Fri Dec 4: four Fridays in December', m.weekly);
  ok(m.weeklyPast.join() === m.weekly.join(), 'an anchor two years back gives the same Fridays', m.weeklyPast);
  ok(m.biweekly.join() === '2026-12-04,2026-12-18', 'every two weeks from Dec 4: Dec 4 and 18', m.biweekly);
  ok(m.biweeklyFuture.join() === '2026-12-04,2026-12-18', 'an anchor in the future works backwards', m.biweeklyFuture);
  ok(m.dst.join() === '2027-03-12,2027-03-26', 'across the March clock change: still Fridays', m.dst);
  ok(m.dstFall.every(d => new Date(d + 'T12:00:00').getDay() === 5), 'across the November clock change: still Fridays', m.dstFall);
  ok(m.semi1.join() === '2027-02-01,2027-02-15', 'twice a month, 1st and 15th', m.semi1);
  ok(m.semiLast.join() === '2027-02-15,2027-02-28', '15th and last day: Feb 28 in 2027', m.semiLast);
  ok(m.semiLeap.join() === '2028-02-15,2028-02-29', '15th and last day: Feb 29 in 2028', m.semiLeap);
  ok(m.monthly31.join() === '2027-01-31,2027-02-28,2027-03-31,2027-04-30', 'monthly on the 31st: last day of shorter months', m.monthly31);
  ok(m.yearEnd.join() === '2027-01-01,2027-01-15', 'across the year end', m.yearEnd);
  ok(m.next === '2026-12-18' && m.nextToday === '2026-12-18', 'next payday (a payday counts on its own day)', [m.next, m.nextToday]);
  ok(m.san[0] === null && m.san[1] === null && JSON.stringify(m.san[2]) === '{"freq":"semimonthly","days":[15,31]}' && m.san[3] === null
     && JSON.stringify(m.san[4]) === '{"freq":"monthly","anchor":"2026-12-31"}', 'bad schedules are dropped; stray fields are not kept', m.san);
  const tot = 160 + 310 + 45 + 250;
  ok(m.per[0].total === Math.round(tot * 12 / 52) && m.per[1].total === Math.round(tot * 12 / 26) && m.per[2].total === Math.round(tot * 12 / 24) && m.per[3].total === tot
     && m.per[1].extra === Math.round(250 * 12 / 26), 'per paycheck: (minimums + extra) x 12 / paychecks a year', m.per);

  console.log('View, no schedule');
  await p.evaluate(() => setTmView('pay'));
  let v = await p.evaluate(() => ({ html: document.getElementById('upcoming-body').innerHTML, on: document.getElementById('tmv-pay').getAttribute('aria-pressed'),
    chips: [...document.querySelectorAll('#upcoming-body .pay-chips button')].map(x => x.textContent), ev: window.__events.filter(e => e[0] === 'tm_view').map(e => e[1].view) }));
  ok(/How often are you paid/.test(v.html) && v.chips.join('|') === 'Weekly|Every 2 weeks|Twice a month|Monthly', 'Paychecks with no schedule asks the one question', v.chips);
  ok(v.on === 'true' && v.ev.join() === 'pay', 'the switch shows Paychecks pressed and sends tm_view pay');
  await p.click('#upcoming-body .pay-chips button:has-text("Every 2 weeks")');
  v = await p.evaluate(() => ({ s: paySchedule, line: document.getElementById('pay-draft-line').textContent }));
  ok(v.s === null && /Upcoming paydays: Fri, Dec 18 · Fri, Jan 1 · Fri, Jan 15/.test(v.line), 'a choice shows its paydays and saves nothing yet', v);
  await p.click('#pay-save');
  await p.waitForTimeout(200);
  v = await p.evaluate(() => ({ s: paySchedule, ls: localStorage.getItem('debtfree_pay'), ev: window.__events.filter(e => e[0] === 'pay_set').map(e => e[1]) }));
  ok(v.s && v.s.freq === 'biweekly' && v.s.anchor === '2026-12-18' && JSON.parse(v.ls).anchor === '2026-12-18', 'Every 2 weeks starts from the next Friday (Dec 18) and is stored', v.s);
  ok(v.ev.length === 1 && v.ev[0].freq === 'biweekly' && v.ev[0].via === 'view' && v.ev[0].first === 'yes', 'pay_set sends freq, via and first only', v.ev);

  console.log('View, every two weeks from Dec 4');
  await p.evaluate(() => setPaySchedule({ freq: 'biweekly', anchor: '2026-12-04' }, 'view'));
  const model = () => p.evaluate(() => {
    const mm = tmPaychecks(), sp = stillPlannedThisMonth(true);
    return { wins: mm.pays.map(w => ({ d: w.date.getDate() + '/' + (w.date.getMonth() + 1), cur: w.current, past: w.past, total: Math.round(w.total * 100) / 100,
      now: Math.round(w.items.filter(it => it.open && !it.delta).reduce((t, it) => t + it.amount, 0) * 100) / 100,   // this month's part (v1.87.0: a paycheck can run into the next)
      items: w.items.filter(it => !it.delta).map(it => [it.name, it.status, Math.round(it.amount * 100) / 100, it.open]) })), inMonth: mm.inMonth, any: mm.anyTime.map(r => [r.name, r.amount]),
      spTotal: sp ? Math.round(sp.total * 100) / 100 : 0, sp: sp ? sp.rows.map(r => [r.name, Math.round(r.amount * 100) / 100]) : [] };
  });
  let md = await model();
  ok(md.wins.map(w => w.d).join() === '20/11,4/12,18/12' && md.inMonth === 2, 'windows: Nov 20 (covers Dec 1-3), Dec 4, Dec 18; two paydays in December', md.wins.map(w => w.d));
  ok(md.wins[1].cur && !md.wins[2].cur && md.wins[0].past, 'Dec 16 is in the Dec 4 paycheck; Nov 20 is past');
  ok(md.wins[0].items.map(i => i[0]).join() === 'Visa' && md.wins[1].items.length === 0 && md.wins[2].items.map(i => i[0]).join() === 'Car loan,Store <b>card</b>',
     'Visa (3rd) after Nov 20; Car loan (18th) and Store card (25th) after Dec 18', md.wins.map(w => w.items.map(i => i[0])));
  const sumW = Math.round((md.wins.reduce((t, w) => t + w.now, 0) + md.any.reduce((t, r) => t + r[1], 0)) * 100) / 100;
  ok(Math.abs(sumW - md.spTotal) < 0.02, 'paychecks add up to exactly what This Month still plans ($' + md.spTotal + ')', [sumW, md.spTotal, md.sp, md.wins]);
  const visaPlan = md.sp.find(r => r[0] === 'Visa');
  ok(visaPlan && Math.abs(md.wins[0].items[0][2] - visaPlan[1]) < 0.02, 'Visa carries the plan’s extra on its due day (avalanche target)', [md.wins[0].items[0], visaPlan]);
  v = await p.evaluate(() => ({ html: document.getElementById('upcoming-body').innerHTML, b: document.querySelectorAll('#upcoming-body .pay-win b').length,
    sum: (document.querySelector('.pay-sum') || {}).textContent, foot: (document.querySelector('.pay-foot') || {}).textContent }));
  ok(/Store &lt;b&gt;card&lt;\/b&gt;/.test(v.html) && v.b === 0, 'debt names are escaped');
  ok(/December has 2 paydays/.test(v.sum) && /about \$353 per paycheck \(\$115 of it extra\)/.test(v.sum), 'summary line: paydays this month and the plan per paycheck', v.sum);
  ok(/Paid every 2 weeks · next Fri, Dec 18/.test(v.foot) && /Change/.test(v.foot), 'foot names the schedule and offers Change', v.foot);
  ok(!/you should|we recommend|set aside/i.test(v.html), 'no advice wording');

  console.log('Logging');
  await p.evaluate(() => { const sp = stillPlannedThisMonth(true); const r = sp.rows.find(x => x.name === 'Visa');
    payments.push({ id: 900, debtId: 1, debtName: 'Visa', amount: r.amount, date: '2026-12-02', note: '' }); debts[0].balance -= r.amount; save(); render(); });
  md = await model();
  ok(md.wins[0].items[0][1] === 'done' && md.wins[0].total === 0, 'Visa paid in full: marked logged, its paycheck has nothing left', md.wins[0]);
  const sum2 = Math.round((md.wins.reduce((t, w) => t + w.now, 0) + md.any.reduce((t, r) => t + r[1], 0)) * 100) / 100;
  ok(Math.abs(sum2 - md.spTotal) < 0.02, 'still adds up after logging', [sum2, md.spTotal]);

  console.log('Twice a month, 15th and last day');
  await p.evaluate(() => setPaySchedule({ freq: 'semimonthly', days: [15, 31] }, 'view'));
  md = await model();
  ok(md.wins.map(w => w.d).join() === '30/11,15/12,31/12', 'windows: Nov 30, Dec 15, Dec 31', md.wins.map(w => w.d));
  ok(md.wins[1].cur && md.wins[1].items.map(i => i[0]).join() === 'Car loan,Store <b>card</b>', 'Car loan and Store card both come after the Dec 15 paycheck', md.wins[1].items);

  await ctx.close();

  console.log('Autopay, no due day, Premium bill');
  const D2 = JSON.parse(JSON.stringify(DEBTS));
  D2[1].autopay = true; D2[1].autopaySince = '2026-12-01'; delete D2[2].dueDay;
  ({ ctx, p, errs } = await open(b, { debts: D2, ls: { debtfree_pay: JSON.stringify({ freq: 'monthly', anchor: '2026-12-01' }), debtfree_tm_view: 'pay',
    debtfree_premium: '1', debtfree_bills: JSON.stringify([{ id: 1, name: 'Phone', amount: 80, dueDay: 20 }]) } }));
  md = await model();
  const all = md.wins.flatMap(w => w.items);
  ok(md.wins.map(w => w.d).join() === '1/12' && md.inMonth === 1, 'monthly on the 1st: one paycheck window', md.wins.map(w => w.d));
  ok(md.any.length === 1 && md.any[0][0] === 'Store <b>card</b>', 'a debt with no due day goes under Any time this month', md.any);
  v = await p.evaluate(() => [...document.querySelectorAll('.pay-row-i')].map(r => [r.querySelector('.due-row-name').textContent, !!r.querySelector('.due-row-log'), r.querySelector('.due-row-sub').textContent]));
  const car = v.find(r => r[0] === 'Car loan');
  ok(car && !car[1] && /autopay/.test(car[2]), 'autopay debt: labelled autopay, no Log button', car);
  ok(all.some(i => i[0] === 'Phone'), 'Premium bills show in their paycheck', all.map(i => i[0]));
  const sum3 = Math.round((md.wins.reduce((t, w) => t + w.now, 0) + md.any.reduce((t, r) => t + r[1], 0)) * 100) / 100;
  const billT = all.filter(i => i[0] === 'Phone' && i[3]).reduce((t, i) => t + i[2], 0);
  ok(Math.abs(sum3 - billT - md.spTotal) < 0.02, 'debts add up to This Month’s plan, bills on top', [sum3, billT, md.spTotal]);
  ok(errs.length === 0, 'no page errors', errs);

  console.log('Change and remove');
  await p.click('.pay-foot button:has-text("Change")');
  v = await p.evaluate(() => ({ chips: document.querySelectorAll('#upcoming-body .pay-chips button.on').length, rm: !!document.querySelector('.pay-foot button'), save: !!document.getElementById('pay-save') }));
  ok(v.chips === 1 && v.rm && v.save, 'Change shows the question with the current answer, Save, Cancel and Remove');
  await p.click('.pay-foot button:has-text("Remove pay schedule")');
  v = await p.evaluate(() => ({ s: paySchedule, ls: localStorage.getItem('debtfree_pay'), ev: window.__events.filter(e => e[0] === 'pay_clear').length }));
  ok(v.s === null && v.ls === null && v.ev === 1, 'Remove clears it everywhere and sends pay_clear');
  await ctx.close();

  console.log('Changing the schedule: Save, Cancel, and where the page lands');
  for (const tz of [{ width: 400, height: 860 }, { width: 1200, height: 700 }]) {
    ({ ctx, p, errs } = await open(b, { vp: tz, ls: { debtfree_pay: JSON.stringify({ freq: 'biweekly', anchor: '2026-12-04' }), debtfree_tm_view: 'pay' } }));
    const st = () => p.evaluate(() => { const f = document.querySelector('.pay-setup'), h = document.querySelector('header').getBoundingClientRect(), r = f && f.getBoundingClientRect(), sv = document.getElementById('pay-save');
      return { y: Math.round(window.pageYOffset), top: r && Math.round(r.top), hdr: Math.round(h.bottom), vh: innerHeight, dis: sv && sv.disabled, ls: localStorage.getItem('debtfree_pay'), date: (document.getElementById('pay-date-view') || {}).value,
        saveB: sv && Math.round(sv.getBoundingClientRect().bottom), line: (document.getElementById('pay-draft-line') || {}).textContent }; });
    await p.evaluate(() => document.querySelector('.pay-foot button').scrollIntoView({ block: 'center' }));
    const y0 = (await st()).y; await p.click('.pay-foot button:has-text("Change")'); v = await st();
    ok(v.top >= v.hdr && v.top < v.hdr + 60 && v.saveB < v.vh, tz.width + 'px: Change lands on the form, Save in view', v);
    await p.fill('#pay-date-view', '2026-12-25'); v = await st();
    ok(/2026-12-04/.test(v.ls) && /Fri, Dec 25 · Fri, Jan 8 · Fri, Jan 22/.test(v.line) && v.date === '2026-12-25', 'a new date is only a draft', v);
    await p.evaluate(() => render()); ok((await st()).date === '2026-12-25', 'and survives a redraw');
    await p.click('.pay-acts button:has-text("Cancel")'); v = await st();
    ok(/2026-12-04/.test(v.ls) && v.top === null && Math.abs(v.y - y0) < 3, 'Cancel keeps the old schedule and goes back to where Change was', [v, y0]);
    await p.click('.pay-foot button:has-text("Change")'); await p.fill('#pay-date-view', ''); ok((await st()).dis === true, 'no date: Save is off');
    await p.fill('#pay-date-view', '2026-12-25'); await p.click('#pay-save'); v = await st();
    ok(/2026-12-25/.test(v.ls) && v.top === null, 'Save stores it and closes the form', v);
    ok(await p.evaluate(() => /saved/.test(document.getElementById('toast-root').textContent) && (g => g >= 0 && g < 60)(document.getElementById('upcoming-card').getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom)), 'says so, with the top of the card in view');
    await p.click('.pay-foot button:has-text("Change")'); await p.click('.pay-chips button:has-text("Twice a month")'); ok((await st()).dis === true, 'twice a month waits for the days');
    await p.click('.pay-seg button:has-text("15th & last")'); await p.click('#pay-save'); ok(/"days":\[15,31\]/.test((await st()).ls), 'then saves');
    await p.evaluate(() => setPaySchedule({ freq: 'monthly', anchor: '2026-10-31' }, 'view')); await p.clock.setFixedTime(new Date(2027, 1, 3, 10));
    await p.evaluate(() => payChange()); v = await st(); await p.click('#pay-save');
    ok(v.date === '2027-02-28' && /2026-10-31/.test((await st()).ls), 'monthly on the 31st, saved untouched in February, is still the 31st', v);
    ok(errs.length === 0, 'no page errors', errs); await ctx.close();
  }

  console.log('Setup step 2');
  ({ ctx, p, errs } = await open(b, { ls: { debtfree_extra: '0' } }));
  await p.evaluate(() => { showSection('dashboard'); setupGo(2); });
  await p.waitForTimeout(300);
  v = await p.evaluate(() => ({ q: (document.querySelector('#ss2-pay .ss-q') || {}).textContent, line: document.getElementById('ss2-pay-line').textContent,
    vis: !!document.getElementById('ss2-pay').offsetParent }));
  ok(v.vis && /How often are you paid\? Optional/.test(v.q) && /Shows your plan by paycheck on Home/.test(v.line), 'step 2 asks one optional question under the date', v);
  await p.click('#ss2-pay .pay-chips button:has-text("Twice a month")');
  v = await p.evaluate(() => ({ s: paySchedule, seg: [...document.querySelectorAll('#ss2-pay .pay-seg button')].map(x => x.textContent), step: _setupStep }));
  ok(v.s === null && v.seg.join('|') === '1st & 15th|15th & last day' && v.step === 2, 'Twice a month asks which days, still on step 2', v);
  await p.click('#ss2-pay .pay-seg button:has-text("1st & 15th")');
  await p.fill('#ss-amt', '300'); await p.evaluate(() => ssPreview());
  v = await p.evaluate(() => ({ s: paySchedule, line: document.getElementById('ss2-pay-line').textContent, step: _setupStep,
    vis: !!document.getElementById('setup-s2').offsetParent, ev: window.__events.filter(e => e[0] === 'pay_set').map(e => e[1].via) }));
  ok(JSON.stringify(v.s) === '{"freq":"semimonthly","days":[1,15]}' && v.step === 2 && v.vis, 'saved, and setup stays on step 2', v);
  ok(/about \$408 per paycheck \(\$150 of it extra\)/.test(v.line), 'line follows the amount being typed: ($515 + $300) x 12 / 24', v.line);
  ok(v.ev.join() === 'setup', 'pay_set via setup');
  await p.click('#ss2-pay .pay-chips button:has-text("Monthly")');
  v = await p.evaluate(() => ({ s: paySchedule, date: !!document.getElementById('pay-date-setup') }));
  ok(v.date && v.s && v.s.freq === 'semimonthly', 'Monthly asks for the next payday and keeps the old answer until one is picked', v);
  await p.fill('#pay-date-setup', '2026-12-31'); await p.dispatchEvent('#pay-date-setup', 'change');
  v = await p.evaluate(() => paySchedule);
  ok(v && v.freq === 'monthly' && v.anchor === '2026-12-31', 'a date picked sets monthly', v);
  await p.evaluate(() => { setupSaveExtra(); setupGo(3); setupFinish(); });
  v = await p.evaluate(() => window.__events.filter(e => e[0] === 'setup_finish_done').map(e => e[1].pay));
  ok(v.join() === 'monthly', 'setup_finish_done reports pay', v);
  ok(errs.length === 0, 'no page errors', errs);

  console.log('Backup and sync');
  v = await p.evaluate(() => {
    const out = {};
    out.payload = buildBackupPayload().paySchedule;
    const snapWith = _syncScalarSnapshot();
    paySchedule = null; out.snapNull = _syncScalarSnapshot(); paySchedule = out.payload;
    out.snapOld = JSON.stringify([strategy, extraMonthly, monthlyBudget, planBaseline, interestAccrualEnabled, theme]);
    out.snapWith = snapWith;
    out.inScalars = _SM_SCALARS.indexOf('paySchedule') >= 0;
    return out;
  });
  ok(v.payload && v.payload.freq === 'monthly', 'backups carry the pay schedule (so the iPhone setup hand-off does too)');
  ok(v.snapNull === v.snapOld && v.snapWith !== v.snapOld, 'no schedule: settings snapshot unchanged by the update (no false sync stamp)');
  ok(v.inScalars, 'sync merges it as a setting with its own clock');
  v = await p.evaluate(() => {
    const pl = buildBackupPayload(); const keep = JSON.parse(JSON.stringify(pl)); delete keep.paySchedule;
    applyBackupPayload(keep); const a = paySchedule && paySchedule.freq;
    const cl = JSON.parse(JSON.stringify(pl)); cl.paySchedule = null; applyBackupPayload(cl); const bb = paySchedule;
    const st = JSON.parse(JSON.stringify(pl)); st.paySchedule = { freq: 'weekly', anchor: '2027-01-08' }; applyBackupPayload(st);
    return { a, bb, c: paySchedule, ls: localStorage.getItem('debtfree_pay') };
  });
  ok(v.a === 'monthly', 'an older backup without the field leaves the schedule alone', v);
  ok(v.bb === null && v.c && v.c.freq === 'weekly' && JSON.parse(v.ls).anchor === '2027-01-08', 'a backup with the field sets or clears it', v);
  await ctx.close();

  console.log('Phone 344px');
  ({ ctx, p, errs } = await open(b, { vp: { width: 344, height: 800 }, ls: { debtfree_pay: JSON.stringify({ freq: 'weekly', anchor: '2026-12-04' }), debtfree_tm_view: 'pay' } }));
  v = await p.evaluate(() => {
    const card = document.getElementById('upcoming-card').getBoundingClientRect(), tog = document.querySelector('.tm-viewtog').getBoundingClientRect();
    const wins = [...document.querySelectorAll('.pay-win')].map(w => w.getBoundingClientRect().right);
    return { cardR: card.right, togR: tog.right, togL: tog.left, wins, docW: document.documentElement.scrollWidth, n: wins.length };
  });
  ok(v.togR <= v.cardR + 0.5 && v.docW <= 344, 'the three-way switch fits the card; no sideways scroll', v);
  ok(v.n >= 4 && v.wins.every(r => r <= v.cardR + 0.5), 'weekly: a window per Friday, inside the card', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
