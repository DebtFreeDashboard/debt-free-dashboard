/* test-first-debt-exit.js — first_debt_exit (v1.78.2): one event when a first
 * visit is put away before any debt is saved, with the stage it reached.
 *
 *   python3 -m http.server 8911     (repo root, another shell)
 *   node tools/test-first-debt-exit.js
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8911';
const CHART = fs.readFileSync(path.join(path.dirname(require.resolve('chart.js')), 'chart.umd.js'), 'utf8');
const R = []; const ck = (l, ok, d) => { R.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d && !ok) console.log('      ' + d); };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  async function open(seed, play = true) {
    // A Galaxy S21+ sized phone in the Play app (SM-G996U, the device in GA4).
    const ctx = await b.newContext({ viewport: { width: 384, height: 854 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-G996U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
    await ctx.route('**/cdn.jsdelivr.net/npm/chart.js**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
    await ctx.route('**/googletagmanager.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await ctx.route('**/clarity.ms/**', r => r.abort());
    await ctx.addInitScript(seed => {
      if (sessionStorage.getItem('__seeded')) return;
      localStorage.setItem('debtfree_last_seen_version', '99.0.0');
      Object.entries(seed || {}).forEach(([k, v]) => localStorage.setItem(k, v));
      sessionStorage.setItem('__seeded', '1');
    }, seed);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(BASE + '/app/dashboard.html' + (play ? '?source=twa' : '')); await pg.waitForTimeout(900);
    pg.errs = errs; pg.ctx = ctx; return pg;
  }
  const hide = pg => pg.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
  const exits = pg => pg.evaluate(() => (window.dataLayer || []).filter(a => a && a[0] === 'event' && a[1] === 'first_debt_exit').map(a => a[2]));
  const start = async pg => { await pg.tap('#demo-banner .demo-banner-btn'); await pg.waitForTimeout(700); };

  // 1. Left on the example
  let pg = await open({});
  ck('first visit opens on the example in the Play app', await pg.evaluate(() => _demoMode && IS_PLAY_BUILD));
  await hide(pg); let e = await exits(pg);
  ck('leaving the example sends stage example', e.length === 1 && e[0].via === 'example', JSON.stringify(e));
  ck('a time band is sent', e[0] && /^(under_10s|10_30s|30_60s|1_3min|over_3min)$/.test(e[0].time_band), JSON.stringify(e[0]));
  ck('sent as a beacon', e[0] && e[0].transport_type === 'beacon');
  await hide(pg); ck('only once per stage', (await exits(pg)).length === 1);

  // 2. Same visit: Start with my numbers, then away without typing
  await start(pg);
  ck('balance field has focus after Start with my numbers', await pg.evaluate(() => document.activeElement && document.activeElement.id === 'debt-balance'));
  await hide(pg); e = await exits(pg);
  ck('then leaving the untouched form sends stage untouched', e.length === 2 && e[1].via === 'untouched', JSON.stringify(e));
  ck('untouched: focused yes, 0 fields', e[1] && e[1].focused === 'yes' && e[1].fields_filled === 0, JSON.stringify(e[1]));
  ck('untouched: timed from the tap, not page load', e[1] && e[1].time_band === 'under_10s', JSON.stringify(e[1]));
  ck('no page errors (1-2)', !pg.errs.length, pg.errs.join(' | '));
  await pg.ctx.close();

  // 3. Typing, then away. Nothing typed goes out.
  pg = await open({}); await start(pg);
  await pg.keyboard.type('4321');
  await pg.evaluate(() => document.activeElement.blur());
  await hide(pg); e = await exits(pg);
  ck('leaving mid-typing sends stage typing', e.length === 1 && e[0].via === 'typing', JSON.stringify(e));
  ck('typing: 1 field filled, focused no after blur', e[0] && e[0].fields_filled === 1 && e[0].focused === 'no', JSON.stringify(e[0]));
  ck('no typed value in any event', !JSON.stringify(await pg.evaluate(() => window.dataLayer)).includes('4321'));
  await pg.ctx.close();

  // 4. An error on screen
  pg = await open({}); await start(pg);
  await pg.tap('#add-save-btn'); await pg.waitForTimeout(300);
  await hide(pg); e = await exits(pg);
  ck('leaving with a form error on screen sends stage error', e.length === 1 && e[0].via === 'error', JSON.stringify(e));
  await pg.ctx.close();

  // 5. A first debt saved: nothing more
  pg = await open({}); await start(pg);
  await pg.keyboard.type('4200'); await pg.tap('#debt-apr'); await pg.keyboard.type('24.99');
  await pg.tap('#add-save-btn'); await pg.waitForTimeout(800);
  ck('first debt saves and setup moves to step 2', await pg.evaluate(() => debts.length === 1 && _setupStep === 2));
  await hide(pg);
  ck('no exit event once a debt is saved', (await exits(pg)).length === 0);
  ck('debt_added still sent', await pg.evaluate(() => window.dataLayer.some(a => a && a[0] === 'event' && a[1] === 'debt_added')));
  ck('no page errors (3-5)', !pg.errs.length, pg.errs.join(' | '));
  await pg.ctx.close();

  // 6. Returning user with debts: nothing
  pg = await open({ debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done',
    debtfree_debts: JSON.stringify([{ id: 1, name: 'Card A', balance: 3000, originalBalance: 3000, apr: 22, minPayment: 90, type: 'cc' }]) });
  await hide(pg);
  ck('returning user with debts sends nothing', (await exits(pg)).length === 0);
  await pg.ctx.close();

  // 7. Came back with the example already dismissed, no debts: untouched, timed from load
  pg = await open({ debtfree_demo_dismissed: '1', debtfree_debts: '[]' }, false);
  await hide(pg); e = await exits(pg);
  ck('website, example dismissed earlier, no debts: stage untouched', e.length === 1 && e[0].via === 'untouched', JSON.stringify(e));
  await pg.ctx.close();

  await b.close();
  const f = R.filter(x => !x).length;
  console.log(`\n${R.length - f}/${R.length} passed`);
  process.exit(f ? 1 : 0);
})();
