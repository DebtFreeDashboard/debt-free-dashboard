// v1.88.1 — what the iPhone build (K-Mac, ~/Claude/debtfree-ios) relies on:
//   * three texts tools/ios-patch.py rewords; its build stops if one changes
//   * the product name and the App Store link are the current ones everywhere
//   * side safe areas (folding phones, landscape) move the bar, cards, popups
//     and lock screen clear, once, even with the iPhone app's own copy added
//   * the newest release note never mentions another store or way to pay
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), HTML = fs.readFileSync(path.join(ROOT, 'app/dashboard.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m, d !== undefined ? JSON.stringify(d).slice(0, 600) : ''); } };
['Face ID / fingerprint',
 "why: 'Everything lives on this device. A backup to Google Drive or a file is how it survives a lost phone or a cleared browser.',",
 '<div class="po-offer-why">Google Play says this account belongs to someone under 18.'
].forEach(t => ok(HTML.includes(t), 'iOS build text still there: ' + t.slice(0, 50)));

const files = execSync('git ls-files -co --exclude-standard', { cwd: ROOT }).toString().split('\n').filter(f => /\.(html|js|json|txt|xml)$/.test(f) && !/^(android|test-fixtures)\//.test(f) && f !== 'tools/test-ios-contract.js' && fs.existsSync(path.join(ROOT, f)));
const text = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
ok(!files.filter(f => (text(f).match(/apps\.apple\.com\/(?!app\/id6846223454\b)/g) || []).length).length, 'every App Store link is the id-only one', files.filter(f => /apps\.apple\.com\/(?!app\/id6846223454\b)/.test(text(f))));
const old = files.filter(f => f !== 'terms.html' && text(f).includes('DebtFree: Debt Payoff Tracker'));
ok(!old.length, 'the old name is gone', old);
const note = HTML.slice(HTML.indexOf("version: '" + /APP_VERSION = '([^']+)'/.exec(HTML)[1] + "'"));
ok(!/gumroad|license|activat|website|google play|android|stripe|paypal/i.test(note.slice(0, note.indexOf('\n  },'))), 'newest release note is fine for the iPhone app');

const IOS = 'body{padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)}.bnav{left:env(safe-area-inset-left,0px)!important;right:env(safe-area-inset-right,0px)!important}.fab-log{right:calc(20px + env(safe-area-inset-right,0px))!important}.modal-overlay{padding-left:calc(20px + env(safe-area-inset-left,0px))!important;padding-right:calc(20px + env(safe-area-inset-right,0px))!important}#applock-screen{padding-left:calc(24px + env(safe-area-inset-left,0px))!important;padding-right:calc(24px + env(safe-area-inset-right,0px))!important}';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 640, height: 700 }, serviceWorkers: 'block' });
  await ctx.route('**/*', r => { const u = r.request().url();
    if (/chart/.test(u)) return r.fulfill({ path: path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js'), contentType: 'application/javascript' });
    if (/localhost:8911\/app\/dashboard\.html/.test(u)) return r.fulfill({ body: HTML, contentType: 'text/html' });
    return r.abort(); });
  const p = await ctx.newPage(); await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(1200);
  const cdp = await ctx.newCDPSession(p);
  const inset = (left, right) => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left, right } });
  const read = () => p.evaluate(() => { const r = (e, o) => { const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(innerWidth - x.right)]; };
    const m = document.getElementById('quicklog-modal'); m.classList.remove('hidden'); document.documentElement.classList.add('app-locked');
    const cs = e => { const c = getComputedStyle(e); return [parseFloat(c.paddingLeft), parseFloat(c.paddingRight)]; };
    const o = { bar: r(document.querySelector('.bnav')), header: r(document.querySelector('header')), fab: Math.round(innerWidth - document.querySelector('.fab-log').getBoundingClientRect().right), popup: cs(m), lock: cs(document.getElementById('applock-screen')), wide: document.documentElement.scrollWidth - innerWidth };
    m.classList.add('hidden'); document.documentElement.classList.remove('app-locked'); return o; });
  const zero = await read();
  ok(JSON.stringify(zero) === JSON.stringify({ bar: [0, 0], header: [0, 0], fab: 20, popup: [20, 20], lock: [24, 24], wide: 0 }), 'ordinary phone: nothing moves', zero);
  const want = JSON.stringify({ bar: [30, 84], header: [30, 84], fab: 104, popup: [50, 104], lock: [54, 108], wide: 0 });
  await inset(30, 84); let v = await read();
  ok(JSON.stringify(v) === want, 'camera strip at the sides: everything clears it, no sideways scroll', v);
  await p.addStyleTag({ content: IOS }); v = await read();
  ok(JSON.stringify(v) === want, 'with the iPhone app’s own copy too: spaced once, not twice', v);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await b.close(); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
