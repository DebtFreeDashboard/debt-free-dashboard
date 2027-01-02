/* test-two-devices.js — two devices, one pretend Google Drive file, the real sync code.
 * Each story changes something on both, syncs A, B, A, and both must end up the same, with
 * every balance equal to its history.   Needs the 8911 server. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const CHART = path.join(__dirname, '../node_modules/chart.js/dist/chart.umd.js');
const HOME = JSON.parse(fs.readFileSync(path.join(__dirname, '../test-fixtures/test-household.json'), 'utf8'));
// The same household as a free user had it: interest stopped after November.
const OLD = JSON.parse(JSON.stringify(HOME)); OLD.accruals = OLD.accruals.filter(a => a.month < '2026-12');
OLD.debts.forEach(d => { const s = (k, f) => (OLD[k] || []).filter(x => x.debtId === d.id && (!f || f(x))).reduce((t, x) => t + x.amount, 0); d.balance = Math.round((d.originalBalance + s('accruals') + s('adjustments') - s('payments', x => !x.pending)) * 100) / 100; });
let pass = 0, fail = 0; const ok = (c, l, d) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + l + (c ? '' : '  ' + JSON.stringify(d))); };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  async function pair(data, day) {
    const drive = { body: null }, errs = [];
    async function device() {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await c.route(u => u.hostname !== 'localhost', async r => { const q = r.request(), u = q.url();
        if (/chart/.test(u)) return r.fulfill({ path: CHART, contentType: 'application/javascript' });
        if (!/www\.googleapis\.com/.test(u)) return r.abort();
        const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
        if (q.method() !== 'GET') { const m = q.postData(); drive.body = m.slice(m.lastIndexOf('Content-Type: application/json\r\n\r\n') + 34, m.lastIndexOf('\r\n--')); return r.fulfill({ headers: h, json: { id: 'f1' } }); }
        return /alt=media/.test(u) ? r.fulfill({ headers: h, contentType: 'application/json', body: drive.body }) : r.fulfill({ headers: h, json: { files: drive.body ? [{ id: 'f1' }] : [] } }); });
      await c.addInitScript(() => localStorage.setItem('debtfree_last_seen_version', '99.0.0'));
      const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.clock.install({ time: new Date(day + 'T10:00:00-05:00') });
      p.open = async d => { if (d) await p.clock.setSystemTime(new Date(d + 'T10:00:00-05:00')); await p.goto('http://localhost:8911/app/dashboard.html'); await p.clock.runFor(1500); await p.waitForTimeout(150); };
      p.sync = async () => { await p.clock.runFor(1000); await p.evaluate(() => { _driveToken = 't'; driveSyncNow(true); }); for (let i = 0; i < 30 && await p.evaluate(() => _driveBusy); i++) await p.waitForTimeout(50); await p.clock.runFor(300); };
      p.do = async (f, a) => { await p.clock.runFor(2000); const r = await p.evaluate(f, a); await p.clock.runFor(500); return r; };
      p.state = () => p.evaluate(() => { const s = (l, d, f) => l.filter(x => x.debtId === d.id && (!f || f(x))).reduce((t, x) => t + x.amount, 0), o = {};
        debts.slice().sort((x, y) => x.id - y.id).forEach(d => { o[d.name] = { bal: d.balance, apr: d.apr, min: d.minPayment, pays: payments.filter(x => x.debtId === d.id).length, int: accruals.filter(x => x.debtId === d.id && x.amount > 0).map(x => x.month + ' ' + x.amount).sort().join(), twice: new Set(accruals.filter(x => x.debtId === d.id).map(x => x.month)).size !== accruals.filter(x => x.debtId === d.id).length, off: +Math.abs(Math.max(0, d.originalBalance + s(accruals, d) + s(adjustments, d) - s(payments, d, x => !x.pending)) - d.balance).toFixed(2) }; });
        return { debts: o, extra: extraMonthly, strategy, date: getPlanSim().months, lumps: lumpSums.length, note: !document.getElementById('interest-note').hidden }; });
      await p.open(); return p;
    }
    const A = await device(), B = await device();
    await A.evaluate(d => applyBackupPayload(d), data); await A.open(); await A.sync(); await B.evaluate(() => exitDemo(true)); await B.sync();
    const same = async (l) => { await A.sync(); await B.sync(); await A.sync(); const x = await A.state(), y = await B.state(); const nx = Object.assign({}, x, { note: 0 }), ny = Object.assign({}, y, { note: 0 });
      ok(JSON.stringify(nx) === JSON.stringify(ny), l + ': both devices agree', Object.keys(x.debts).filter(k => JSON.stringify(x.debts[k]) !== JSON.stringify(y.debts[k])).map(k => [k, x.debts[k], y.debts[k]]).concat([[x.extra, y.extra, x.strategy, y.strategy, x.lumps, y.lumps, x.date, y.date]]));
      const bad = Object.entries(x.debts).filter(([, d]) => d.off > 0.01 || d.twice); ok(!bad.length, l + ': every balance equals its history', bad); return x; };
    return { A, B, same, drive, end: async () => { ok(!errs.length, 'no errors', errs); await A.context().close(); await B.context().close(); } };
  }
  const pay = (id, amt, day) => [id, amt, day];
  const log = ([id, amt, day]) => { logPaymentCore(id, amt, day); closeCelebrate(); };

  { const t = await pair(HOME, '2027-01-05'), { A, B } = t; let s = await t.same('a new phone joins');
    ok(Object.keys(s.debts).length === 6, 'the new phone has all six debts');
    await A.do(log, pay(1, 500, '2027-01-05')); await B.do(log, pay(1, 75, '2027-01-04')); await B.do(log, pay(2, 110, '2027-01-05'));
    const n = s.debts['Everyday Visa'].bal; s = await t.same('a payment on each phone, same debt'); ok(Math.abs(s.debts['Everyday Visa'].bal - (n - 575)) < 0.01, 'both payments count once', [n, s.debts['Everyday Visa']]);
    await A.do(() => { const d = debts.find(x => x.id === 2); d.apr = 19.99; save(); render(); }); await B.do(() => { const d = debts.find(x => x.id === 1); d.minPayment = 222; extraMonthly = 333; save(); render(); });
    s = await t.same('different edits'); ok(s.debts['Everyday Visa'].min === 222 && s.debts['Airline Mastercard Signature Rewards'].apr === 19.99 && s.extra === 333, 'every edit is kept', s);
    await A.do(() => { const x = payments.find(q => q.amount === 75); deletePayment(x.id); }); s = await t.same('a payment removed on one phone'); ok(Math.abs(s.debts['Everyday Visa'].bal - (n - 500)) < 0.01, 'it stays removed', s.debts['Everyday Visa']);
    await B.do(log, pay(3, 5000, '2027-01-05')); await A.do(log, pay(3, 90, '2027-01-05')).catch(() => {}); s = await t.same('one phone pays it off while the other logs a payment');
    await A.do(() => _removeDebtNow(5)); await B.do(log, pay(5, 60, '2027-01-05')); s = await t.same('deleted on one, paid on the other');
    await A.open('2027-02-02'); await B.open('2027-02-02'); s = await t.same('both open in February'); ok(/2027-02/.test(s.debts['Everyday Visa'].int), 'February interest is there once', s.debts['Everyday Visa'].int);
    await t.end(); }

  for (const [l, a, c, out] of [['one takes the interest out, the other never answers', false, null, true], ['one keeps it, the other takes it out', true, false, true], ['both keep it', true, true, false]]) {
    const t = await pair(OLD, '2026-11-25'), { A, B } = t; const before = (await t.same('before the update')).debts['Everyday Visa'].bal;
    await A.open('2027-01-05'); await B.open('2027-01-05'); ok((await A.state()).note && (await B.state()).note, l + ': both phones explain the added interest');
    if (a !== null) await A.do(k => interestNote(k), a); if (c !== null) await B.do(k => interestNote(k), c);
    const s = await t.same(l), v = s.debts['Everyday Visa']; ok(out ? v.bal === before : v.bal > before, l + (out ? ': it stays out' : ': it stays in, once'), [before, v]);
    await A.open(); await B.open(); const e = await t.same(l + ', opened again'); ok(e.debts['Everyday Visa'].bal === v.bal, l + ': nothing comes back', e.debts['Everyday Visa']); await t.end(); }
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
