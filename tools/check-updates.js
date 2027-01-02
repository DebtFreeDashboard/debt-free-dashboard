/* check-updates.js — real old releases, from git history, updated to the working copy.
 *   node tools/check-updates.js              14 releases since v1.40, free and Premium
 *   node tools/check-updates.js 1.80.3       only that one
 * Each: open the old app on Nov 25, restore invented data, log a payment in it, then open the
 * new app on Jan 2. Nothing may be lost, and a balance may only move by interest or payments on
 * record. Not in run-tests.sh: GitHub's test run has no history. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const R = path.join(__dirname, '..'), git = (...a) => execFileSync('git', ['-C', R, ...a], { maxBuffer: 1 << 27, encoding: 'utf8' });
const WANT = process.argv.slice(2).length ? process.argv.slice(2) : '1.40.0 1.45.0 1.51.11 1.54.9 1.60.0 1.68.0 1.71.0 1.74.0 1.77.0 1.80.3 1.83.0 1.87.0 1.89.0 1.90.1'.split(' ');
const CH = fs.readFileSync(R + '/node_modules/chart.js/dist/chart.umd.js', 'utf8'), at = {};
for (const h of git('log', '--format=%h', '--', 'app/version.json').trim().split('\n')) { try { const v = JSON.parse(git('show', h + ':app/version.json')).version; if (!at[v]) at[v] = h; } catch (e) {} }
const data = n => { const d = JSON.parse(fs.readFileSync(`${R}/test-fixtures/test-${n}.json`, 'utf8'));
  if (n === 'household') { d.accruals = d.accruals.filter(a => a.month < '2026-12'); d.payments = d.payments.filter(p => p.date < '2026-11-25' || p.pending);
    d.debts.forEach(x => { const s = (k, f) => (d[k] || []).filter(y => y.debtId === x.id && (!f || f(y))).reduce((t, y) => t + y.amount, 0); x.balance = Math.round((x.originalBalance + s('accruals') + s('adjustments') - s('payments', y => !y.pending)) * 100) / 100; }); } return d; };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); let bad = 0, n = 0;
  for (const v of WANT) { if (!at[v]) { console.log('FAIL ' + v + ' not in history'); bad++; continue; }
    const old = { html: git('show', at[v] + ':app/dashboard.html'), json: git('show', at[v] + ':app/version.json') };
    for (const fx of ['household', 'primary']) for (const prem of [false, true]) { n++;
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), er = []; let now = false;
      await c.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'app.test') return /chart/.test(u.href) ? r.fulfill({ contentType: 'application/javascript', body: CH }) : r.abort();
        if (u.pathname === '/app/dashboard.html') return r.fulfill({ contentType: 'text/html', body: now ? fs.readFileSync(R + '/app/dashboard.html', 'utf8') : old.html });
        if (u.pathname === '/app/version.json') return r.fulfill({ contentType: 'application/json', body: now ? fs.readFileSync(R + '/app/version.json', 'utf8') : old.json }); return r.fulfill({ status: 404, body: '' }); });
      const p = await c.newPage(); p.on('pageerror', e => er.push(e.message)); await p.clock.install({ time: new Date('2026-11-25T10:00:00-05:00') });
      const go = async () => { await p.goto('https://app.test/app/dashboard.html'); await p.clock.runFor(2500); await p.waitForTimeout(150); };
      const snap = () => p.evaluate(() => { const o = {}; debts.forEach(d => { const s = (a, f) => a.filter(x => x.debtId === d.id && (!f || f(x))).reduce((t, x) => t + x.amount, 0), paid = s(payments, x => !x.pending), int = s(accruals); o[d.name] = { bal: d.balance, apr: d.apr, min: d.minPayment, int, paid, off: d.originalBalance + int + s(adjustments) - paid - d.balance }; });
        return { o, set: [debts.length, extraMonthly, strategy, isPremium].join(), pays: payments.length, lumps: lumpSums.length, demo: typeof _demoMode !== 'undefined' && _demoMode }; });
      const why = []; try {
        await go(); await p.evaluate(() => { if (typeof _demoMode !== 'undefined' && _demoMode) exitDemo(true); }); await p.setInputFiles('input[onchange*="importData"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data(fx))) }); await p.waitForTimeout(150);
        await p.evaluate(x => { isPremium = x; const d = debts.find(y => y.balance > 200); payments.push({ id: nextId++, debtId: d.id, debtName: d.name, amount: 50, date: '2026-11-25', note: 'old' }); d.balance = Math.round((d.balance - 50) * 100) / 100; save(); render(); }, prem); await go();
        const a = await snap(); now = true; await p.clock.setSystemTime(new Date('2027-01-02T10:00:00-05:00')); await go(); await p.clock.runFor(3000); const z = await snap(); await go(); const again = await snap();
        if (a.set !== z.set) why.push(a.set + ' -> ' + z.set); if (z.pays < a.pays || z.lumps < a.lumps || z.demo) why.push('something is missing');
        for (const k in a.o) { const A = a.o[k], Z = z.o[k] || {}; if (!(Math.abs((Z.bal - A.bal) - ((Z.int - A.int) - (Z.paid - A.paid))) < 0.011)) why.push(k + ' moved by itself ' + A.bal + ' -> ' + Z.bal); if (A.apr !== Z.apr || A.min !== Z.min) why.push(k + ' terms changed'); if (!(Math.abs(A.off - Z.off) < 0.011)) why.push(k + ' no longer equals its history'); }
        if (JSON.stringify(z.o) !== JSON.stringify(again.o)) why.push('changes again at the next open');
      } catch (e) { why.push(e.message.slice(0, 200)); } if (er.length) why.push('page error ' + er[0]);
      console.log((why.length ? 'FAIL ' : 'PASS ') + v + ' ' + fx + ' ' + (prem ? 'Premium' : 'free') + (why.length ? '  ' + why.join(' | ') : '')); if (why.length) bad++; await c.close(); } }
  await b.close(); console.log(`\n${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
