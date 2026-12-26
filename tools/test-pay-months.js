// v1.87.0 — Paychecks across month ends, and last / next month. Sweeps every
// kind of pay schedule over 15 months of "today" (month ends, leap February,
// year ends) against independent day-by-day checks:
//   * paychecks are back to back and cover the whole month
//   * every due date, bill, lump sum and scheduled payment between a payday and
//     the next is in that paycheck, once, whichever month it falls in
//   * this month's debt money equals This Month's plan; next month's equals
//     that month of the payoff plan (what Strategy and Amortization read)
//   * the same paycheck has the same total from either month
//   * next month as planned today = that month once it arrives
// Then the arrows, last month, wording, both tiers and a 344px phone.
// Serves app/dashboard.html itself (DF_HTML = another file).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const HTML = fs.readFileSync(process.env.DF_HTML || path.join(__dirname, '../app/dashboard.html'), 'utf8');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 900) : ''); } };
const mk = (id, name, balance, apr, minPayment, dueDay, o) => Object.assign({ id, name, balance, originalBalance: balance + 500, apr, realApr: apr, regularApr: apr, minPayment, dueDay,
  includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false }, o || {});
const DEBTS = [
  mk(1, 'Last day', 6200, 24.99, 160, 31), mk(2, 'First day', 4100, 19.5, 95, 1),
  mk(3, 'Split 1 15', 5000, 21, 151, 1, { dueDay2: 15 }), mk(4, 'Split 30 31', 3000, 18, 90, 30, { dueDay2: 31 }),
  mk(5, 'No day', 2500, 15, 60, null), mk(6, 'Mortgage', 210000, 6.1, 1450, 5, { includeInStrategy: false, type: 'mortgage', loanType: 'installment' }),
  mk(7, 'Promo', 7000, 0, 70, 10, { hasPromo: true, promoApr: 0, promoEnd: '2027-03-31', postPromoApr: 27.99, realApr: 27.99, regularApr: 27.99 }),
  mk(8, 'Autopay <b>x</b>', 9000, 7.9, 310, 29, { autopay: true, autopaySince: '2030-01-01' }),
  mk(9, 'Nearly gone', 130, 22, 50, 7), mk(10, 'Small loan', 400, 9, 200, 3, { includeInStrategy: false })
];
const BILLS = [{ id: 1, name: 'Phone', amount: 80, dueDay: 3 }, { id: 2, name: 'Rent', amount: 1200, dueDay: 31 }];
async function open(b, now, ls, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 400, height: 860 }, serviceWorkers: 'block', timezoneId: 'America/New_York' });
  await ctx.route('**/*', r => { const u = r.request().url();
    if (/chart/.test(u)) return r.fulfill({ path: CHART, contentType: 'application/javascript' });
    if (/localhost:8911\/app\/dashboard\.html/.test(u)) return r.fulfill({ body: HTML, contentType: 'text/html' });
    return r.abort(); });
  await ctx.addInitScript(x => { if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries(x).forEach(([k, v]) => localStorage.setItem(k, v)); },
    Object.assign({ debtfree_last_seen_version: '99.0.0', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(DEBTS), debtfree_payments: '[]',
      debtfree_lumpsums: '[]', debtfree_extra: '700', debtfree_strategy: 'avalanche', debtfree_premium: '1', debtfree_bills: JSON.stringify(BILLS), debtfree_badges_seeded: '1' }, ls || {}));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: now });
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(1500);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.openDueCheck = function () {}; window.checkMilestones = function () {}; const h = document.createElement('style'); h.textContent = '#recap-sheet{display:none!important}'; document.head.appendChild(h); });
  return { ctx, p, errs };
}
const D = (y, m, d) => new Date(y, m - 1, d, 10);

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, D(2026, 12, 26));

  console.log('Sweep');
  await p.evaluate(() => { window.__sweep = function () {
    const bad = [], cents = x => Math.round(x * 100), k = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    const flag = (why, x) => { if (bad.length < 12) bad.push([why, x]); };
    let n = 0;
    const now = new Date(), Y = now.getFullYear(), M = now.getMonth();
    const dim = (y, m) => new Date(y, m + 1, 0).getDate();
    const scheds = [];
    for (let i = 0; i < 7; i++) scheds.push({ freq: 'weekly', anchor: '2026-12-0' + (i + 1) });
    for (let i = 1; i <= 14; i++) scheds.push({ freq: 'biweekly', anchor: '2026-12-' + String(i).padStart(2, '0') });
    scheds.push({ freq: 'semimonthly', days: [1, 15] }, { freq: 'semimonthly', days: [15, 31] });
    for (let i = 1; i <= 31; i++) scheds.push({ freq: 'monthly', anchor: '2026-12-' + String(i).padStart(2, '0') });
    // Is this calendar day a payday? Worked out here without the app's code.
    const isPay = (s, d) => {
      if (s.freq === 'semimonthly' || s.freq === 'monthly') return (s.days || [+s.anchor.slice(8)]).some(x => Math.min(x, dim(d.getFullYear(), d.getMonth())) === d.getDate());
      const a = s.anchor.split('-').map(Number), days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5), st = s.freq === 'weekly' ? 7 : 14;
      return ((days % st) + st) % st === 0;
    };
    const plan = getPlanSim(), sp = stillPlannedThisMonth(true);
    const lists = {}; for (let i = -2; i <= 2; i++) lists[i] = tmMonthItems(i);
    const planned = l => l.items.concat(l.anyTime).filter(i => i.open && i.kind !== 'bill');
    const inPlanId = {}; debts.forEach(d => { inPlanId[d.id] = d.includeInStrategy !== false; });
    // Money: per debt, this month = This Month's plan; next = the plan's own row.
    const per = l => { const o = {}; planned(l).forEach(i => { o[i.id] = (o[i.id] || 0) + i.amount; }); return o; };
    const p0 = per(lists[0]);
    debts.filter(d => d.balance > 0 && inPlanId[d.id]).forEach(d => {
      const want = (sp && (sp.rows.find(r => r.id === d.id) || {}).amount) || 0;
      if (Math.abs((p0[d.id] || 0) - want) > 1) flag('this month money', [d.name, p0[d.id], want]);
    });
    for (const i of [1, 2]) { const pi = per(lists[i]); debts.filter(d => d.balance > 0 && inPlanId[d.id]).forEach(d => {
      const r = plan.monthlyData[i], a = r && r.amort[d.id], ym = monthKeyOf(new Date(Y, M + i, 1));
      const pd = payments.filter(x => x.pending && x.debtId === d.id && _monthKey(x.date) === ym).reduce((t, x) => t + x.amount, 0);
      const want = a ? Math.max(0, a.paid - 2 * pd) : 0;
      if (Math.abs((pi[d.id] || 0) - want) > 1.01) flag('next month money', [i, d.name, pi[d.id], want]);
    }); }
    // Dates: every due day of every debt the month pays, on its clamped date, once.
    for (const i of [0, 1, 2]) { const y = new Date(Y, M + i, 1).getFullYear(), m = new Date(Y, M + i, 1).getMonth();
      debts.filter(d => d.balance > 0 && d.dueDay).forEach(d => {
        const got = lists[i].items.filter(x => x.kind === 'debt' && x.id === d.id).map(x => k(x.date));
        if (i > 0 && !got.length) { const r = plan.monthlyData[i], a = r && r.amort[d.id]; if (inPlanId[d.id] && a && a.paid >= 1) flag('due day missing', [i, d.name]); return; }
        const want = [...new Set([d.dueDay, d.dueDay2].filter(Boolean).map(x => Math.min(x, dim(y, m))))].sort((a, c) => a - c).map(x => y * 10000 + (m + 1) * 100 + x);
        if (got.join() !== want.join()) flag('due dates', [i, d.name, got, want]);
      });
      if (isPremium) bills.forEach(bl => { if (lists[i].items.filter(x => x.kind === 'bill' && x.id === bl.id && k(x.date) === y * 10000 + (m + 1) * 100 + Math.min(bl.dueDay, dim(y, m))).length !== 1) flag('bill', [i, bl.name]); });
    }
    const all = [].concat(...[-2, -1, 0, 1, 2].map(i => lists[i].items));
    for (const s of scheds) {
      paySchedule = s; const views = {};
      for (const off of [-1, 0, 1]) {
        n++;
        const v = views[off] = tmPaychecks(off), ms = new Date(Y, M + off, 1), me = new Date(Y, M + off + 1, 1), tag = [now.toDateString(), JSON.stringify(s), off];
        let cnt = 0; for (let d = new Date(ms); d < me; d.setDate(d.getDate() + 1)) if (isPay(s, d)) cnt++;
        if (v.inMonth !== cnt) flag('payday count', [tag, v.inMonth, cnt]);
        if (!v.pays.length || v.pays[0].date > ms || v.pays[v.pays.length - 1].end < me) { flag('month not covered', tag); continue; }
        v.pays.forEach((w, i) => {
          if (i && +v.pays[i - 1].end !== +w.date) flag('gap', tag);
          if (!isPay(s, w.date) || !isPay(s, w.end)) flag('not a payday', [tag, k(w.date), k(w.end)]);
          for (let d = new Date(w.date.getFullYear(), w.date.getMonth(), w.date.getDate() + 1); d < w.end; d.setDate(d.getDate() + 1)) if (isPay(s, d)) flag('payday inside', [tag, k(d)]);
          const f = l => l.map(x => x.kind + x.id + ':' + k(x.date) + ':' + cents(x.amount)).sort().join('|');
          const want = all.filter(x => k(x.date) >= k(w.date) && k(x.date) < k(w.end));
          if (f(w.items) !== f(want)) flag('items', [tag, k(w.date), f(w.items), f(want)]);
          if (cents(w.total) !== cents(want.filter(x => x.open).reduce((t, x) => t + x.amount, 0))) flag('total', tag);
          if (!isFinite(w.total) || w.items.some(x => !(x.amount > 0))) flag('bad amount', [tag, w.items.filter(x => !(x.amount > 0)).map(x => [x.name, x.status, x.amount])]);
        });
        if (v.pays.filter(w => w.current).length > 1 || (off === 0 && v.pays.filter(w => w.current).length !== 1)) flag('current', tag);
        const h = _tmPaychecksHtml(off); if (/NaN|undefined|Invalid|null/.test(h)) flag('html', [tag, h.match(/.{40}(NaN|undefined|Invalid|null).{20}/)]);
      }
      [[-1, 0], [0, 1]].forEach(([a, c]) => views[a].pays.forEach(w => { const o = views[c].pays.find(x => +x.date === +w.date); if (o && (cents(o.total) !== cents(w.total) || o.items.length !== w.items.length)) flag('same paycheck differs', [JSON.stringify(s), a, k(w.date), w.total, o.total]); }));
    }
    for (const off of [-1, 0, 1]) { const h = _tmCalendarHtml(off); if (/NaN|undefined|Invalid/.test(h)) flag('cal html', off); }
    return { bad, n };
  }; });
  const days = [];
  for (let i = 0; i < 15; i++) { const y = 2026 + Math.floor((11 + i) / 12), m = (11 + i) % 12 + 1, last = new Date(y, m, 0).getDate(); [1, 2, 15, 28, last].forEach(d => days.push(D(y, m, d))); }
  const variants = {
    'nothing logged': () => { payments = []; lumpSums = []; },
    'some logged, some scheduled, lump sums': () => {
      const n = new Date(), y = n.getFullYear(), m = n.getMonth(), t = n.getDate(), L = new Date(y, m + 1, 0).getDate(), iso = d => localDateStr(d);
      payments = [{ id: 1, debtId: 2, debtName: 'First day', amount: 95, date: iso(new Date(y, m, 1)) }, { id: 2, debtId: 3, debtName: 'Split 1 15', amount: 40, date: iso(new Date(y, m, 1)) },
        { id: 3, debtId: 1, debtName: 'Last day', amount: 500, date: iso(new Date(y, m - 1, 20)) }, { id: 4, debtId: 6, debtName: 'Mortgage', amount: 1450, date: iso(new Date(y, m - 1, 5)) },
        { id: 5, debtId: 7, debtName: 'Promo', amount: 30, date: iso(new Date(y, m + 1, 4)), pending: true }, { id: 8, debtId: 1, debtName: 'Last day', amount: 160, date: iso(new Date(y, m + 1, 2)), pending: true }];
      if (t < L) payments.push({ id: 6, debtId: 9, debtName: 'Nearly gone', amount: 50, date: iso(new Date(y, m, L)), pending: true }, { id: 7, debtId: 6, debtName: 'Mortgage', amount: 1450, date: iso(new Date(y, m, L)), pending: true });
      lumpSums = [{ id: 1, debtId: 1, debtName: 'Last day', amount: 900, date: iso(new Date(y, m + 1, 16)) }];
      if (t < L) lumpSums.push({ id: 2, debtId: 7, debtName: 'Promo', amount: 600, date: iso(new Date(y, m, L)) });
    }
  };
  // Free repeats the month's first and last days only, to stay well under the runner's 300 s.
  const ends = days.filter((d, i) => i % 5 === 0 || i % 5 === 4);
  for (const tier of ['1', '0']) for (const [name, fn] of Object.entries(variants)) {
    let n = 0; const bad = [];
    for (const d of tier === '1' ? days : ends) { await p.clock.setFixedTime(d);
      const r = await p.evaluate(([src, prem]) => { isPremium = prem === '1'; (0, eval)('(' + src + ')')(); return window.__sweep(); }, [fn.toString(), tier]); n += r.n; r.bad.forEach(x => bad.push(x)); }
    ok(!bad.length, n + ' month views, ' + (tier === '1' ? 'Premium' : 'free') + ', ' + name, bad.slice(0, 4));
  }
  // Whole backups, with a due day given to any debt that has none.
  for (const f of ['test-primary.json', 'kevin-real-2026-09.json']) {
    const data = JSON.parse(fs.readFileSync(path.join(process.env.DF_FIX || path.join(__dirname, '../test-fixtures'), f), 'utf8')), bad = []; let n = 0;
    for (const strat of ['avalanche', 'snowball', 'optimized']) for (const d of [D(2026, 12, 26), D(2027, 1, 29), D(2027, 2, 28), D(2027, 3, 1)]) {
      await p.clock.setFixedTime(d);
      const r = await p.evaluate(([x, st]) => { isPremium = true; applyBackupPayload(JSON.parse(JSON.stringify(x))); debts.forEach((q, i) => { if (!q.dueDay) q.dueDay = (i * 7) % 31 + 1; }); selectStrategy(st); processDuePayments(); return window.__sweep(); }, [data, strat]);
      n += r.n; r.bad.forEach(x => bad.push([strat, d.toDateString(), x]));
    }
    ok(!bad.length, n + ' month views on ' + f, bad.slice(0, 4));
  }
  ok(!errs.length, 'no page errors', errs);
  await ctx.close();

  // Promo gets $4: after a 0% rate ends the engine floors a minimum at one month's
  // interest on today's balance, so it moves a little as the balance does.
  console.log('Next month, once it arrives');
  for (const strat of ['avalanche', 'snowball', 'optimized']) {
    ({ ctx, p, errs } = await open(b, D(2026, 12, 26), { debtfree_strategy: strat }));
    await p.evaluate(() => { interestAccrualEnabled = true; });
    const diffs = [];
    for (let i = 0; i < 8; i++) {
      const y = 2026 + Math.floor((11 + i) / 12), m = (11 + i) % 12 + 1;
      await p.clock.setFixedTime(D(y, m, 26));
      const want = await p.evaluate(() => { processInterestAccrual();
        // follow the plan to the cent, then look ahead
        const row = getPlanSim().monthlyData[0].amort, d0 = localDateStr();
        debts.forEach(d => { if (d.balance <= 0) return; let a = d.includeInStrategy !== false ? (row[d.id] || {}).paid : _tmSoloSim(d).monthlyData[0].amort[d.id].paid; a = Math.min(a || 0, d.balance);
          if (a > 0) { payments.push({ id: Math.random() * 1e9 | 0, debtId: d.id, debtName: d.name, amount: a, date: d0 }); d.balance = Math.max(0, d.balance - a); } });
        save(); render(); return tmMonthItems(1).items.filter(x => x.open).map(x => x.name + ' ' + x.date.getDate() + ' ' + Math.round(x.amount)).sort(); });
      await p.clock.setFixedTime(D(y + (m === 12 ? 1 : 0), m % 12 + 1, 1));
      const got = await p.evaluate(() => { processInterestAccrual(); render(); return tmMonthItems(0).items.filter(x => x.open).map(x => x.name + ' ' + x.date.getDate() + ' ' + Math.round(x.amount)).sort(); });
      const num = s => +s.split(' ').pop(), key = s => s.replace(/ \d+$/, '');
      if (want.map(key).join() !== got.map(key).join() || want.some((w, j) => Math.abs(num(w) - num(got[j])) > (/^Promo/.test(w) ? 4 : 1))) diffs.push([y, m, want.filter(x => !got.includes(x)), got.filter(x => !want.includes(x))]);
    }
    ok(!diffs.length, strat + ': 8 months in a row, next month as planned is what the month shows on the 1st', diffs.slice(0, 2));
    await ctx.close();
  }

  console.log('January 2027, paid every two weeks from Jan 1');
  const S = JSON.stringify({ freq: 'biweekly', anchor: '2027-01-01' });
  ({ ctx, p, errs } = await open(b, D(2026, 12, 26), { debtfree_pay: S, debtfree_tm_view: 'pay', debtfree_payments: JSON.stringify([{ id: 1, debtId: 2, debtName: 'First <i>day</i>', amount: 95, date: '2026-11-03' }]) }));
  const txt = () => p.evaluate(() => ({ t: document.getElementById('tm-title').textContent, n: document.getElementById('tm-nav-name').textContent, b: document.getElementById('upcoming-body').innerText, head: document.getElementById('tm-head').innerHTML.length,
    log: document.querySelectorAll('#upcoming-body .due-row-log').length, raw: document.querySelectorAll('#upcoming-body .due-row i, #upcoming-body .due-row b').length, off: ['tm-prev', 'tm-next'].map(i => document.getElementById(i).getAttribute('aria-disabled')).join() }));
  let v = await txt();
  ok(v.t === 'This Month' && v.n === 'December 2026' && v.head > 0 && v.log > 0, 'opens on this month', v);
  await p.click('#tm-next'); v = await txt();
  ok(v.t === 'Next Month' && v.n === 'January 2027' && v.head === 0 && v.log === 0 && v.off === 'false,true', 'next: January, no ring, no Log buttons, arrow stops', v);
  ok(/January has 3 paydays/.test(v.b) && /extra payday it adds up to more than one month/.test(v.b), 'says 3 paydays and what the average means', v.b.slice(0, 300));
  const j = await p.evaluate(() => { const w = tmPaychecks(1).pays; return w[w.length - 1].items.map(i => i.name + ' ' + (i.date.getMonth() + 1) + '/' + i.date.getDate()); });
  ok(['Last day 1/31', 'First day 2/1', 'Mortgage 2/5', 'Promo 2/10', 'Phone 2/3'].every(x => j.includes(x)), 'the Jan 29 paycheck holds what is due through Feb 11', j);
  ok(!/you should|we recommend|missed|late\b|overdue/i.test(v.b), 'no advice, nothing called missed or late');
  await p.click('#tm-next', { force: true }); ok((await txt()).n === 'January 2027', 'a stopped arrow does nothing');
  await p.click('#tm-prev'); await p.click('#tm-prev'); v = await txt();
  ok(v.t === 'Last Month' && v.n === 'November 2026' && /You logged \$95/.test(v.b) && v.raw === 0, 'last: November, what was logged, names escaped', v);
  await p.click('#tmv-cal'); v = await txt();
  ok(v.n === 'December 2026', 'switching view comes back to this month');
  await p.click('#tm-next'); v = await txt();
  ok(/Planned for January: \$[\d,]+ to debts and \$1,280 in bills/.test(v.b), 'calendar, next month: the plan in one line', v.b.slice(0, 260));
  const cal = await p.evaluate(() => ({ plan: Math.round(getPlanSim().monthlyData[1] ? Object.values(getPlanSim().monthlyData[1].amort).reduce((t, a) => t + a.paid, 0) : 0),
    solo: debts.filter(d => d.includeInStrategy === false).reduce((t, d) => t + (((_tmSoloSim(d).monthlyData[1] || {}).amort || {})[d.id] || { paid: 0 }).paid, 0) }));
  const shown = +(/Planned for January: \$([\d,]+)/.exec(v.b) || [0, '0'])[1].replace(/,/g, '');
  ok(Math.abs(shown - cal.plan - cal.solo) < 4, 'and it is the payoff plan’s January', [shown, cal]);
  await p.click('.tmc-cell:has-text("31")'); v = await txt();
  ok(/Sun, Jan 31/.test(v.b) && /Rent/.test(v.b) && !/Mortgage/.test(v.b), 'tap a day: only that day'); await p.click('.tmc-cell:has-text("31")');
  ok(/Mortgage/.test((await txt()).b), 'tap it again: the whole month');
  await p.click('#tm-prev'); await p.click('#tm-prev'); v = await txt();
  ok(/You logged \$95 in November/.test(v.b) && /Bills aren.t shown/.test(v.b), 'calendar, last month', v.b.slice(-200));
  await p.click('#tm-next'); await p.click('#tm-next'); await p.clock.setFixedTime(D(2027, 1, 1)); await p.evaluate(() => render()); v = await txt();
  ok(v.n === 'January 2027' && v.t === 'This Month', 'left open over the 1st: back to this month', v);
  await p.click('#tmv-list'); ok(await p.evaluate(() => document.getElementById('tm-nav').offsetParent === null), 'List has no arrows');
  ok(!errs.length, 'no page errors', errs); await ctx.close();

  console.log('Split days and scheduled money');
  ({ ctx, p, errs } = await open(b, D(2027, 2, 1), { debtfree_extra: '0' }));
  v = await p.evaluate(() => { const f = id => tmMonthItems(0).items.filter(i => i.id === id && i.kind === 'debt').map(i => [i.date.getDate(), Math.round(i.amount * 100) / 100]); return { a: f(3), b: f(4) }; });
  ok(JSON.stringify(v.a) === '[[1,75.5],[15,75.5]]', 'paid twice a month: half and half, not one and a half', v.a);
  ok(JSON.stringify(v.b) === '[[28,90]]', 'days 30 and 31 in February: one payment', v.b);
  await ctx.close();

  console.log('Small phone');
  for (const [size, w] of [['', 344], ['xl', 344], ['', 1280]]) {
    ({ ctx, p, errs } = await open(b, D(2026, 12, 26), Object.assign({ debtfree_pay: S, debtfree_tm_view: 'pay' }, size ? { debtfree_text_size: size } : {}), { width: w, height: 860 }));
    for (const view of ['pay', 'cal']) for (const step of [0, 1, -1]) {
      const o = await p.evaluate(([x, s]) => { setTmView(x); if (s) tmMonthStep(s); return document.documentElement.scrollWidth - innerWidth; }, [view, step]);
      if (o > 0) ok(false, 'sideways scroll ' + w + ' ' + size + ' ' + view + ' ' + step, o);
      if (process.env.SHOTS) await p.locator('#upcoming-card').screenshot({ path: `${process.env.SHOTS}/${w}${size}-${view}${step}.png` });
    }
    ok(!errs.length, 'fits at ' + w + 'px ' + (size || 'standard') + ' text', errs); await ctx.close();
  }
  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
