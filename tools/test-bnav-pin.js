/*
 * test-bnav-pin.js — the bottom bar in the iPhone Home Screen app.
 *
 * History: v1.71.1 (floated after a sheet with typing), v1.78.3 (half off the
 * screen after one tall reading), v1.79.1 (opened a status bar's height too
 * low after an update), v1.80.1 (Dec 4: floated ~130pt high after logging a
 * payment). Each time iOS reported a wrong height for a while, and which
 * reading was wrong differed. Since v1.80.1 the bar's height comes from the
 * screen's shape: in portrait the app is the screen's long side minus the
 * status bar (15-80pt), so readings outside that are ignored and the tallest
 * fitting one is kept.
 *
 * Chromium can't make iOS's wrong readings, so the test feeds them in through
 * _pinBottomBar.readings: every wrong reading seen so far, random mixes of
 * them, and real sheets opened, typed in and closed while they are wrong.
 * The phone: screen 390x844, the app 390x790 below a 54pt status bar.
 *
 * v1.80.5: iOS 26 can also DRAW the bar higher than placed, by the gap
 * between the app and a stale visual viewport (Dec 15: 812 vs 744, 68pt).
 * Chromium draws where placed, so checks compare where iOS would draw it:
 * placed bottom minus that gap (lagOf, the same rule the app uses).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CHART = fs.readFileSync(path.join(__dirname, '../node_modules/chart.js/dist/chart.umd.js'), 'utf8');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-primary.json'), 'utf8'));
const results = [];
const check = (l, ok, d) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${l}`); if (d && !ok) console.log('      ' + d); };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const VIEW = 790, SCREEN = 844;

async function open(b, ua, standalone, vp, scr) {
  const ctx = await b.newContext({ viewport: vp || { width: 390, height: VIEW }, screen: scr || { width: 390, height: SCREEN }, isMobile: true, hasTouch: true, userAgent: ua });
  await ctx.route('**/chart.umd.min.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: CHART }));
  await ctx.route('**/googletagmanager.com/**', r => r.abort());
  await ctx.route('**/clarity.ms/**', r => r.abort());
  await ctx.route(/workers\.dev/, r => r.abort());
  await ctx.addInitScript(sa => {
    if (sa) Object.defineProperty(navigator, 'standalone', { get: () => true });
    localStorage.setItem('debtfree_last_seen_version', '99.0.0');
    localStorage.setItem('debtfree_demo_dismissed', '1');
    localStorage.setItem('debtfree_setup_finish', 'done');
    const n = new Date(); localStorage.setItem('debtfree_recap_seen', n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'));
    localStorage.setItem('debtfree_yir_seen', String(n.getMonth() === 0 ? n.getFullYear() - 1 : n.getFullYear()));
  }, standalone);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.join(__dirname, '../app/dashboard.html'));
  await page.waitForTimeout(800);
  await page.evaluate(f => { applyBackupPayload(f); render(); document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden')); }, FIXTURE);
  await page.waitForTimeout(300);
  return { ctx, page, errs };
}
const bar = p => p.evaluate(() => { const e = document.querySelector('.bnav'); const r = e.getBoundingClientRect(); return { bottom: Math.round(r.bottom), pin: document.documentElement.classList.contains('bnav-pin'), hidden: e.classList.contains('bnav-hide') }; });
// Feed iOS-style readings, then fire the events a real phone would.
const feed = (p, r) => p.evaluate(r => {
  _pinBottomBar.readings = function (t) { return { L: r.L, ih: r.ih, ch: r.ch, V: t ? 0 : r.V, O: r.O || 0 }; };
  ['resize', 'scroll'].forEach(ev => window.dispatchEvent(new Event(ev)));
  document.dispatchEvent(new Event('focusout'));
  _pinBottomBar.place();
}, r);
const real = p => p.evaluate(() => { delete _pinBottomBar.readings; _pinBottomBar.place(); });
// Where iOS 26 draws a fixed bar: its placed bottom, raised by the stale gap.
const gapOf = r => { if (!(r.V > 0) || !(r.ih > 0)) return 0; const g = Math.round(r.ih - (r.V + (r.O || 0))); return g > 4 && g <= 220 ? g : 0; };

// Wrong readings seen on Kevin's iPhone (scaled to this 844pt screen) or modelled from them.
const BAD = {
  'full screen everywhere (first open after an update, Dec 1)': { L: 844, ih: 844, ch: 844, V: 844 },
  'lvh full screen, view right (Dec 1)': { L: 844, ih: 790, ch: 790, V: 790 },
  'lvh full screen, view stale-short (Dec 4, after logging a payment)': { L: 844, ih: 657, ch: 657, V: 657 },
  'everything stale-short after the keyboard (v1.71.1)': { L: 657, ih: 657, ch: 657, V: 657 },
  'view stale-short, lvh right': { L: 790, ih: 700, ch: 700, V: 700 },
  'only the visual viewport stale': { L: 790, ih: 790, ch: 790, V: 620 },
  'a little short (within 80pt of the screen)': { L: 770, ih: 770, ch: 770, V: 770 },
  'nothing readable': { L: 0, ih: 0, ch: 0, V: 0 }
};

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  {
    const { ctx, page, errs } = await open(b, IOS, true);
    let a = await bar(page);
    check('Home Screen app: bar pinned at the bottom of the app', a.pin && a.bottom === VIEW, JSON.stringify(a));
    for (const [name, r] of Object.entries(BAD)) {
      await feed(page, r); await page.waitForTimeout(120);
      a = await bar(page);
      const drawn = a.bottom - gapOf(r);
      check('wrong reading — ' + name + ': bar drawn at the bottom', drawn === VIEW && !a.hidden, JSON.stringify(Object.assign(a, { drawn })));
    }
    // Random mixes of every wrong value, 300 placements in a row.
    const bad = await page.evaluate(vals => {
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const pick = () => vals[Math.floor(rnd() * vals.length)];
      const out = [];
      for (let i = 0; i < 300; i++) {
        const r = { L: pick(), ih: pick(), ch: pick(), V: pick() };
        _pinBottomBar.readings = () => r; _pinBottomBar.place();
        const b = Math.round(document.querySelector('.bnav').getBoundingClientRect().bottom);
        const g = Math.round(r.ih - r.V); const gap = r.V > 0 && r.ih > 0 && g > 4 && g <= 220 ? g : 0;
        if (b - gap !== 790) out.push({ r, b, gap });
      }
      return out;
    }, [0, 480, 600, 620, 657, 700, 740, 770, 790, 844]);
    check('300 random mixes of wrong readings: bar always drawn at the bottom', bad.length === 0, JSON.stringify(bad.slice(0, 3)));
    // Dec 15 (v1.80.5), scaled to this phone: app right (790), visual viewport
    // stuck 68pt short after the keyboard. Placed 68 lower, so iOS draws it at
    // the bottom; back to normal once the viewport recovers.
    await feed(page, { L: 844, ih: 790, ch: 790, V: 722 }); await page.waitForTimeout(120);
    let d = await bar(page);
    check('Dec 15: stale visual viewport (68pt): placed 68 lower, drawn at the bottom', d.bottom === VIEW + 68 && !d.hidden, JSON.stringify(d));
    check('Home Screen app: no rubber-band on the page (html and body overscroll none)', await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY === 'none' && getComputedStyle(document.body).overscrollBehaviorY === 'none'));
    check('Dec 15: the feedback email logs the gap', /\b0 68$/.test(await page.evaluate(() => _pinBottomBar.log[_pinBottomBar.log.length - 1])), await page.evaluate(() => _pinBottomBar.log.slice(-1)[0]));
    await feed(page, { L: 844, ih: 790, ch: 790, V: 790 }); await page.waitForTimeout(120);
    check('viewport recovers: bar placed back at the bottom', (await bar(page)).bottom === VIEW);
    await feed(page, { L: 844, ih: 790, ch: 790, V: 722, O: 0 });
    await page.evaluate(() => { const i = document.createElement('input'); i.id = '__t'; document.body.appendChild(i); i.focus(); _pinBottomBar.readings = t => ({ L: 844, ih: 790, ch: 790, V: t ? 0 : 450 }); _pinBottomBar.place(); });
    d = await bar(page);
    check('typing (keyboard up): readings while typing never shift the bar', d.bottom === VIEW, JSON.stringify(d));
    await page.evaluate(() => { document.getElementById('__t').remove(); });
    await feed(page, { L: 844, ih: 790, ch: 790, V: 450 }); await page.waitForTimeout(120);
    d = await bar(page);
    check('a keyboard-sized gap (340pt) with nothing focused: not treated as the bug', d.bottom === VIEW, JSON.stringify(d));
    await page.evaluate(() => { window.__vvScale = true; });
    await feed(page, { L: 844, ih: 790, ch: 790, V: 760, O: 20 }); await page.waitForTimeout(120);
    check('offsetTop counted: 790 - (760 + 20) = 10pt gap', (await bar(page)).bottom === VIEW + 10);
    await real(page);
    // The phone's real sheets: open, type, close while iOS reports wrong heights.
    const FLOWS = [
      ['log a payment (quick log)', 'openQuickLog()', 'closeQuickLog()', '#qlog-amount'],
      ['log from This Month and save (Dec 4: the lease)', 'logFromDue(debts[0].id)', 'quickLogPayment(); closeQuickLog()', '#qlog-amount'],
      ['edit a debt', 'openEditModal(debts[0].id)', 'closeEditModal()', 'input[type=number]'],
      ['add a debt', "showSection('dashboard')", '', '#debt-name'],
      ['due days', 'openDueSetter()', 'closeDueSetter()', 'input'],
      ['schedule later', 'openDueLater(debts[0].id)', 'closeDueLater()', 'input'],
      ['paid as planned', 'openPaidAsPlanned()', 'closePaidAsPlanned()', 'input'],
      ['What If', "showSection('whatif')", "showSection('dashboard')", '#section-whatif input:not([type=hidden]):not([type=checkbox]):not([type=radio]), [id^=whatif] input, input[id*=whatif], input[id*=lump]'],
      ['app lock PIN', 'openLockSetup()', 'closeLockSetup()', 'input']
    ];
    for (const [name, openJs, closeJs, sel] of FLOWS) {
      const res = await page.evaluate(async ([openJs, closeJs, sel]) => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        try { await (0, eval)(openJs); } catch (e) { return { skip: e.message }; }
        await wait(250);
        const vis = [...document.querySelectorAll(sel)].find(e => e.offsetParent !== null);
        if (vis) { vis.focus(); vis.dispatchEvent(new Event('focusin', { bubbles: true })); if ('value' in vis && vis.type !== 'checkbox') { vis.value = '12'; vis.dispatchEvent(new Event('input', { bubbles: true })); } }
        // Keyboard up: iOS shrinks what it reports.
        _pinBottomBar.readings = t => ({ L: 844, ih: 480, ch: 480, V: t ? 0 : 480 });
        window.dispatchEvent(new Event('resize')); await wait(200);
        if (vis) { vis.blur(); document.dispatchEvent(new Event('focusout')); }
        try { if (closeJs) (0, eval)(closeJs); } catch (e) {}
        document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
        // Keyboard gone, but iOS still reports the Dec 4 heights.
        _pinBottomBar.readings = t => ({ L: 844, ih: 657, ch: 657, V: t ? 0 : 657 });
        document.body.click(); window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('scroll'));
        await wait(900);
        const e = document.querySelector('.bnav'); const r = e.getBoundingClientRect();
        delete _pinBottomBar.readings; _pinBottomBar.place();
        return { bottom: Math.round(r.bottom), hidden: e.classList.contains('bnav-hide'), typedIn: !!vis };
      }, [openJs, closeJs, sel]);
      check('after "' + name + '" with wrong heights: bar at the bottom and showing', !res.skip && res.typedIn && res.bottom === VIEW && !res.hidden, JSON.stringify(res));
    }
    check('no page errors', errs.length === 0, errs.join(' | '));
    const info = await page.evaluate(() => bottomBarInfo());
    check('feedback email carries the screen numbers', /Screen: 390x\d+ view 390x790/.test(info) && /Bar: \S/.test(info), info);
    // Landscape keeps its own height (the bar is hidden in the wide layout).
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(600);
    const l = await bar(page);
    check('landscape: placed at its own bottom (or hidden in the wide layout)', l.bottom === 390 || l.bottom === 0, JSON.stringify(l));
    await page.setViewportSize({ width: 390, height: VIEW }); await page.waitForTimeout(600);
    check('back to portrait: bottom again', (await bar(page)).bottom === VIEW);
    await ctx.close();
  }
  {
    // A small phone in landscape (667x375): narrow enough for the bar.
    const { ctx, page, errs } = await open(b, IOS, true, { width: 667, height: 375 }, { width: 375, height: 667 });
    let a = await bar(page);
    check('small phone, landscape: bar at the bottom', a.bottom === 375, JSON.stringify(a));
    await feed(page, { L: 375, ih: 300, ch: 300, V: 300 }); await page.waitForTimeout(120);
    a = await bar(page);
    check('small phone, landscape, stale-short view: bar stays at the bottom', a.bottom === 375, JSON.stringify(a));
    check('no page errors (landscape)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  {
    // A phone where the app is drawn under the status bar (top safe-area
    // inset): the app is the full screen and that reading is the right one.
    const { ctx, page } = await open(b, IOS, true, { width: 390, height: SCREEN }, { width: 390, height: SCREEN });
    await page.evaluate(() => { _pinBottomBar.safeTop = () => 47; });
    await feed(page, { L: 844, ih: 844, ch: 844, V: 844 }); await page.waitForTimeout(120);
    let a = await bar(page);
    check('under the status bar: full-screen reading is used', a.bottom === SCREEN, JSON.stringify(a));
    await feed(page, { L: 844, ih: 657, ch: 657, V: 657 }); await page.waitForTimeout(120);
    a = await bar(page);
    check('under the status bar, stale-short view: bar stays at the bottom', a.bottom === SCREEN, JSON.stringify(a));
    await ctx.close();
  }
  {
    const { ctx, page } = await open(b, IOS, false, { width: 390, height: 844 }, { width: 390, height: 844 });
    const a = await bar(page);
    check('iPhone Safari tab: plain CSS, not pinned by script', !a.pin && a.bottom === 844, JSON.stringify(a));
    check('iPhone Safari tab: keeps its rubber-band', await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY) === 'auto');
    check('Safari tab: no screen numbers in the feedback email', await page.evaluate(() => bottomBarInfo() === ''));
    await ctx.close();
  }
  {
    const { ctx, page } = await open(b, 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36', false, { width: 390, height: 844 }, { width: 390, height: 844 });
    const a = await bar(page);
    check('Android: plain CSS', !a.pin && a.bottom === 844, JSON.stringify(a));
    await ctx.close();
  }
  await b.close();
  const pass = results.filter(Boolean).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
