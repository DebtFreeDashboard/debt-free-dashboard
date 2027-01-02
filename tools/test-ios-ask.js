// v1.86.0 — "DebtFree is now on the App Store" (iPhone web app only) and the
// App Store buttons on the site. Replaced the v1.78.0 interest question.
// Needs the repo root served on 8911:  python3 -m http.server 8911
//   node tools/test-ios-ask.js
// Checks: the card shows on iPhone after setup, never on iPad, Android, desktop,
// in the Play app, in the App Store build, the example or setup; stays closed;
// every App Store link is the exact listing; the homepage, bio, install and
// calculator pages show the right store to the right phone.
const { chromium } = require('playwright');
const path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const LISTING = 'https://apps.apple.com/app/id6846223454';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

async function ctxFor(browser, ua, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', userAgent: ua, isMobile: ua !== DESKTOP, hasTouch: ua !== DESKTOP });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript((o) => {
    if (o.standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (o.play) { try { sessionStorage.setItem('debtfree_play', '1'); } catch (e) {} }
    if (o.iosBuild) window.IS_IOS_BUILD = true;
    if (o.oldAnswer) localStorage.setItem('debtfree_ios_ask', 'yes');
    localStorage.setItem('debtfree_last_seen_version', '9.9.9');
  }, opts);
  return ctx;
}
const evs = p => p.evaluate(() => (window.dataLayer || []).map(a => [].slice.call(a)).filter(e => e[0] === 'event').map(e => [e[1], e[2] || {}]));
const shown = p => p.evaluate(() => { const c = document.getElementById('ios-app-ask'); return !!c && !c.hidden && c.offsetParent !== null; });

async function setUp(p) {
  await p.evaluate(() => startMyNumbers()); await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'debt-balance');   // the form moves the cursor there after 350 ms; typing sooner can land in the wrong box
  await p.fill('#debt-name', 'Visa'); await p.fill('#debt-balance', '4200'); await p.fill('#debt-apr', '24.9'); await p.fill('#debt-min', '120');
  await p.click('#add-save-btn'); await p.waitForTimeout(400);
}
async function finish(p) { await p.evaluate(() => setupFinish()); await p.waitForTimeout(500); }

