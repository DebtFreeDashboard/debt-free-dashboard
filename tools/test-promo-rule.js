/*
 * test-promo-rule.js — v1.79.0 "Pay off 0% promos before they end".
 * Made-up debts shaped like the case that started it (Kevin, Dec 1): a bonus
 * split by the lump-sum optimizer left a 0% card owing ~$1,000 when its rate
 * rose, because that was a few dollars cheaper than clearing it.
 * Rule: clear every 0% promo before it ends when that costs <= $100 more total
 * interest than the cheapest plan; deferred-interest promos always (when the
 * money allows); a switch on Strategy turns it off. Needs the 8911 server.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CHART = fs.readFileSync(path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const BASE = process.env.BASE || 'http://localhost:8911';
const results = [];
const check = (l, ok, d) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d !== undefined && !ok) console.log('      ' + (typeof d === 'string' ? d : JSON.stringify(d))); };

// A fixed day: the lump dates sit at +15 and +100 days against month-end promos,
// so the real calendar used to decide the result. DF_NOW=YYYY-MM-DD tries another.
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const now = new Date((process.env.DF_NOW || '2026-12-01') + 'T12:00:00');
const plusDays = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return iso(d); };
const endOfMonthAhead = (m) => iso(new Date(now.getFullYear(), now.getMonth() + m + 1, 0));

function plan({ promoBal = 8500, deferred = false, bonus1 = 15000, split1 = [9625, 5375] } = {}) {
  const debts = [
    { id: 1, name: 'Big Card', type: 'cc', balance: 18500, originalBalance: 24000, apr: 15.49, realApr: 15.49, regularApr: 15.49, minPayment: 420, hasPromo: false, includeInStrategy: true, loanType: 'revolving', dueDay: 7 },
    { id: 2, name: 'Promo Card', type: 'cc', balance: promoBal, originalBalance: promoBal + 1250, apr: 0, realApr: 27.99, regularApr: 27.99, minPayment: 250, hasPromo: true, promoApr: 0, promoEnd: endOfMonthAhead(1), postPromoApr: 27.99, transferFee: 0, deferredInterest: deferred, includeInStrategy: true, loanType: 'revolving', dueDay: 10 },
    { id: 3, name: 'Later Promo', type: 'cc', balance: 7700, originalBalance: 13000, apr: 0, realApr: 21.49, regularApr: 21.49, minPayment: 80, hasPromo: true, promoApr: 0, promoEnd: endOfMonthAhead(11), postPromoApr: 21.49, transferFee: 0, includeInStrategy: true, loanType: 'revolving', dueDay: 10 },
    { id: 4, name: 'Store Card', type: 'cc', balance: 1270, originalBalance: 1420, apr: 0, realApr: 0, regularApr: 0, minPayment: 50, hasPromo: false, includeInStrategy: true, loanType: 'revolving', dueDay: 28 }
  ];
  const lumpSums = [
    { id: 101, debtId: 1, debtName: 'Big Card', amount: split1[0], date: plusDays(15), mode: 'auto', groupId: 1 },
    { id: 102, debtId: 2, debtName: 'Promo Card', amount: split1[1], date: plusDays(15), mode: 'auto', groupId: 1 },
    { id: 103, debtId: 1, debtName: 'Big Card', amount: 6000, date: plusDays(100), mode: 'auto', groupId: 2 },
    { id: 104, debtId: 3, debtName: 'Later Promo', amount: 5000, date: plusDays(100), mode: 'auto', groupId: 2 }
  ];
  return { version: 2, debts, payments: [], lumpSums, strategy: 'optimized', extraMonthly: 800, monthlyBudget: 0,
           accruals: [], adjustments: [], interestAccrualEnabled: false, bills: [], sinkingFunds: [] };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  async function open(data, guard) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route('**/chart.umd.min.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
    await ctx.route(/googletagmanager|clarity\.ms|workers\.dev/, r => r.abort());
    await ctx.addInitScript(([g]) => {
      if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
      localStorage.setItem('debtfree_last_seen_version', '99.0.0'); localStorage.setItem('debtfree_demo_dismissed', '1');
      const n = new Date(); localStorage.setItem('debtfree_recap_seen', n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'));
      if (g === 'off') localStorage.setItem('debtfree_promo_guard', 'off');
    }, [guard]);
    const page = await ctx.newPage(); await page.clock.setFixedTime(now); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(BASE + '/app/dashboard.html'); await page.waitForTimeout(700);
    await page.evaluate((d) => { applyBackupPayload(d); render(); document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); }, data);
    return { ctx, page, errs };
  }
  const state = (page) => page.evaluate(() => {
    const cur = currentPlanInterest(strategy); const opt = getOptimizedPlan(strategy);
    showSection('strategy'); renderStrategy();
    return { cur: { i: cur.interest, misses: cur.misses }, opt: opt ? { i: opt.interest, pure: opt.pureInterest, misses: opt.misses, promo: opt.promo } : null,
             kind: opt ? lumpChangeKind(cur, opt, Math.max(25, opt.spread || 0)) : null,
             bannerTitle: document.getElementById('lump-opt-title').textContent,
             ruleShown: document.getElementById('promo-rule-row').style.display !== 'none',
             ruleChecked: document.getElementById('promo-rule-toggle').checked,
             warn: [...document.querySelectorAll('.dc-pill-warn, .pf-promo.promo-risk')].map(e => e.textContent) };
  });

  // 1. The Dec 1 case: rule on.
  {
    const { ctx, page, errs } = await open(plan(), 'on');
    const s = await state(page);
    check('current split misses the 0% card', s.cur.misses.all.includes(2), s.cur);
    check('card says how much is left when the 0% ends', s.warn.some(t => /left when 0% ends/.test(t)), s.warn);
    check('optimizer clears it under the rule', s.opt.misses.all.length === 0 && s.opt.promo.mode === 'cleared', s.opt);
    check('...for at most $100 more than the cheapest split', s.opt.i - s.opt.pure <= 100 + 1e-6 && s.opt.i >= s.opt.pure - 1e-6, s.opt);
    check('banner offers it as a promo change', s.kind === 'promo' && /0% promo/.test(s.bannerTitle), s);
    check('the rule switch is shown and on', s.ruleShown && s.ruleChecked, s);
    const a = await page.evaluate(() => {
      const before = lumpSums.filter(l => l.mode === 'auto').reduce((t, l) => t + l.amount, 0);
      applyOptimizedLumps(); render(); showSection('strategy'); renderStrategy();
      const after = lumpSums.filter(l => l.mode === 'auto').reduce((t, l) => t + l.amount, 0);
      const cur = currentPlanInterest(strategy);
      return { before, after, misses: cur.misses, plan: getPlanSim().totalInterest, cur: cur.interest,
               title: document.getElementById('lump-opt-title').textContent,
               warn: [...document.querySelectorAll('.dc-pill-warn, .pf-promo.promo-risk')].map(e => e.textContent) };
    });
    check('applying keeps every lump total to the cent', Math.abs(a.before - a.after) < 0.01, a);
    check('after applying, the 0% card is paid off in time', a.misses.all.length === 0 && !a.warn.some(t => /left when 0% ends/.test(t)), a);
    check('after applying, the banner says well placed', /well placed/.test(a.title), a.title);
    check('Dashboard and Strategy agree on the plan interest', Math.abs(a.plan - a.cur) < 0.01, a);
    check('no page errors (rule on)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // 2. Rule off: lowest interest, promo left owing.
  {
    const { ctx, page, errs } = await open(plan(), 'off');
    const s = await state(page);
    check('rule off: optimizer goes for the lowest interest', s.opt.promo.mode === 'off' && Math.abs(s.opt.i - s.opt.pure) < 1e-6, s.opt);
    check('rule off: the switch shows off', s.ruleShown && !s.ruleChecked, s);
    const t = await page.evaluate(() => { setPromoGuard(true); const o = getOptimizedPlan(strategy); return { on: promoGuardOn(), mode: o.promo.mode, checked: document.getElementById('promo-rule-toggle').checked }; });
    check('turning it on re-runs the optimizer with the rule', t.on && t.mode === 'cleared', t);
    check('no page errors (rule off)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // 3. Too costly: the promo card drops to a low rate after the 0% ends and the other card is
  // expensive, so paying the promo off in time means months of higher interest elsewhere.
  const costly = (deferred) => ({ version: 2, strategy: 'optimized', extraMonthly: 700, monthlyBudget: 0, payments: [], lumpSums: [],
    accruals: [], adjustments: [], interestAccrualEnabled: false, bills: [], sinkingFunds: [],
    debts: [
      { id: 1, name: 'Pricey Card', type: 'cc', balance: 9000, originalBalance: 9500, apr: 29.99, realApr: 29.99, regularApr: 29.99, minPayment: 270, hasPromo: false, includeInStrategy: true, loanType: 'revolving', dueDay: 5 },
      { id: 2, name: 'Promo Card', type: 'cc', balance: 6000, originalBalance: 6500, apr: 0, realApr: 6.99, regularApr: 6.99, minPayment: 60, hasPromo: true, promoApr: 0, promoEnd: endOfMonthAhead(9), postPromoApr: 6.99, transferFee: 0, deferredInterest: deferred, includeInStrategy: true, loanType: 'revolving', dueDay: 12 }
    ] });
  {
    const { ctx, page, errs } = await open(costly(false), 'on');
    const s = await state(page);
    const gap = await page.evaluate(() => { const o = getOptimizedOrder(); return { mode: o.promo && o.promo.mode, extra: o.promo && o.promo.extra, i: o.interest, pure: o.pureInterest }; });
    check('when clearing costs more than $100, Optimized keeps the cheapest order', gap.mode === 'too_costly' && Math.abs(gap.i - gap.pure) < 1e-6 && gap.extra > 100, gap);
    check('...and the card still says what is left', s.warn.some(t => /left when 0% ends/.test(t)), s.warn);
    const note = await page.evaluate(() => document.getElementById('promo-rule-row').textContent);
    check('...and the Strategy note says why', /over the \$100 limit/.test(note), note);
    check('no page errors (too costly)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // 4. Same numbers, deferred interest: paid off in time whatever it costs.
  {
    const { ctx, page, errs } = await open(costly(true), 'on');
    const s = await state(page);
    const o = await page.evaluate(() => { const o = getOptimizedOrder(); const sim = getPlanSim(); const pd = sim.perDebt.find(p => p.id === 2);
      return { mode: o.promo && o.promo.mode, i: o.interest, pure: o.pureInterest, paidOff: pd.paidOffMonth, idx: promoSwitchIndex(debts.find(d => d.id === 2).promoEnd) }; });
    check('deferred interest: paid off before the 0% ends even above $100', o.paidOff <= o.idx && o.i - o.pure > 100, o);
    check('deferred interest: no "left when 0% ends" warning', !s.warn.some(t => /left when 0% ends/.test(t)), s.warn);
    check('deferred interest: the debt card says so', await page.evaluate(() => [...document.querySelectorAll('.dc-pill')].some(e => /deferred interest/.test(e.textContent))));
    check('no page errors (deferred)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // 5. The checkbox: Add and Edit save it; turning promo off clears it.
  {
    const { ctx, page, errs } = await open(plan(), 'on');
    const r = await page.evaluate(() => {
      openEditModal(2); document.getElementById('edit-promo-deferred').checked = true; saveEditDebt();
      const a = debts.find(d => d.id === 2).deferredInterest;
      openEditModal(2); const shown = document.getElementById('edit-promo-deferred').checked;
      document.getElementById('edit-has-promo').checked = false; toggleEditPromoFields(); saveEditDebt();
      const c = debts.find(d => d.id === 2).deferredInterest;
      return { a, shown, c };
    });
    check('Edit saves deferred interest and shows it again', r.a === true && r.shown === true, r);
    check('turning the promo off clears deferred interest', r.c === false, r);
    const bk = await page.evaluate(() => { openEditModal(3); document.getElementById('edit-promo-deferred').checked = true; saveEditDebt(); return buildBackupPayload().debts.find(d => d.id === 3).deferredInterest; });
    check('deferred interest goes into backups', bk === true, bk);
    check('no page errors (checkbox)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // 6. More money never costs more interest under the rule (monthly extra sweep).
  {
    const { ctx, page, errs } = await open(plan(), 'on');
    const sweep = await page.evaluate(() => {
      const out = [];
      for (let x = 300; x <= 2100; x += 150) {
        extraMonthly = x; const el = document.getElementById('extra-payment'); if (el) el.value = x;
        _optOrderCache = { key: null, res: null }; _optCache.clear(); _planSimCache = { key: null, res: null };
        if (strategy === 'optimized') applyOptimizedOrder();
        const p = getPlanSim(); out.push({ x, i: Math.round(p.totalInterest * 100) / 100, m: p.months });
      }
      return out;
    });
    const bad = sweep.filter((r, i) => i && (r.i > sweep[i - 1].i + 0.01 || r.m > sweep[i - 1].m));
    check('monthly extra sweep: more money never means more interest or a later date', bad.length === 0, { bad, sweep });
    check('no page errors (sweep)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
