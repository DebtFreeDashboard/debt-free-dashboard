#!/usr/bin/env node
/* walk.js: use the app like a person, one step at a time. For the walkthrough in
 * .claude/skills/verify/WALKTHROUGH.md. Not a test: it judges nothing by itself.
 *
 *   node tools/walk.js start [--as web|play|iphone] [--size 390x844] [--date 2027-01-02]
 *                            [--data test-fixtures/test-veteran.json] [--view simple|detailed]
 *                            [--premium] [--dark] [--text xl] [--page /app/dashboard.html]
 *                            [--dir <folder to serve>] [--init <script.js>] [--browser webkit]
 *   node tools/walk.js tap "Log"  [2]     second one on screen; partial text is fine
 *   node tools/walk.js at 200 500         tap a spot
 *   node tools/walk.js twice "Save"       double tap
 *   node tools/walk.js type "5,000"       into the field that has the cursor
 *   node tools/walk.js set "End date" 2027-10-31     date fields and pick lists
 *   node tools/walk.js clear | key Enter | scroll 600 | scroll top | scroll end | back | look
 *   node tools/walk.js reopen [2027-02-03]           close it and open it again, maybe on a later day
 *   node tools/walk.js keyboard on|off               the space a phone keyboard takes
 *   node tools/walk.js file "Import Backup" test-fixtures/test-household.json
 *   node tools/walk.js stop
 *
 * It can only tap what is on screen and not covered, as a finger can. Every step
 * saves a screenshot (LOOK AT IT) and prints the words on screen. NOTE lines point at
 * things worth a look; they are hints, not verdicts.
 * Outside hosts are blocked, so nothing reaches analytics, Gumroad or Google.
 */
const fs = require('fs'), path = require('path'), http = require('http'), { spawn, execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'test-results', 'walk'), PORT = 8931, CTRL = 8932;
const argv = process.argv.slice(2);

