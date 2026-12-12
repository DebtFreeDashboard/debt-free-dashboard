/*
 * test-ios-no-logos.js — v1.80.3. The iPhone App Store build (Capacitor on
 * iOS) must not show lender logos (Apple Content Rights: "no third-party
 * content"); it shows the lender's initials on its brand colour instead. The
 * website and the Play app keep the logos.
 *
 *   node tools/test-ios-no-logos.js
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CHART = fs.readFileSync(path.join(__dirname, '../node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const R = []; const ck = (l, ok, d) => { R.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d && !ok) console.log('      ' + d); };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  async function run(ios, premium) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route('**/chart.umd.min.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
    await ctx.route(/googletagmanager|clarity\.ms|workers\.dev/, r => r.abort());
    await ctx.addInitScript(([ios]) => {
      if (ios) window.Capacitor = { getPlatform: () => 'ios', isNativePlatform: () => true };
      localStorage.setItem('debtfree_last_seen_version', '99.0.0'); localStorage.setItem('debtfree_demo_dismissed', '1');
      localStorage.setItem('debtfree_setup_finish', 'done');
      const n = new Date(); localStorage.setItem('debtfree_recap_seen', n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'));
    }, [ios]);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '../app/dashboard.html')); await page.waitForTimeout(700);
    const out = await page.evaluate((premium) => {
      // One debt per lender in the catalogue, so every logo kind is drawn.
      debts = ISSUERS.slice(0, 60).map((i, k) => ({ id: 900 + k, name: i.name + ' card', issuer: i.id, type: 'cc', balance: 1000 + k, originalBalance: 2000, apr: 20, minPayment: 40, includeInStrategy: true }));
      isPremium = premium; applyPremiumState(); render();
      document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
      const tiles = [...document.querySelectorAll('.iss-tile')].filter(t => !t.classList.contains('iss-none'));
      const withLogo = tiles.filter(t => t.querySelector('img, svg'));
      const marks = tiles.map(t => (t.querySelector('.iss-mark') || {}).textContent).filter(Boolean);
      const blankBg = tiles.filter(t => !t.querySelector('img,svg') && /^rgb\(255, 255, 255\)$/.test(getComputedStyle(t).backgroundColor));
      return { issuers: ISSUERS.length, tiles: tiles.length, withLogo: withLogo.length, marks, blankBg: blankBg.length,
               sample: Object.fromEntries(['chase', 'bankofamerica', 'usbank', 'discover', 'usaa'].map(id => [id, (() => { const t = tiles.find(x => x.getAttribute('aria-label') === (ISSUER_BY_ID[id] || {}).name); return t ? (t.querySelector('.iss-mark') || {}).textContent || (t.querySelector('img') ? 'img' : 'svg') : null; })()])) };
    }, premium);
    out.errs = errs; await ctx.close(); return out;
  }
  for (const premium of [false, true]) {
    const tier = premium ? 'Premium table' : 'free cards';
    const ios = await run(true, premium);
    ck(`iPhone build (${tier}): lender tiles drawn`, ios.tiles >= 40, JSON.stringify(ios).slice(0, 300));
    ck(`iPhone build (${tier}): no logo image or vector in any tile`, ios.withLogo === 0, `${ios.withLogo} tiles still have a logo`);
    ck(`iPhone build (${tier}): every tile has initials`, ios.marks.length === ios.tiles, `${ios.marks.length} of ${ios.tiles}`);
    ck(`iPhone build (${tier}): no white-on-white tile`, ios.blankBg === 0, String(ios.blankBg));
    ck(`iPhone build (${tier}): sample initials`, ios.sample.chase === 'Ch' && ios.sample.bankofamerica === 'BA' && ios.sample.usbank === 'US' && ios.sample.discover === 'Di' && ios.sample.usaa === 'USAA', JSON.stringify(ios.sample));
    ck(`iPhone build (${tier}): no page errors`, ios.errs.length === 0, ios.errs.join(' | '));
    const web = await run(false, premium);
    ck(`website/Play (${tier}): logos still shown`, web.withLogo >= 30, `${web.withLogo} logo tiles of ${web.tiles}`);
    ck(`website/Play (${tier}): no page errors`, web.errs.length === 0, web.errs.join(' | '));
  }
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n${pass}/${R.length} passed`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
