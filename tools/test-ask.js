// v1.81.0 — Ask your plan. Each question gives an answer from the same
// simulation as every other plan figure; an empty question changes nothing;
// more money never makes the date later or the interest higher, less money
// never the reverse; "Add this to my plan" is Premium for extra money (a
// planned lump) and free for paying more each month, and what it saves is
// exactly what the answer showed. Needs the repo on 8911.
const { chromium } = require('playwright');
const path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 300) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({ id: 1, name: 'Visa', balance: 6200, originalBalance: 8000, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 160 }, base),
  Object.assign({ id: 2, name: 'Car loan', balance: 11400, originalBalance: 18000, apr: 7.9, realApr: 7.9, regularApr: 7.9, minPayment: 310, type: 'auto', loanType: 'installment' }, base),
  Object.assign({ id: 3, name: 'Store <b>card</b>', balance: 1450, originalBalance: 2000, apr: 29.99, realApr: 29.99, regularApr: 29.99, minPayment: 45 }, base)
];
async function open(b, premium, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 400, height: 860 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, prem]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d),
      debtfree_payments: '[]', debtfree_lumpsums: '[]', debtfree_extra: '250', debtfree_strategy: 'avalanche', debtfree_premium: prem ? '1' : '0' }).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [DEBTS, premium]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(2200);
  await p.evaluate(() => { document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; });
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, false);

  console.log('Engine');
  const e = await p.evaluate(() => {
    const plan = getPlanSim(), out = {};
    out.base = { m: plan.months, i: plan.totalInterest };
    const z = askPlan({ kind: 'cut', amount: 0, from: 1, months: 0 });
    out.zero = { m: z.after.months, i: z.after.interest, bm: z.before.months };
    const w0 = askPlan({ kind: 'windfall', amount: 0, from: 3 });
    out.w0 = w0;
    out.kinds = {
      cut: askPlan({ kind: 'cut', amount: 200, from: 2, months: 6 }),
      more: askPlan({ kind: 'more', amount: 150, from: 1, months: 0 }),
      windfall: askPlan({ kind: 'windfall', amount: 2500, from: 3, debtId: null }),
      windfallDebt: askPlan({ kind: 'windfall', amount: 2500, from: 3, debtId: 2 }),
      minimums: askPlan({ kind: 'minimums', from: 2, months: 3 }),
      rate: askPlan({ kind: 'rate', debtId: 2, apr: 14.9, from: 2 }),
      rateHuge: askPlan({ kind: 'rate', debtId: 2, apr: 99, from: 2 }),
      bigCut: askPlan({ kind: 'cut', amount: 2000, from: 1, months: 0 })
    };
    const sweep = (mk, xs) => xs.map(x => { const r = askPlan(mk(x)); return r ? [r.after.months, Math.round(r.after.interest * 100) / 100] : [plan.months, Math.round(plan.totalInterest * 100) / 100]; });
    out.wSweep = sweep(x => ({ kind: 'windfall', amount: x, from: 4 }), [0, 250, 500, 1000, 2000, 3500, 5000, 8000, 12000, 20000]);
    out.cSweep = sweep(x => ({ kind: 'cut', amount: x, from: 2, months: 6 }), [0, 25, 50, 100, 150, 200, 250, 300]);
    out.mSweep = sweep(x => ({ kind: 'more', amount: x, from: 1, months: 0 }), [0, 25, 50, 100, 200, 400, 800]);
    out.lenSweep = sweep(x => ({ kind: 'minimums', from: 2, months: x }), [1, 2, 3, 6, 9, 12]);
    out.rSweep = sweep(x => ({ kind: 'rate', debtId: 1, apr: x, from: 2 }), [24.99, 26, 28, 30, 33, 36]);
    out.unchanged = { debts: JSON.stringify(debts), lumps: lumpSums.length, extra: document.getElementById('extra-payment').value, plan: getPlanSim().months };
    return out;
  });
  ok(e.zero.m === e.base.m && Math.abs(e.zero.i - e.base.i) < 0.01 && e.zero.bm === e.base.m, 'an empty question gives exactly the current plan (' + e.base.m + ' months)', e.zero);
  ok(e.w0 === null, 'no extra money: no answer (nothing to show)');
  const k = e.kinds;
  ok(k.cut.monthsDiff >= 0 && k.cut.interestDiff > 0, 'income drops $200 for 6 months: later or same, more interest', k.cut);
  ok(k.more.monthsDiff < 0 && k.more.interestDiff < 0, '$150 more a month: sooner, less interest', k.more);
  ok(k.windfall.monthsDiff <= 0 && k.windfall.interestDiff < 0, '$2,500 extra money: sooner or same, less interest', k.windfall);
  ok(k.windfallDebt.interestDiff < 0 && k.windfallDebt.interestDiff > k.windfall.interestDiff - 0.01, 'toward the 7.9% car loan saves less than the plan’s order', [k.windfallDebt.interestDiff, k.windfall.interestDiff]);
  ok(k.minimums.monthsDiff >= 0 && k.minimums.interestDiff > 0 && /paying just the minimums/.test(k.minimums.notes.join()) && /late fee/.test(k.minimums.notes.join()), 'minimums only for 3 months: later, more interest, says what it assumes (and that a missed payment is different)', k.minimums);
  ok(k.rate.interestDiff > 0, 'car loan rate 7.9% to 14.9%: more interest', k.rate.interestDiff);
  ok(k.rateHuge.diverged === true, 'a 99% rate the minimum can’t cover: answer says balances stop going down');
  ok(k.bigCut.notes.length === 1 && /minimum payments still get paid/.test(k.bigCut.notes[0]), 'a cut bigger than the extra: says minimums are assumed to be paid', k.bigCut.notes);
  const nonInc = a => a.every((x, i) => i === 0 || (x[0] <= a[i - 1][0] && x[1] <= a[i - 1][1] + 0.01));
  const nonDec = a => a.every((x, i) => i === 0 || (x[0] >= a[i - 1][0] && x[1] >= a[i - 1][1] - 0.01));
  ok(nonInc(e.wSweep), 'more extra money ($0–$20,000) never makes the date later or interest higher', e.wSweep);
  ok(nonDec(e.cSweep), 'a bigger drop ($0–$300) never makes the date sooner or interest lower', e.cSweep);
  ok(nonInc(e.mSweep), 'paying more each month ($0–$800) never later or costlier', e.mSweep);
  ok(nonDec(e.lenSweep), 'a longer stretch of minimums never sooner or cheaper', e.lenSweep);
  ok(nonDec(e.rSweep), 'a higher rate never sooner or cheaper', e.rSweep);
  ok(e.unchanged.lumps === 0 && e.unchanged.extra === '250' && JSON.stringify(JSON.parse(e.unchanged.debts).map(d => d.balance)) === JSON.stringify([6200, 11400, 1450]) && e.unchanged.plan === e.base.m, 'asking changed nothing: debts, lumps, extra and plan as before');

  console.log('Card');
  await p.evaluate(() => showSection('whatif')); await p.waitForTimeout(200);
  let c = await p.evaluate(() => { const c = document.getElementById('ask-card'); return { hidden: c.hidden, chips: [...c.querySelectorAll('.ask-chip')].map(x => x.textContent), first: c.parentElement.querySelector('.card') === c, sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }; });
  ok(!c.hidden && c.chips.length === 5 && c.first, 'What If: Ask your plan is the first card, five questions', c);
  await p.click('.ask-chip:has-text("My income drops")'); await p.waitForTimeout(400);
  c = await p.evaluate(() => ({ ans: document.getElementById('ask-answer').textContent, pressed: document.querySelector('.ask-chip.on').getAttribute('aria-pressed'), live: document.getElementById('ask-answer').getAttribute('aria-live'), focus: document.activeElement && document.activeElement.id, keep: !!document.querySelector('.ask-act'), sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
  ok(/Debt-free/.test(c.ans) && /later than|Same month/.test(c.ans) && /more interest/.test(c.ans), 'income drop answers at once with the date and interest', c.ans.slice(0, 160));
  ok(c.pressed === 'true' && c.live === 'polite' && c.focus === 'ask-amt', 'screen readers: chip pressed state, answer announced, focus moves to the first field', c);
  ok(!c.keep && /A preview only/.test(c.ans), 'a temporary change is a preview only (no keep button)');
  ok(c.sw <= c.vw, 'no sideways overflow at 400px', c);
  await p.fill('#ask-amt', '400'); await p.waitForTimeout(400);
  const c2 = await p.evaluate(() => _ask.last && _ask.last.scn.amount);
  ok(c2 === 400, 'typing a new amount updates the answer');
  const ev = await p.evaluate(() => window.__events.map(x => x[0] + ':' + JSON.stringify(x[1])));
  ok(ev.some(x => /^ask_open:\{"kind":"cut","via":"card"\}$/.test(x)) && ev.some(x => /^ask_answer:\{"kind":"cut"\}$/.test(x)) && !ev.some(x => /400|amount/.test(x)), 'analytics: question kind only, never amounts', ev);

  console.log('Keeping an answer (free)');
  await p.click('.ask-clear'); await p.click('.ask-chip:has-text("I get extra money")'); await p.waitForTimeout(400);
  c = await p.evaluate(() => ({ btn: (document.querySelector('.ask-act button') || {}).textContent }));
  ok(/Add this to my plan/.test(c.btn || '') && /Premium/.test(c.btn || ''), 'extra money: "Add this to my plan" marked Premium', c.btn);
  await p.evaluate(() => { window.__unlock = 0; window.goToUnlock = function () { window.__unlock++; }; });
  await p.click('.ask-act button'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.__unlock === 1 && lumpSums.length === 0), 'free: goes to the Premium unlock, adds nothing');
  await p.click('.ask-clear'); await p.click('.ask-chip:has-text("I pay more each month")'); await p.waitForTimeout(400);
  const want = await p.evaluate(() => ({ m: _ask.last.after.months, i: _ask.last.after.interest, btn: document.querySelector('.ask-act button').textContent }));
  ok(/Use \$100 more a month in my plan/.test(want.btn), 'paying more from now on: free "Use $100 more a month in my plan"', want.btn);
  await p.click('.ask-act button'); await p.waitForTimeout(600);
  const got = await p.evaluate(() => ({ extra: document.getElementById('extra-payment').value, m: getPlanSim().months, i: getPlanSim().totalInterest, card: !!_ask.scn }));
  ok(got.extra === '350' && got.m === want.m && Math.abs(got.i - want.i) < 0.01 && !got.card, 'kept: plan extra $250 → $350, and the plan now shows exactly the answer', [want, got]);
  ok(!errs.length, 'no page errors', errs);
  await ctx.close();

  console.log('Premium');
  ({ ctx, p, errs } = await open(b, true));
  await p.evaluate(() => showSection('whatif'));
  ok(await p.evaluate(() => isPremium), 'Premium on');
  await p.click('.ask-chip:has-text("I get extra money")'); await p.waitForTimeout(300);
  await p.fill('#ask-amt', '3000'); await p.selectOption('#ask-from', '4'); await p.waitForTimeout(400);
  const w = await p.evaluate(() => ({ m: _ask.last.after.months, i: _ask.last.after.interest, btn: document.querySelector('.ask-act button').textContent }));
  ok(!/Premium/.test(w.btn), 'Premium: no Premium tag on the button');
  await p.click('.ask-act button'); await p.waitForTimeout(600);
  const g = await p.evaluate(() => ({ lumps: lumpSums.map(l => [l.debtId, l.amount, l.date, l.mode]), m: getPlanSim().months, i: getPlanSim().totalInterest, sum: lumpSums.reduce((a, l) => a + l.amount, 0) }));
  ok(g.lumps.length >= 1 && Math.abs(g.sum - 3000) < 0.01 && g.lumps.every(l => l[3] === 'auto'), 'kept: $3,000 saved as planned lump sums in the plan’s order', g.lumps);
  ok(g.m === w.m && Math.abs(g.i - w.i) < 0.01, 'the plan now shows exactly what the answer showed', [w, g]);
  const celebrated = await p.evaluate(() => [...document.querySelectorAll('.modal-overlay:not(.hidden)')].map(m => m.id));
  console.log('      (overlays after keeping: ' + (celebrated.join(', ') || 'none') + ')');
  await p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')));
  await p.evaluate(() => askClose()); await p.click('.ask-chip:has-text("I get extra money")'); await p.waitForTimeout(300);
  await p.selectOption('#ask-debt', '2'); await p.fill('#ask-amt', '1000'); await p.waitForTimeout(400);
  const w2 = await p.evaluate(() => ({ m: _ask.last.after.months, i: _ask.last.after.interest }));
  await p.click('.ask-act button'); await p.waitForTimeout(600);
  const g2 = await p.evaluate(() => ({ last: lumpSums[lumpSums.length - 1], m: getPlanSim().months, i: getPlanSim().totalInterest }));
  ok(g2.last.debtId === 2 && g2.last.amount === 1000 && g2.last.mode === 'manual' && g2.m === w2.m && Math.abs(g2.i - w2.i) < 0.01, 'toward one debt: saved to that debt, plan matches the answer', [w2, g2]);
  ok(!errs.length, 'no page errors', errs);

  console.log('iPhone app contract (DFAsk)');
  const d = await p.evaluate(() => {
    const r = DFAsk.run({ kind: 'cut', amount: 300, from: 3, months: 4 });
    const shown = DFAsk.show({ kind: 'rate', debtId: 3, apr: 34.99, from: 2 });
    return { r: r && [r.monthsDiff >= 0, r.interestDiff > 0], kinds: DFAsk.kinds(), debts: DFAsk.debts().map(x => x.name), shown, onTab: !document.getElementById('ask-sheet').classList.contains('hidden'), apr: document.getElementById('ask-apr') && document.getElementById('ask-apr').value, bad: DFAsk.show({ kind: 'nonsense' }) };
  });
  ok(d.r && d.r[0] && d.r[1], 'DFAsk.run returns the numbers for a typed question', d.r);
  ok(d.kinds.slice().sort().join() === 'cut,minimums,more,rate,windfall' && d.debts.length === 3, 'DFAsk lists question kinds and debts');
  ok(d.shown === true && d.onTab && d.apr === '34.99' && d.bad === false, 'DFAsk.show opens the Ask sheet with the question filled in; unknown kinds refused', d);
  await ctx.close();

  console.log('Example screen and empty states');
  ({ ctx, p, errs } = await open(b, false));
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(2200);
  const demo = await p.evaluate(() => ({ demo: _demoMode, hidden: document.getElementById('ask-card').hidden, r: !!askPlan({ kind: 'more', amount: 100, from: 1 }) }));
  ok(demo.demo && !demo.hidden && demo.r, 'first visit (example): Ask works on the example numbers', demo);
  ok(!errs.length, 'no page errors', errs);
  await ctx.close();

  await b.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
