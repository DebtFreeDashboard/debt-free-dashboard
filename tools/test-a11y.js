// v1.84.0 — accessibility. axe-core (WCAG 2 A/AA + best practice) finds
// nothing on every tab and every sheet, light and dark, free and Premium;
// Largest text still fits a 344px phone with no sideways scroll; the ? buttons
// explain the four headline numbers and hand focus back; charts have spoken
// summaries; toasts are announced; pinch zoom is allowed off iOS; reduced
// motion is honoured. Needs axe-core (npm i -g axe-core) and the repo served
// (PORT, default 8911).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const PORT = process.env.PORT || 8911;
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let AXE = null;
try { AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { console.log('axe-core not installed: npm i -g axe-core'); process.exit(1); }
const FX = fs.readFileSync(path.join(__dirname, '..', 'test-fixtures', 'test-primary.json'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 600) : ''); } };
async function open(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: o.vp || { width: 390, height: 844 }, serviceWorkers: 'block', userAgent: o.ua, reducedMotion: o.motion || 'no-preference' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(([t, prem, ts]) => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1'); localStorage.clear();
    Object.entries({ debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_theme: t, debtfree_premium: prem ? '1' : '0' }).forEach(([k, v]) => localStorage.setItem(k, v));
    if (ts) localStorage.setItem('debtfree_text_size', ts);
  }, [o.theme || 'light', !!o.prem, o.ts || null]);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(2026, 11, 16, 10) });
  await p.goto('http://localhost:' + PORT + '/app/dashboard.html'); await p.waitForTimeout(1200);
  await p.evaluate(async (fx) => { window.openDueCheck = function () {}; applyBackupPayload(JSON.parse(fx)); await new Promise(r => setTimeout(r, 2200)); window.__events = []; const t = window.trackShare; window.trackShare = function (a, q) { window.__events.push([a, q]); try { return t && t(a, q); } catch (e) {} }; }, FX);
  await p.addScriptTag({ content: AXE });
  return { ctx, p, errs };
}
const hide = p => p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => m.classList.add('hidden')));
const audit = p => p.evaluate(async () => {
  const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'], resultTypes: ['violations'] });
  return r.violations.map(v => v.id + ': ' + v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | '));
});
(async () => {
  const b = await chromium.launch();
  for (const [theme, prem] of [['light', false], ['dark', true]]) {
    console.log('Tabs and sheets, ' + theme + (prem ? ', Premium' : ', free'));
    const { ctx, p, errs } = await open(b, { theme, prem });
    const bad = {};
    for (const sec of ['dashboard', 'strategy', 'whatif', 'milestones', 'settings']) {
      await hide(p); await p.evaluate(s => showSection(s), sec); await p.waitForTimeout(400);
      const v = await audit(p); if (v.length) bad[sec] = v;
    }
    const sheets = {
      plus: () => bnavPlus(), quicklog: () => openQuickLog(), later: () => openDueLater(debts.find(d => d.balance > 0).id),
      stmt: () => { _stmtFound = { lender: 'x', balance: 10, minimum: 5 }; _stmtReview(debts.find(d => d.balance > 0).id); },
      range: () => openRangeSheet(), explain: () => explain('freedom'), askList: () => openAsk(null, null, 'test'), askQuestion: () => openAsk('minimums', { from: 2, months: 1 }, 'test', 'Shown as a month of minimum payments only.'), scan: () => openScan(), edit: () => openEditModal(debts.find(d => d.balance > 0).id),
      paychecks: () => { showSection('dashboard'); setPaySchedule({ freq: 'biweekly', anchor: '2026-12-04' }); setTmView('pay'); },
      calendar: () => setTmView('cal'), ask: () => { showSection('whatif'); askPick('windfall'); }, recap: () => openMonthRecap(_lastMonthYm()), setup: () => { showSection('dashboard'); setupGo(2); }
    };
    for (const [k, fn] of Object.entries(sheets)) {
      await hide(p); await p.evaluate(fn); await p.waitForTimeout(350);
      const v = await audit(p); if (v.length) bad[k] = v;
    }
    ok(Object.keys(bad).length === 0, 'axe: no violations on 5 tabs and 15 sheets/views', bad);
    ok(errs.length === 0, 'no page errors', errs);
    await ctx.close();
  }

  console.log('Largest text on a 344px phone');
  for (const ts of ['lg', 'xl']) {
    const { ctx, p, errs } = await open(b, { ts, vp: { width: 344, height: 780 }, prem: ts === 'xl' });
    const root = await p.evaluate(() => [document.documentElement.getAttribute('data-text'), getComputedStyle(document.documentElement).fontSize]);
    ok(root[0] === ts && root[1] === (ts === 'xl' ? '20px' : '18px'), ts + ': applied before the app runs (' + root[1] + ')', root);
    const over = {};
    for (const sec of ['dashboard', 'strategy', 'whatif', 'milestones', 'settings']) {
      await hide(p); await p.evaluate(s => showSection(s), sec); await p.waitForTimeout(400);
      const r = await p.evaluate(() => {
        const W = document.documentElement.clientWidth, out = [];
        if (document.documentElement.scrollWidth > W + 1) out.push('page ' + document.documentElement.scrollWidth);
        document.querySelectorAll('.section.active .card, .section.active .ministat, .bnav, header').forEach(el => {
          const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) out.push((el.id || el.className).toString().slice(0, 40) + ' ' + Math.round(r.right));
        });
        return out;
      });
      if (r.length) over[sec] = r;
    }
    ok(Object.keys(over).length === 0, ts + ': nothing wider than the screen on any tab', over);
    const tiles = await p.evaluate(() => { showSection('dashboard'); return [...document.querySelectorAll('.ministat')].map(t => [t.scrollWidth <= t.clientWidth + 1, t.querySelector('.ministat-value').textContent]); });
    ok(tiles.every(t => t[0]), ts + ': the three number tiles hold their numbers', tiles);
    ok(errs.length === 0, 'no page errors', errs);
    await ctx.close();
  }

  console.log('Text size setting, explanations, charts, announcements');
  let { ctx, p, errs } = await open(b);
  await p.evaluate(() => showSection('settings'));
  let v = await p.evaluate(() => [...document.querySelectorAll('.ts-seg button')].map(x => [x.textContent, x.getAttribute('role'), x.getAttribute('aria-checked')]));
  ok(v.length === 3 && v[0][2] === 'true' && v.every(x => x[1] === 'radio'), 'Settings: Standard / Larger / Largest, Standard chosen', v);
  await hide(p); await p.click('.ts-seg button[data-ts="xl"]');
  v = await p.evaluate(() => ({ fs: getComputedStyle(document.documentElement).fontSize, ls: localStorage.getItem('debtfree_text_size'), chk: document.querySelector('.ts-seg [data-ts="xl"]').getAttribute('aria-checked'),
    ev: window.__events.filter(e => e[0] === 'text_size').map(e => e[1].size) }));
  ok(v.fs === '20px' && v.ls === 'xl' && v.chk === 'true' && v.ev.join() === 'xl', 'Largest: 125%, saved, announced as checked, text_size sent', v);
  await p.reload(); await p.waitForTimeout(1500);
  v = await p.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  ok(v === '20px', 'kept after reload', v);
  await p.evaluate(() => setTextSize('md'));
  v = await p.evaluate(() => [getComputedStyle(document.documentElement).fontSize, localStorage.getItem('debtfree_text_size')]);
  ok(v[0] === '16px' && v[1] === null, 'Standard puts it back', v);

  await p.evaluate(async (fx) => { window.openDueCheck = function () {}; applyBackupPayload(JSON.parse(fx)); await new Promise(r => setTimeout(r, 1500)); showSection('dashboard'); }, FX);
  await hide(p);
  const btns = await p.evaluate(() => [...document.querySelectorAll('.explain-btn')].map(x => x.getAttribute('aria-label')));
  ok(btns.length === 4 && btns.every(x => /^What does/.test(x)), 'four ? buttons with spoken names', btns);
  const ex = {};
  for (const k of ['total', 'interest', 'freedom', 'saved']) {
    await hide(p);
    const r = await p.evaluate(k => { const b = document.querySelector('.explain-btn[onclick*="' + k + '"]'); b.focus(); b.click();
      const o = { title: document.getElementById('ex-title').textContent, body: document.getElementById('ex-body').textContent, focus: document.activeElement.className };
      closeExplain(); o.back = document.activeElement === b; return o; }, k);
    ex[k] = r;
  }
  ok(Object.values(ex).every(r => r.title && r.body.length > 80 && r.focus === 'modal-close' && r.back), 'each opens a plain explanation, focus moves in and comes back', ex);
  ok(Object.values(ex).every(r => !/you should|we recommend|consider |try to |make sure/i.test(r.body)), 'explanations describe, never advise');
  v = await p.evaluate(() => ({ pc: [document.getElementById('payoffChart').getAttribute('role'), document.getElementById('payoffChart').getAttribute('aria-label')],
    toast: [document.getElementById('toast-root').getAttribute('role'), document.getElementById('toast-root').getAttribute('aria-live')],
    vp: document.querySelector('meta[name=viewport]').content, main: !!document.querySelector('[role=main] #section-dashboard') }));
  ok(v.pc[0] === 'img' && /falls from \$[\d,]+ now to nothing by [A-Z][a-z]+ \d{4}/.test(v.pc[1]), 'payoff chart reads as a sentence', v.pc);
  ok(v.toast[0] === 'status' && v.toast[1] === 'polite', 'toasts are announced');
  ok(!/maximum-scale/.test(v.vp), 'pinch zoom allowed (Android, desktop)', v.vp);
  ok(v.main, 'sections sit in the main landmark');
  ok(errs.length === 0, 'no page errors', errs);
  await ctx.close();

  ({ ctx, p, errs } = await open(b, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', motion: 'reduce' }));
  v = await p.evaluate(() => ({ vp: document.querySelector('meta[name=viewport]').content, tr: getComputedStyle(document.querySelector('.fab-log') || document.body).transitionDuration }));
  ok(/maximum-scale=1\.0/.test(v.vp), 'iPhone keeps maximum-scale (stops zoom on focus; iOS still allows pinch)', v.vp);
  ok(/^(1e-05s|0\.00001s|0s)/.test(v.tr), 'reduced motion: transitions off', v.tr);
  await ctx.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