(async () => {
  const browser = await chromium.launch();
  const errsAll = [];

  const vis = (p, sel) => p.evaluate(q => [...document.querySelectorAll(q)].some(e => e.offsetParent !== null || e.getClientRects().length > 0), sel);
  const go = async (ua, url, o) => { const ctx = await ctxFor(browser, ua, o); const p = await ctx.newPage(); p.on('pageerror', e => errsAll.push(url + ' ' + e.message)); await p.goto('http://localhost:8911' + url, { waitUntil: 'load' }); await p.waitForTimeout(700); return [ctx, p]; };
  const APP = '/app/dashboard.html';

  console.log('iPhone Safari: example, setup, then the card');
  let [ctx, p] = await go(IOS, APP, { oldAnswer: true });
  ok(!(await shown(p)), 'card not shown on the example screen');
  ok(await vis(p, '[data-appstore-badge="app_demo"]') && !(await vis(p, '[data-play-badge]')), 'example shows the App Store badge, not Google Play');
  ok(!(await p.evaluate(() => !!document.getElementById('install-banner'))), 'no Add to Home Screen banner on iPhone');
  await setUp(p);
  ok(!(await shown(p)), 'not shown during first setup');
  await finish(p);
  ok(await shown(p), 'shown once setup is finished, even to someone who answered the old question');
  await p.evaluate(() => { render(); render(); });
  let e = await evs(p);
  ok(e.filter(x => x[0] === 'ios_app_card_shown').length === 1, 'ios_app_card_shown sent once');
  const card = await p.evaluate(() => document.getElementById('ios-app-ask').innerText);
  ok(!/gumroad|\$\d|you should/i.test(card) && /Export Backup/.test(card) && /Import Backup/.test(card), 'copy: no price, no Gumroad, no advice; says how to bring debts');
  await p.evaluate(() => { const a = document.querySelector('[data-appstore-badge="app_card"]'); a.addEventListener('click', x => x.preventDefault()); a.click(); });
  e = (await evs(p)).filter(x => x[0] === 'appstore_badge_click');
  ok(e.length === 1 && e[0][1].location === 'app_card', 'tap sends appstore_badge_click, location=app_card');
  ok(await shown(p), 'card stays after the tap (the backup steps are on it)');
  await p.evaluate(() => document.querySelector('#ios-app-ask .btn-ghost').click());
  ok(!(await shown(p)) && (await evs(p)).some(x => x[0] === 'ios_app_card_dismiss' && x[1].via === 'not_now'), 'Not now hides it');
  await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(700);
  ok(!(await shown(p)), 'and it stays hidden');
  await ctx.close();

  [ctx, p] = await go(IOS, APP, { standalone: true }); await setUp(p); await finish(p);
  ok(await shown(p), 'shown in the Home Screen web app too'); await ctx.close();
  for (const [label, ua, o] of [['App Store build', IOS, { iosBuild: true }], ['iPad', IPAD, {}], ['Android Chrome', ANDROID, {}], ['desktop', DESKTOP, {}], ['Play app', ANDROID, { play: true }]]) {
    [ctx, p] = await go(ua, APP + (o.play ? '?utm_source=x' : ''), o);
    const demo = await vis(p, '[data-appstore-badge]');
    await setUp(p); await finish(p);
    ok(!demo && !(await shown(p)) && !(await vis(p, '[data-appstore-badge]')) && !(await evs(p)).some(x => /^ios_app/.test(x[0])), label + ': no badge, no card, no events');
    await ctx.close();
  }

  console.log('site pages');
  [ctx, p] = await go(IOS, '/');
  ok(await p.evaluate(L => [...document.querySelectorAll('[data-smart-cta]')].every(a => a.href === L && /iPhone app|App Store/.test(a.textContent)), LISTING), 'homepage buttons go to the App Store on iPhone');
  ok(await vis(p, '.hero-web-alt') && !(await vis(p, '.play-badge')), 'with "or use it in your browser", and no Play badge'); await ctx.close();
  [ctx, p] = await go(IPAD, '/');
  await p.evaluate(() => document.querySelector('[data-smart-cta="hero"]').click());
  ok(await vis(p, '#ios-guide') && !(await p.evaluate(() => /being considered/.test(document.body.textContent))), 'iPad keeps the Home Screen guide, without the old question'); await ctx.close();
  [ctx, p] = await go(ANDROID, '/');
  ok(!(await vis(p, '.appstore-badge')) && await p.evaluate(() => /play\.google/.test(document.querySelector('[data-smart-cta]').href)), 'homepage on Android: Google Play only'); await ctx.close();
  [ctx, p] = await go(DESKTOP, '/');
  ok(await vis(p, '.appstore-badge') && await vis(p, '.play-badge'), 'homepage on a computer: both badges'); await ctx.close();
  [ctx, p] = await go(ANDROID, '/', { play: true });
  ok(!(await vis(p, '.appstore-badge')), 'homepage inside the Play app: no App Store badge'); await ctx.close();
  for (const u of ['/ig/', '/tt/']) {
    [ctx, p] = await go(IOS, u);
    ok(new URL(p.url()).pathname === u && await vis(p, '#appstore') && !(await vis(p, '#play')) && await p.evaluate(() => /utm_medium=bio/.test(document.getElementById('go').href)), u + ' on iPhone: App Store, or the browser'); await ctx.close();
    [ctx, p] = await go(ANDROID, u); ok(!(await vis(p, '#appstore')) && await vis(p, '#play'), u + ' on Android: Google Play'); await ctx.close();
    [ctx, p] = await go(DESKTOP, u); ok(/dashboard\.html/.test(p.url()), u + ' on a computer: straight to the dashboard'); await ctx.close();
  }
  for (const u of ['/calculators/', '/calculators/debt-payoff-planner/', '/compare/undebt-it-alternative/', '/es/']) {
    [ctx, p] = await go(IOS, u); ok(await vis(p, '.appstore-badge') && !(await vis(p, '.play-badge')), u + ' on iPhone: App Store only'); await ctx.close();
    [ctx, p] = await go(ANDROID, u); ok(!(await vis(p, '.appstore-badge')) && await vis(p, '.play-badge'), u + ' on Android: Google Play only');
    await ctx.close();
  }
  [ctx, p] = await go(IOS, '/app/index.html'); ok(await vis(p, '#install-appstore-badge'), 'install page: App Store badge in the iPhone tab'); await ctx.close();

  const fs = require('fs'), root = path.join(__dirname, '..'), bad = []; let n = 0;
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (/^(\.git|node_modules|site|test-results|android)$/.test(f.name) || f.isSymbolicLink()) continue; const q = path.join(d, f.name); if (f.isDirectory()) walk(q); else if (/\.(html|txt)$/.test(f.name)) { const t = fs.readFileSync(q, 'utf8'); for (const m of t.match(/https:\/\/apps\.apple\.com[^"')\s<]*/g) || []) { n++; if (m !== LISTING) bad.push(q + ' ' + m); } if (/App Store version.{0,40}considered|Not in the App Store yet|no App Store download/i.test(t)) bad.push(q + ' old wording'); } } })(root);
  ok(n > 40 && !bad.length, n + ' App Store links, all the exact listing; no old wording ' + bad.slice(0, 3).join(' | '));

  ok(errsAll.length === 0, 'no page errors ' + errsAll.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
