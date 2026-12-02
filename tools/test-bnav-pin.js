/*
 * test-bnav-pin.js — v1.71.1 bottom bar pinned on the iPhone Home Screen app.
 * Simulates the iOS bug (the viewport height going stale and shorter after a
 * sheet with typing) and checks the bar stays at the bottom of the screen;
 * Safari tabs and Android keep the plain CSS.
 * v1.78.3: the height now comes from a 100lvh probe re-read on every placement.
 * Chromium's lvh follows the viewport, so where iOS's lvh would hold the real
 * screen height (keyboard, stale viewport) the test stands in for it through
 * _pinBottomBar.screenH. Also checks that one too-tall reading doesn't stick.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CHART = fs.readFileSync(path.join(__dirname, '../node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-primary.json'), 'utf8'));
const results = [];
const check = (l, ok, d) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d && !ok) console.log('      ' + d); };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

async function open(b, ua, standalone, vp, scr) {
  const ctx = await b.newContext({ viewport: vp || { width: 390, height: 844 }, screen: scr || vp || { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua });
  await ctx.route('**/chart.umd.min.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
  await ctx.route('**/googletagmanager.com/**', r => r.abort());
  await ctx.route('**/clarity.ms/**', r => r.abort());
  await ctx.addInitScript(sa => {
    if (sa) Object.defineProperty(navigator, 'standalone', { get: () => true });
    localStorage.setItem('debtfree_last_seen_version', '99.0.0');
    localStorage.setItem('debtfree_demo_dismissed', '1');
  }, standalone);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(__dirname, 'site/app/dashboard.html'));
  await page.waitForTimeout(800);
  await page.evaluate(f => { applyBackupPayload(f); render(); document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); }, FIXTURE);
  await page.waitForTimeout(300);
  return { ctx, page, errs };
}
const barBottom = p => p.evaluate(() => { const r = document.querySelector('.bnav').getBoundingClientRect(); return { bottom: Math.round(r.bottom), pin: document.documentElement.classList.contains('bnav-pin'), hidden: document.querySelector('.bnav').classList.contains('bnav-hide') }; });

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  {
    // The Home Screen app sits below the status bar: view 790 on an 844 screen.
    const { ctx, page, errs } = await open(b, IOS, true, { width: 390, height: 790 }, { width: 390, height: 844 });
    const a = await barBottom(page);
    check('iPhone Home Screen app: bar pinned at the bottom of the view', a.pin && a.bottom === 790, JSON.stringify(a));
    const usesProbe = await page.evaluate(() => _pinBottomBar.screenH() === 790);
    check('view height read from the 100lvh probe', usesProbe);
    // The v1.71.1 bug: iOS reports a shorter viewport after a sheet with typing,
    // while its lvh stays put. Stand in for iOS's lvh.
    await page.evaluate(() => { _pinBottomBar.screenH = () => 790; });
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForTimeout(900);
    const b1 = await barBottom(page);
    check('stale shorter viewport: bar stays at the real bottom', b1.bottom === 790, JSON.stringify(b1));
    await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(300);
    const b2 = await barBottom(page);
    check('scrolling does not move it', b2.bottom === 790, JSON.stringify(b2));
    await page.setViewportSize({ width: 390, height: 790 }); await page.waitForTimeout(500);
    // v1.79.1 (Kevin, Dec 1, first open after an update): lvh read the full
    // screen (844, status bar included) and the bar sat below the screen.
    await page.evaluate(() => { _pinBottomBar.screenH = () => 844; window.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(500);
    const b3 = await barBottom(page);
    check('lvh reading the full screen: bar stays at the bottom of the view', b3.bottom === 790, JSON.stringify(b3));
    await page.evaluate(() => window.scrollTo(0, 300)); await page.waitForTimeout(300);
    check('...and stays there while scrolling', (await barBottom(page)).bottom === 790);
    const info = await page.evaluate(() => bottomBarInfo());
    check('feedback email carries the screen numbers', /Screen: 390x\d+ view 390x790 vv 790/.test(info) && /Bar: \S/.test(info), info);
    await page.evaluate(() => { delete _pinBottomBar.screenH; });
    // Landscape keeps its own height.
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(600);
    const l = await barBottom(page);
    check('landscape: placed at its own bottom (or hidden in the wide layout)', l.bottom === 390 || l.bottom === 0, JSON.stringify(l));
    await page.setViewportSize({ width: 390, height: 790 }); await page.waitForTimeout(600);
    const p2 = await barBottom(page);
    check('back to portrait: bottom again', p2.bottom === 790, JSON.stringify(p2));
    check('no page errors', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  {
    // Dec 1 bug: the app sits below the status bar, so its view (878) is
    // shorter than the screen (932). One reading at full screen height (e.g.
    // while a date picker was open) was kept as the "tallest height seen" and
    // pushed the bar half off the screen on every tab until the app restarted.
    const { ctx, page, errs } = await open(b, IOS, true, { width: 390, height: 878 }, { width: 390, height: 932 });
    const a = await barBottom(page);
    check('below the status bar: bar at the bottom of the app view', a.pin && a.bottom === 878, JSON.stringify(a));
    await page.setViewportSize({ width: 390, height: 932 }); await page.waitForTimeout(500);
    await page.setViewportSize({ width: 390, height: 878 }); await page.waitForTimeout(700);
    await page.evaluate(() => document.querySelectorAll('.bnav-item')[1].click()); await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelectorAll('.bnav-item')[0].click()); await page.waitForTimeout(400);
    const tall = await barBottom(page);
    check('after one full-screen-height reading, the bar comes back to the bottom', tall.bottom === 878, JSON.stringify(tall));
    check('no page errors (status-bar case)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, page } = await open(b, IOS, false);
    const a = await barBottom(page);
    check('iPhone Safari tab: plain CSS, not pinned by script', !a.pin && a.bottom === 844, JSON.stringify(a));
    check('Safari tab: no screen numbers in the feedback email', await page.evaluate(() => bottomBarInfo() === ''));
    await ctx.close();
  }
  {
    const { ctx, page } = await open(b, 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36', false);
    const a = await barBottom(page);
    check('Android: plain CSS', !a.pin && a.bottom === 844, JSON.stringify(a));
    await ctx.close();
  }
  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
