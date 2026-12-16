// v1.85.0 — Ask your plan from anywhere. The same questions open in a sheet
// over the current screen from the phone's + button, a header button on wider
// screens, the ? explanations, the likely-date sheet, a statement that raises
// a rate, and the Paychecks view. Questions read the way people ask them.
// Checks: entry points and where they show, each opens the right question
// filled in, the screen underneath stays put, only one copy of the form
// exists, keeping an answer works from the sheet, DFAsk.show uses the sheet,
// 344px. Needs the repo served (PORT, default 8911).
const { chromium } = require('playwright');
const path = require('path');
const PORT = process.env.PORT || 8911;
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 500) : ''); } };
const base = { includeInStrategy: true, loanType: 'revolving', type: 'cc', hasPromo: false };
const DEBTS = [
  Object.assign({}, base, { id: 1, name: 'Visa', balance: 6200, originalBalance: 8000, apr: 24.99, realApr: 24.99, regularApr: 24.99, minPayment: 160, dueDay: 3 }),
  Object.assign({}, base, { id: 2, name: 'Car loan', balance: 11400, originalBalance: 18000, apr: 7.9, realApr: 7.9, regularApr: 7.9, minPayment: 310, dueDay: 18, type: 'auto', loanType: 'installment' }),
  Object.assign({}, base, { id: 3, name: 'Store card', balance: 1450, originalBalance: 2000, apr: 29.99, realApr: 29.99, regularApr: 29.99, minPayment: 45, dueDay: 25 })
];
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([d, ls]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries(Object.assign({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_debts: JSON.stringify(d),
      debtfree_payments: '[]', debtfree_lumpsums: '[]', debtfree_extra: '250', debtfree_strategy: 'avalanche' }, ls || {})).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [o.debts || DEBTS, o.ls]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(2026, 11, 16, 10) });
  await p.goto('http://localhost:' + PORT + '/app/dashboard.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.openDueCheck = function () {}; document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')); window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; });
  return { ctx, p, errs };
}
const hide = p => p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')));
const state = p => p.evaluate(() => ({ open: !document.getElementById('ask-sheet').classList.contains('hidden'), kind: _ask.kind, scn: _ask.scn, host: _ask.host, via: _ask.via,
  hint: (document.querySelector('#ask-sheet .ask-hint') || {}).textContent || null, chips: [...document.querySelectorAll('#ask-sheet .ask-chip')].map(c => c.textContent),
  answer: (document.querySelector('#ask-sheet #ask-answer') || {}).textContent || '', forms: document.querySelectorAll('#ask-answer').length, ids: document.querySelectorAll('#ask-amt, #ask-from').length,
  section: (document.querySelector('.section.active') || {}).id }));

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);

  console.log('Questions read the way people ask them');
  let v = await p.evaluate(() => ASK_KINDS.map(o => o.label));
  ok(v.length === 5 && v.every(l => /^What if .+\?$/.test(l)), 'every question starts "What if" and ends with "?"', v);
  ok(!/slip|Minimums only for a while|A rate goes up/i.test(v.join()), 'no stiff labels left', v);

  console.log('Phone: the + button');
  await p.evaluate(() => bnavPlus());
  v = await p.evaluate(() => [...document.querySelectorAll('#plus-sheet .plus-btn')].map(x => x.textContent));
  ok(v.some(t => /Ask your plan/.test(t)), '+ sheet offers Ask your plan', v);
  await p.evaluate(() => plusDo('ask'));
  let s = await state(p);
  ok(s.open && s.chips.length === 5 && !s.scn && s.section === 'section-dashboard', 'opens the questions over Home (Home stays put)', s);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('ask-hdr-btn')).display === 'none'), 'no header button on a phone (the + covers it)');
  await p.click('#ask-sheet .ask-chip:has-text("pay more each month")'); await p.waitForTimeout(300);
  s = await state(p);
  ok(s.kind === 'more' && s.chips.length === 1 && /Debt-free/.test(s.answer) && s.forms === 1 && s.ids === 2, 'a question opens with its answer; only that question shows; one copy of the form', s);
  await p.click('#ask-sheet .ask-clear');
  s = await state(p);
  ok(s.open && s.chips.length === 5 && !s.scn, '"Ask something else" brings the list back', s.chips.length);
  await p.click('#ask-sheet .modal-close');
  s = await state(p);
  ok(!s.open && s.host === 'card' && s.section === 'section-dashboard', 'closing leaves you where you were', s);
  v = await p.evaluate(() => window.__events.filter(e => e[0] === 'ask_open').map(e => e[1]));
  ok(v.length === 2 && v[0].via === 'plus' && v[0].kind === 'none' && v[1].kind === 'more' && v[1].via === 'plus', 'ask_open says where it came from', v);

  console.log('Next to the numbers');
  await hide(p);
  v = await p.evaluate(() => { explain('freedom'); return [...document.querySelectorAll('#ex-body .ask-link')].map(x => x.textContent); });
  ok(v.join('|') === 'What if I pay $100 more each month?|What if I miss or skip a month?', 'Freedom Date ? has two questions', v);
  await p.click('#ex-body .ask-link:has-text("miss or skip")'); await p.waitForTimeout(300);
  s = await state(p);
  ok(!await p.evaluate(() => !document.getElementById('explain-modal').classList.contains('hidden')) && s.open && s.kind === 'minimums' && s.scn.from === 2 && s.scn.months === 1, 'it closes the explanation and opens that question, filled in', s.scn);
  ok(/minimum payments only/.test(s.hint || '') && /late fee/.test(s.answer) && /later than|Same month/.test(s.answer), 'says it shows a month of minimums, and that a missed payment is different', [s.hint, s.answer.slice(-220)]);
  ok(s.via === 'explain_freedom', 'via explain_freedom');
  await p.evaluate(() => closeAskSheet());
  for (const k of ['total', 'interest', 'saved']) {
    v = await p.evaluate(k => { explain(k); const l = [...document.querySelectorAll('#ex-body .ask-link')].map(x => x.textContent); closeExplain(); return l; }, k);
    ok(v.length >= 1 && v.every(l => /^What if .+\?$/.test(l)), k + ' ? has a question', v);
  }
  await p.waitForTimeout(800);
  v = await p.evaluate(() => { openRangeSheet(); return [...document.querySelectorAll('#range-body .ask-link')].map(x => x.textContent); });
  ok(v.join('|') === 'What if I miss or skip a month?|What if I pay $100 more each month?', 'the likely-date sheet asks the same', v);
  v = await p.evaluate(() => document.getElementById('range-body').textContent + ' ' + document.getElementById('stat-range').textContent);
  ok(!/slip/i.test(v), 'no "slips" wording left in the likely date', v.slice(0, 200));
  await p.click('#range-body .ask-link:has-text("$100 more")'); await p.waitForTimeout(300);
  s = await state(p);
  ok(s.open && s.kind === 'more' && s.scn.amount === 100 && s.scn.months === 0 && s.via === 'range', '$100 more from the likely date', s.scn);
  const want = await p.evaluate(() => ({ m: _ask.last.after.months, i: _ask.last.after.interest }));
  await p.click('#ask-sheet .ask-act button'); await p.waitForTimeout(600);
  v = await p.evaluate(() => ({ open: !document.getElementById('ask-sheet').classList.contains('hidden'), extra: document.getElementById('extra-payment').value, m: getPlanSim().months, i: getPlanSim().totalInterest, host: _ask.host }));
  ok(!v.open && v.extra === '350' && v.m === want.m && Math.abs(v.i - want.i) < 0.01 && v.host === 'card', 'keeping it from the sheet: plan $250 → $350, sheet closes, plan matches the answer', [want, v]);

  console.log('Statement with a higher rate');
  await hide(p);
  await p.evaluate(() => { _stmtFound = { lender: 'Visa', kind: 'card', balance: 6200, minimum: 160, apr: 27.99 }; _stmtReview(1); });
  v = await p.evaluate(() => [...document.querySelectorAll('#stmt-body .ask-link')].map(x => x.textContent));
  ok(v.join() === 'What does the new rate do to my debt-free date?', 'a higher rate on the statement asks what it does', v);
  await p.click('#stmt-body .ask-link'); await p.waitForTimeout(300);
  s = await state(p);
  ok(s.open && s.kind === 'rate' && s.scn.debtId === 1 && s.scn.apr === 27.99 && s.scn.from === 1 && /more interest/.test(s.answer), 'opens the rate question for that debt at the new rate', s.scn);
  v = await p.evaluate(() => { closeAskSheet(); return !document.getElementById('stmt-modal').classList.contains('hidden'); });
  ok(v, 'closing it goes back to the statement review (nothing saved yet)');
  v = await p.evaluate(() => { _stmtFound = { lender: 'Visa', kind: 'card', balance: 6200, minimum: 160, apr: 21.99 }; _stmtReview(1); return document.querySelectorAll('#stmt-body .ask-link').length; });
  ok(v === 0, 'a lower rate: no question', v);
  await hide(p);

  console.log('Paychecks');
  await p.evaluate(() => { setPaySchedule({ freq: 'biweekly', anchor: '2026-12-04' }, 'view'); setTmView('pay'); });
  v = await p.evaluate(() => [...document.querySelectorAll('#upcoming-body .ask-link')].map(x => x.textContent));
  ok(v.join() === 'What if I add $25 a paycheck?', 'Paychecks asks the paycheck-sized question', v);
  await p.click('#upcoming-body .ask-link'); await p.waitForTimeout(300);
  s = await state(p);
  ok(s.kind === 'more' && s.scn.amount === 54 && /\$25 a paycheck is about \$54 a month/.test(s.hint || '') && s.via === 'paychecks', 'every two weeks: $25 a paycheck = $54 a month', [s.scn, s.hint]);
  await p.evaluate(() => { closeAskSheet(); setPaySchedule({ freq: 'monthly', anchor: '2026-12-01' }, 'view'); });
  v = await p.evaluate(() => document.querySelectorAll('#upcoming-body .ask-link').length);
  ok(v === 0, 'paid monthly: no per-paycheck question', v);

  console.log('What If card and the sheet together');
  await p.evaluate(() => { showSection('whatif'); askPick('cut'); });
  await p.evaluate(() => openAsk('windfall', { amount: 2000, from: 4 }, 'test'));
  v = await p.evaluate(() => ({ forms: document.querySelectorAll('#ask-answer').length, inSheet: !!document.querySelector('#ask-sheet #ask-answer'), cardChips: document.querySelectorAll('#ask-card .ask-chip').length, cardOn: document.querySelectorAll('#ask-card .ask-chip.on').length }));
  ok(v.forms === 1 && v.inSheet && v.cardChips === 5 && v.cardOn === 0, 'the sheet takes the form; the card underneath shows just the questions', v);
  await p.evaluate(() => closeAskSheet());
  await p.click('#ask-card .ask-chip:has-text("income drops")'); await p.waitForTimeout(300);
  v = await p.evaluate(() => ({ kind: _ask.kind, host: _ask.host, inCard: !!document.querySelector('#ask-card #ask-answer') }));
  ok(v.kind === 'cut' && v.host === 'card' && v.inCard, 'the card works as before after the sheet closes', v);

  console.log('iPhone contract');
  await p.evaluate(() => { askClose(); showSection('strategy'); });
  v = await p.evaluate(() => { const r = DFAsk.show({ kind: 'windfall', amount: 1500, from: 3, debtId: null }); return { r, sec: document.querySelector('.section.active').id, open: !document.getElementById('ask-sheet').classList.contains('hidden'), amt: (document.getElementById('ask-amt') || {}).value, via: _ask.via }; });
  ok(v.r && v.open && v.sec === 'section-strategy' && v.amt === '1500' && v.via === 'native', 'DFAsk.show opens the sheet over the current tab', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  console.log('Desktop');
  ({ ctx, p, errs } = await open(b, { vp: { width: 1280, height: 900 } }));
  v = await p.evaluate(() => { const b = document.getElementById('ask-hdr-btn'); return { vis: getComputedStyle(b).display !== 'none' && !b.hidden, text: b.textContent.trim() }; });
  ok(v.vis && /Ask your plan/.test(v.text), 'header button on desktop', v);
  await p.click('#ask-hdr-btn'); await p.waitForTimeout(300);
  s = await state(p);
  ok(s.open && s.chips.length === 5 && s.via === 'header', 'opens the questions from any tab', s);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();
  ({ ctx, p, errs } = await open(b, { vp: { width: 1280, height: 900 }, debts: [] }));
  v = await p.evaluate(() => ({ hidden: document.getElementById('ask-hdr-btn').hidden, opened: openAsk(null, null, 'test') }));
  ok(v.hidden && v.opened === false, 'no debts yet: no button, and nothing opens', v);
  await ctx.close();

  console.log('344px phone, Largest text');
  ({ ctx, p, errs } = await open(b, { vp: { width: 344, height: 760 }, ls: { debtfree_text_size: 'xl' } }));
  await p.evaluate(() => openAsk('windfall', null, 'test')); await p.waitForTimeout(300);
  v = await p.evaluate(() => { const m = document.querySelector('#ask-sheet .modal').getBoundingClientRect(); return { r: m.right, l: m.left, doc: document.documentElement.scrollWidth,
    over: [...document.querySelectorAll('#ask-sheet *')].filter(e => e.getBoundingClientRect().right > 345).map(e => e.tagName + '.' + e.className).slice(0, 5) }; });
  ok(v.r <= 345 && v.l >= -1 && v.doc <= 344 && v.over.length === 0, 'the sheet fits', v);
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
