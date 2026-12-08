/* test-fab-above-bar.js — v1.80.2: on phones the example's floating
 * "Start with my numbers" button sits above the bottom bar, so a tap on it
 * reaches the button and not the bar's + or What If.
 *
 *   python3 -m http.server 8911     (repo root, another shell)
 *   node tools/test-fab-above-bar.js
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8911';
const CHART = fs.readFileSync(path.join(path.dirname(require.resolve('chart.js')), 'chart.umd.js'), 'utf8');
const R = []; const ck = (l, ok, d) => { R.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d && !ok) console.log('      ' + d); };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  // Galaxy Z Fold4 folded (344) and Galaxy S21+ (384), both seen in GA4 for the Play app.
  for (const [W, H, model] of [[344, 882, 'SM-F936U'], [384, 854, 'SM-G996U']]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
      userAgent: `Mozilla/5.0 (Linux; Android 14; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36` });
    await ctx.route('**/cdn.jsdelivr.net/npm/chart.js**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
    await ctx.route('**/googletagmanager.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await ctx.route('**/clarity.ms/**', r => r.abort());
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('__s')) { localStorage.setItem('debtfree_last_seen_version', '99.0.0'); sessionStorage.setItem('__s', '1'); } });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(BASE + '/app/dashboard.html?source=twa'); await pg.waitForTimeout(1200);

    ck(`${W}px: opens on the example in the Play app`, await pg.evaluate(() => _demoMode && IS_PLAY_BUILD));
    const g = await pg.evaluate(() => {
      const f = document.getElementById('fab-log').getBoundingClientRect(), n = document.querySelector('nav.bnav').getBoundingClientRect();
      const y = f.top + f.height / 2;
      const hits = [f.left + 8, f.left + f.width / 2, f.right - 8].map(x => { const e = document.elementFromPoint(x, y); return !!(e && e.closest('#fab-log')); });
      return { fabBottom: Math.round(f.bottom), barTop: Math.round(n.top), shown: f.width > 0 && f.height > 0, hits, text: document.getElementById('fab-log').textContent.trim() };
    });
    ck(`${W}px: floating button shows Start with my numbers`, g.shown && /Start with my numbers/i.test(g.text), JSON.stringify(g));
    ck(`${W}px: floating button sits above the bottom bar`, g.fabBottom <= g.barTop, JSON.stringify(g));
    ck(`${W}px: a tap anywhere on it reaches the button`, g.hits.every(Boolean), JSON.stringify(g.hits));
    await pg.tap('#fab-log', { timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(700);
    ck(`${W}px: tapping it leaves the example for the empty form`, await pg.evaluate(() => !_demoMode && document.activeElement && document.activeElement.id === 'debt-balance'));
    ck(`${W}px: no page errors`, !errs.length, errs.join(' | '));
    await ctx.close();
  }

  // Wider screens keep the base position (no bottom bar there).
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/npm/chart.js**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
  await ctx.route('**/googletagmanager.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await ctx.route('**/clarity.ms/**', r => r.abort());
  const pg = await ctx.newPage(); await pg.goto(BASE + '/app/dashboard.html'); await pg.waitForTimeout(1200);
  const bottom = await pg.evaluate(() => getComputedStyle(document.getElementById('fab-log')).bottom);
  ck('desktop: button keeps its 20px spot', bottom === '20px', bottom);
  await ctx.close();

  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} passed`); process.exit(f ? 1 : 0);
})();