if (argv[0] !== '--serve') {
  const send = body => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: CTRL, method: 'POST' }, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => res(t)); }); q.on('error', rej); q.end(JSON.stringify(body)); });
  (async () => {
    if (argv[0] === 'start') {
      try { await send(['stop']); await new Promise(r => setTimeout(r, 500)); } catch (e) {}
      fs.mkdirSync(OUT, { recursive: true });
      const log = fs.openSync(path.join(OUT, 'server.log'), 'w');
      spawn(process.execPath, [__filename, '--serve'].concat(argv.slice(1)), { detached: true, stdio: ['ignore', log, log], cwd: process.cwd(), env: Object.assign({ NODE_PATH: execSync('npm root -g').toString().trim() }, process.env) }).unref();
      for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 500)); try { return console.log(await send(['look'])); } catch (e) {} }
      console.log('did not start: ' + fs.readFileSync(path.join(OUT, 'server.log'), 'utf8')); process.exit(1);
    }
    try { console.log(await send(argv)); } catch (e) { console.log('not running: node tools/walk.js start'); process.exit(1); }
  })();
} else {
  const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, has = k => argv.includes('--' + k);
  const as = opt('as', 'web'), dir = path.resolve(opt('dir', ROOT)), [W, H] = opt('size', '390x844').split('x').map(Number), phone = W < 700;
  const MIME = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', wasm: 'application/wasm' };
  http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(dir, u);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end('not found'); }
    r.setHeader('content-type', MIME[f.split('.').pop()] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(PORT, '127.0.0.1');
  const UA = { play: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' };
  const NEVER = { play: /gumroad|app store|iphone/i, iphone: /gumroad|licen[sc]e|google play|android|stripe|paypal/i };
  let ctx, page, date = opt('date', ''), n = 0, errors = [], last = '', lastLayers = '';
  const pw = require('playwright');

  async function newPage() {
    page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { errors.push('browser dialog: ' + d.message()); d.accept().catch(() => {}); });
    if (date) await page.clock.install({ time: new Date(date + 'T10:00:00') });
    await page.goto('http://127.0.0.1:' + PORT + opt('page', '/app/dashboard.html') + (as === 'play' ? '?source=twa' : '')); await page.waitForTimeout(1200);
  }
  async function boot() {
    const b = await (opt('browser') === 'webkit' ? pw.webkit : pw.chromium).launch();
    ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: phone && opt('browser') !== 'firefox', hasTouch: phone, serviceWorkers: 'block', timezoneId: 'America/New_York', userAgent: UA[as] || (phone ? UA.play : undefined) });
    const chart = ['node_modules', 'tools/node_modules'].map(d => path.join(ROOT, d, 'chart.js/dist/chart.umd.js')).find(fs.existsSync);
    await ctx.route(u => u.hostname !== '127.0.0.1', r => /chart/i.test(r.request().url()) && chart ? r.fulfill({ path: chart, contentType: 'application/javascript' }) : r.abort());
    if (opt('init')) await ctx.addInitScript({ path: opt('init') });
    await ctx.addInitScript(([t, x]) => { if (localStorage.getItem('__walk')) return; localStorage.setItem('__walk', '1'); if (t) localStorage.setItem('debtfree_theme', 'dark'); if (x) localStorage.setItem('debtfree_text_size', x); }, [has('dark'), opt('text', '')]);
    await newPage();
    if (opt('data')) {
      await page.evaluate(([d, v, prem]) => { if (typeof exitDemo === 'function' && _demoMode) exitDemo(true); localStorage.setItem('debtfree_setup_finish', 'done'); localStorage.setItem('debtfree_last_seen_version', APP_VERSION);
        if (v) setView(v, 'settings'); applyBackupPayload(d); if (prem) { isPremium = true; localStorage.setItem('debtfree_premium', 'true'); } }, [Object.assign(JSON.parse(fs.readFileSync(path.resolve(opt('data')), 'utf8')), has('dark') ? { theme: 'dark' } : {}), opt('view', ''), has('premium')]);
      await reopen();
    }
  }
  async function reopen() { await page.close(); await newPage(); }

  // What a person can see right now, top to bottom, plus things worth a closer look.
  const see = () => page.evaluate(never => {
    const W = document.documentElement.clientWidth, H = innerHeight, notes = [], lines = [];
    const shown = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const top = (x, y) => document.elementFromPoint(x, y);
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
    while ((t = walk.nextNode())) { const s = t.data.replace(/\s+/g, ' ').trim(), e = t.parentElement; if (!s || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || !shown(e)) continue;
      const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect(); if (r.width < 1 || r.bottom < 2 || r.top > H - 2) continue;
      const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 40), 1), W - 2), y = Math.min(Math.max((r.top + r.bottom) / 2, 1), H - 2), at = top(x, y);
      if (at && !e.contains(at) && !at.contains(e)) continue;
      if (r.right > W + 2 || r.left < -2) notes.push('runs off the side: "' + s.slice(0, 50) + '"');
      lines.push([Math.round(r.top), Math.round(r.left), s]); }
    document.querySelectorAll('input,select,textarea').forEach(e => { const r = e.getBoundingClientRect(); if (shown(e) && r.width > 2 && r.top < H && r.bottom > 0 && e.type !== 'hidden' && (top(r.left + r.width / 2, r.top + r.height / 2) === e)) { const l = (e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute('aria-label') || e.placeholder || e.id; lines.push([Math.round(r.top), Math.round(r.left), '[' + l.trim().replace(/\s+/g, ' ') + ': ' + (e.type === 'checkbox' || e.type === 'radio' ? (e.checked ? 'ticked' : 'not ticked') : e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).text : e.value || 'empty') + ']' + (e === document.activeElement ? ' <- cursor' : '')]); } });
    document.querySelectorAll('button,a[href],[role=button]').forEach(e => { const r = e.getBoundingClientRect(); if (!shown(e) || r.width < 1 || r.top < 0 || r.bottom > H) return;
      const at = top(r.left + r.width / 2, r.top + r.height / 2), name = (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40);
      if (!at || !(e.contains(at) || at.contains(e))) return; if (!name) notes.push('a button with no name at ' + Math.round(r.left) + ',' + Math.round(r.top)); if (Math.min(r.width, r.height) < 24) notes.push('small to tap (' + Math.round(r.width) + 'x' + Math.round(r.height) + '): "' + name + '"');
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible') notes.push('cut off inside: "' + name + '"'); });
    if (document.documentElement.scrollWidth > W + 1 && getComputedStyle(document.body).overflowX !== 'hidden') notes.push('the page scrolls sideways');
    if (never) { const m = lines.map(l => l[2]).join(' ').match(new RegExp(never, 'i')); if (m) notes.push('must not appear on this platform: "' + m[0] + '"'); }
    const layers = [...document.querySelectorAll('.modal-overlay:not(.hidden),[role=dialog],.toast')].filter(shown).map(e => e.id || e.className).join(',');
    lines.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const rows = []; lines.forEach(l => { const p = rows[rows.length - 1]; if (p && Math.abs(p[0] - l[0]) < 9) p[1] += '  ' + l[2]; else rows.push([l[0], l[2]]); });
    return { rows, notes: [...new Set(notes)], layers, y: Math.round(scrollY), max: Math.round(document.documentElement.scrollHeight - innerHeight) };
  }, NEVER[as] ? NEVER[as].source : '');

  async function report(title, extra, acted) {
    const s = await see(), f = path.join(OUT, String(++n).padStart(3, '0') + '.png'); await page.screenshot({ path: f });
    const text = s.rows.map(r => r[1]).join('\n'), key = text + s.y, notes = s.notes.concat(extra || []);
    if (acted && key === last) notes.push('NOTHING ON SCREEN CHANGED');
    if (!acted && s.layers !== lastLayers && s.layers) notes.push('opened by itself: ' + s.layers);
    last = key; lastLayers = s.layers; errors.splice(0).forEach(e => notes.push('ERROR ' + e));
    return title + '\nscreenshot ' + f + '   scrolled ' + s.y + ' of ' + s.max + (s.layers ? '   on top: ' + s.layers : '') + '\n' + notes.map(x => 'NOTE ' + x + '\n').join('') + '\n' + s.rows.map(r => String(r[0]).padStart(4) + '  ' + r[1]).join('\n') + '\n';
  }
  // Finds words on a tappable thing; says so when it is off screen or covered instead of reaching past that.
  const find = (words, nth) => page.evaluate(([w, k]) => {
    const H = innerHeight, W = document.documentElement.clientWidth, low = w.toLowerCase(), name = e => ((e.labels && e.labels[0] ? e.labels[0].innerText : '') + ' ' + (e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.placeholder || '')).replace(/\s+/g, ' ').trim().toLowerCase();
    const all = [...document.querySelectorAll('button,a,input,select,textarea,label,summary,[role=button],[role=radio],[role=tab],[onclick],.card-title')].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0 && name(e).includes(low));
    const rank = e => (name(e) === low ? 0 : 1) * 1e6 + name(e).length, inner = all.filter(e => !all.some(o => o !== e && e.contains(o) && o.tagName !== 'INPUT')).sort((a, b) => rank(a) - rank(b));
    const ok = [], off = [], cov = [];
    inner.forEach(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > H || x < 0 || x > W) { off.push(y < 0 ? 'up' : 'down'); return; } const at = document.elementFromPoint(x, y); if (at && (e.contains(at) || at.contains(e))) ok.push([x, y, name(e).slice(0, 60)]); else cov.push(at ? (at.id || at.className || at.tagName) : '?'); });
    return { hit: ok[k - 1], count: ok.length, off, cov };
  }, [words, nth]);
  async function press(x, y) { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); }

  async function run(a) {
    const c = a[0], v = a[1], settle = () => page.waitForTimeout(550);
    if (c === 'look') return report('look');
    if (c === 'tap' || c === 'twice') { const f = await find(v, +a[2] || 1);
      if (!f.hit) return 'CAN\'T TAP "' + v + '": ' + (f.cov.length ? 'on screen but covered by ' + f.cov.join(', ') : f.off.length ? 'not on screen, scroll ' + f.off[0] : 'nothing with those words') + '\n';
      await press(f.hit[0], f.hit[1]); if (c === 'twice') { await page.waitForTimeout(90); await press(f.hit[0], f.hit[1]); } await settle(); return report(c + ' "' + f.hit[2] + '"' + (f.count > 1 ? ' (one of ' + f.count + ')' : ''), [], true); }
    if (c === 'at') { await press(+v, +a[2]); await settle(); return report('tap at ' + v + ',' + a[2], [], true); }
    if (c === 'type') { const at = await page.evaluate(() => /INPUT|TEXTAREA/.test(document.activeElement.tagName)); if (!at) return 'No field has the cursor: tap one first\n'; await page.keyboard.type(v, { delay: 25 }); await settle(); return report('type "' + v + '"', [], true); }
    if (c === 'clear') { await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await settle(); return report('clear', [], true); }
    if (c === 'key') { await page.keyboard.press(v); await settle(); return report('key ' + v, [], true); }
    if (c === 'set') { const f = await find(v, 1); if (!f.hit) return 'CAN\'T REACH "' + v + '"\n'; const h = await page.evaluateHandle(([x, y]) => { const e = document.elementFromPoint(x, y); return e.control || e; }, f.hit); const e = h.asElement(); if (await e.evaluate(q => q.tagName === 'SELECT')) await e.selectOption({ label: a[2] }).catch(() => e.selectOption(a[2])); else await e.fill(a[2]); await settle(); return report('set ' + v, [], true); }
    if (c === 'scroll') { if (v === 'top' || v === 'end') await page.evaluate(e => scrollTo({ top: e ? 1e6 : 0, behavior: 'instant' }), v === 'end'); else { const d = +v || 600; await page.evaluate(d => { let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); while (e && e !== document.body) { const o = getComputedStyle(e).overflowY; if (/auto|scroll/.test(o) && e.scrollHeight > e.clientHeight + 4) { e.scrollBy({ top: d, behavior: 'instant' }); return; } e = e.parentElement; } scrollBy({ top: d, behavior: 'instant' }); }, d); } await settle(); return report('scroll ' + v, [], true); }
    if (c === 'back') { await page.goBack().catch(() => {}); await settle(); return report('back button', ['address ' + page.url()], true); }
    if (c === 'reopen') { if (v) date = v; await reopen(); return report('reopened' + (date ? ' on ' + date : '')); }
    if (c === 'keyboard') { await page.setViewportSize({ width: W, height: v === 'on' ? H - Math.round(H * 0.4) : H }); await settle(); return report('keyboard ' + v); }
    if (c === 'file') { const w = page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), f = await find(v, 1); if (!f.hit) return 'CAN\'T REACH "' + v + '"\n'; await press(f.hit[0], f.hit[1]); const fc = await w; if (!fc) return report('tap "' + v + '"', ['no file picker opened'], true); await fc.setFiles(path.resolve(a[2])); await page.waitForTimeout(900); return report('picked ' + a[2], [], true); }
    if (c === 'offline') { await ctx.setOffline(v !== 'off'); return 'offline ' + (v || 'on') + '\n'; }
    if (c === 'stop') { setTimeout(() => process.exit(0), 50); return 'stopped\n'; }
    return 'unknown step: ' + c + '\n';
  }
  boot().then(() => http.createServer((q, r) => { let t = ''; q.on('data', d => t += d); q.on('end', async () => { try { r.end(await run(JSON.parse(t))); } catch (e) { r.end('walk.js problem: ' + e.message + '\n'); } }); }).listen(CTRL, '127.0.0.1'), e => { console.log(e.stack); process.exit(1); });
}
