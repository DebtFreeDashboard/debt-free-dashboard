// v1.80.4 — payments and lump sums left over from deleted debts.
// Before: a sticky banner above the header listed every entry in full, so a
// restored backup with all debts deleted covered the phone screen. Now: one
// card in the Home flow, details behind a toggle in a scrolling box, removal
// behind a confirm, "Keep for now" for the session. Deleting a debt with
// history asks first and takes the history with it. Needs the repo on 8911.
const { chromium } = require('playwright');
const path = require('path');
const CHART = path.join(__dirname, 'node_modules/chart.js/dist/chart.umd.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };

const today = new Date();
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const daysAgo = n => iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
const base = { hasPromo: false, transferFee: 0, promoApr: null, promoEnd: null, postPromoApr: null, loanType: 'revolving', includeInStrategy: true, type: 'cc' };
const visa = Object.assign({ id: 1, name: 'Visa', balance: 4000, originalBalance: 5000, apr: 22.99, realApr: 22.99, regularApr: 22.99, minPayment: 120 }, base);
const disc = Object.assign({ id: 2, name: 'Discover <b>x</b>', balance: 2000, originalBalance: 3000, apr: 18, realApr: 18, regularApr: 18, minPayment: 60 }, base);
// 45 payments and 2 lump sums for debts 7 and 8, which no longer exist.
const orphanPays = [];
for (let i = 0; i < 45; i++) orphanPays.push({ id: 1000 + i, debtId: i % 2 ? 7 : 8, debtName: i % 2 ? 'Discover' : 'Amazon Promo', amount: 250 + i, date: daysAgo(5 + i * 7) });
const orphanLumps = [{ id: 2001, debtId: 7, debtName: 'Discover', amount: 1500, date: daysAgo(-40) }, { id: 2002, debtId: 8, debtName: 'Amazon Promo', amount: 900, date: daysAgo(-80) }];
const ownPays = [{ id: 11, debtId: 1, debtName: 'Visa', amount: 1000, date: daysAgo(20) }, { id: 12, debtId: 2, debtName: 'Discover <b>x</b>', amount: 1000, date: daysAgo(18) }];
const common = { debtfree_last_seen_version: '9.9.9', debtfree_demo_dismissed: '1', debtfree_setup_finish: 'done', debtfree_extra: '200', debtfree_badges_seeded: '1', debtfree_plan_scope: '1' };

async function open(browser, seed, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 400, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ path: CHART, contentType: 'application/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|clarity\.ms|fonts\.g/, r => r.abort());
  await ctx.addInitScript(s => {
    if (sessionStorage.getItem('__s')) return; sessionStorage.setItem('__s', '1');
    localStorage.clear(); Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v));
  }, seed);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8911/app/dashboard.html'); await p.waitForTimeout(2400);
  await p.evaluate(() => document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(m => { if (m.id !== 'delete-debt-modal') m.classList.add('hidden'); }));
  return { ctx, p, errs };
}
const geo = p => p.evaluate(() => {
  const c = document.getElementById('orphan-card'), cs = getComputedStyle(c), r = c.getBoundingClientRect();
  const hdr = document.querySelector('.sticky-top') || document.querySelector('header');
  return { hidden: c.hidden, pos: cs.position, z: cs.zIndex, h: r.height, top: r.top, text: c.textContent,
    inHome: !!c.closest('#section-dashboard'), firstChild: document.body.firstElementChild && document.body.firstElementChild.id,
    banner: !!document.getElementById('orphan-banner'), hdrTop: hdr ? hdr.getBoundingClientRect().top : null,
    vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth };
});

(async () => {
  const browser = await chromium.launch();

  console.log('A restored backup with every debt deleted (phone, 400px)');
  let seed = Object.assign({}, common, { debtfree_debts: '[]', debtfree_payments: JSON.stringify(orphanPays), debtfree_lumpsums: JSON.stringify(orphanLumps) });
  let { ctx, p, errs } = await open(browser, seed);
  let g = await geo(p);
  ok(!g.hidden && g.inHome, 'card shows inside Home');
  ok(!g.banner && g.firstChild !== 'orphan-card', 'no banner inserted above the header');
  ok(g.pos === 'static' && (g.z === 'auto' || g.z === '0'), 'not sticky, no z-index (position ' + g.pos + ', z ' + g.z + ')');
  ok(g.h < 260, 'one short card: ' + Math.round(g.h) + 'px tall');
  ok(/45 payments and 2 planned lump sums belong to deleted debts/.test(g.text), 'summary line: ' + g.text.slice(0, 70));
  ok(!/Amazon Promo/.test(g.text), 'no per-entry list until asked');
  ok(g.sw <= g.vw, 'no sideways overflow at 400px');
  await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(200);
  g = await geo(p);
  ok(g.hdrTop !== null && Math.abs(g.hdrTop) < 2, 'header stays at the top while scrolling (top ' + g.hdrTop + ')');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#orphan-card .oc-toggle'); await p.waitForTimeout(150);
  let d = await p.evaluate(() => { const l = document.querySelector('#orphan-card .oc-list'); return l ? { n: l.children.length, h: l.getBoundingClientRect().height, sh: l.scrollHeight, ov: getComputedStyle(l).overflowY, first: l.children[0].textContent, btn: document.querySelector('#orphan-card .oc-toggle').textContent } : null; });
  ok(d && d.n === 47, 'Show details lists all 47 entries');
  ok(d && d.h <= 844 * 0.4 + 1 && d.sh > d.h && d.ov === 'auto', 'list scrolls inside a box at most 40% of the screen (' + (d && Math.round(d.h)) + 'px)');
  ok(d && /Planned lump sum/.test(d.first) && d.btn === 'Hide details', 'newest first (a future lump sum), toggle reads Hide details');
  await p.click('#orphan-card .oc-rm'); await p.waitForTimeout(150);
  let c = await p.evaluate(() => ({ t: document.querySelector('#orphan-card .oc-confirm') && document.querySelector('#orphan-card .oc-confirm').textContent, pays: payments.length }));
  ok(c.t && /Remove these 47 entries from the payment log on this device/.test(c.t) && /backup made before now still has them/.test(c.t), 'Remove asks to confirm, says what it removes');
  ok(c.pays === 45, 'nothing removed before confirming');
  await p.click('#orphan-card .btn-ghost:has-text("Cancel")'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !document.querySelector('#orphan-card .oc-confirm') && payments.length === 45), 'Cancel goes back, still nothing removed');
  await p.click('#orphan-card .oc-rm'); await p.click('#orphan-card .oc-yes'); await p.waitForTimeout(300);
  let after = await p.evaluate(() => ({ pays: payments.length, lumps: lumpSums.length, stored: JSON.parse(localStorage.getItem('debtfree_payments')).length, hidden: document.getElementById('orphan-card').hidden, paid: totalPaid(), toast: (document.getElementById('toast-root') || {}).textContent }));
  ok(after.pays === 0 && after.lumps === 0 && after.stored === 0, 'confirmed: payments and lump sums gone, and saved');
  ok(after.hidden && after.paid === 0, 'card gone, total paid recalculated to $0');
  ok(/Removed 47 entries/.test(after.toast || ''), 'toast: ' + after.toast);
  await p.reload(); await p.waitForTimeout(2000);
  ok(await p.evaluate(() => document.getElementById('orphan-card').hidden), 'stays gone after reload');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await ctx.close();

  console.log('Keep for now');
  ({ ctx, p, errs } = await open(browser, seed));
  await p.click('#orphan-card .btn-ghost:has-text("Keep for now")'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.getElementById('orphan-card').hidden && payments.length === 45), 'hidden, nothing removed');
  await p.reload(); await p.waitForTimeout(2000);
  ok(await p.evaluate(() => document.getElementById('orphan-card').hidden), 'stays hidden for the rest of the session');
  await ctx.close();
  ({ ctx, p, errs } = await open(browser, seed));
  ok(await p.evaluate(() => !document.getElementById('orphan-card').hidden), 'comes back in a new session (new launch)');
  await ctx.close();

  console.log('Single entry, mixed with real debts, desktop and Home Screen app');
  seed = Object.assign({}, common, { debtfree_debts: JSON.stringify([visa, disc]), debtfree_payments: JSON.stringify(ownPays.concat([orphanPays[0]])), debtfree_lumpsums: '[]' });
  ({ ctx, p, errs } = await open(browser, seed, { width: 1280, height: 900 }));
  g = await geo(p);
  ok(!g.hidden && /^!?1 payment belongs to a deleted debt/.test(g.text.trim()), 'singular wording: ' + g.text.trim().slice(0, 45));
  ok(/Remove this entry/.test(g.text) && g.h < 200, 'desktop: short card, "Remove this entry"');
  await p.click('#orphan-card .oc-rm'); await p.click('#orphan-card .oc-yes'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => payments.length === 2 && payments.every(x => x.debtId === 1 || x.debtId === 2) && debts.length === 2), 'only the orphan removed; real debts and their payments untouched');
  await ctx.close();
  ({ ctx, p, errs } = await open(browser, Object.assign({}, seed), { width: 393, height: 852 }));
  await p.evaluate(() => { try { Object.defineProperty(navigator, 'standalone', { get: () => true }); } catch (e) {} document.documentElement.classList.add('bnav-pin'); render(); });
  g = await geo(p);
  ok(!g.hidden && g.pos === 'static' && g.h < 220 && g.sw <= g.vw, 'Home Screen app layout: card in flow, ' + Math.round(g.h) + 'px, no overflow');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await ctx.close();

  console.log('Deleting a debt');
  seed = Object.assign({}, common, { debtfree_debts: JSON.stringify([visa, disc, Object.assign({}, visa, { id: 3, name: 'Store card', balance: 300, originalBalance: 300 })]),
    debtfree_payments: JSON.stringify(ownPays), debtfree_lumpsums: JSON.stringify([{ id: 2101, debtId: 2, debtName: 'Discover <b>x</b>', amount: 500, date: daysAgo(-30) }]) });
  ({ ctx, p, errs } = await open(browser, seed));
  await p.evaluate(() => removeDebt(3)); await p.waitForTimeout(200);
  ok(await p.evaluate(() => debts.length === 2 && document.getElementById('delete-debt-modal').classList.contains('hidden')), 'debt with no history: deleted in one tap, as before');
  await p.evaluate(() => removeDebt(2)); await p.waitForTimeout(200);
  let m = await p.evaluate(() => ({ open: !document.getElementById('delete-debt-modal').classList.contains('hidden'), t: document.getElementById('dd-title').textContent, b: document.getElementById('dd-body').textContent, html: document.getElementById('dd-title').innerHTML, n: debts.length }));
  ok(m.open && m.n === 2, 'debt with history: asks first, nothing deleted yet');
  ok(m.t === 'Delete Discover <b>x</b>?' && !/<b>/.test(m.html.replace(/&lt;b&gt;/g, '')), 'title names the debt, escaped: ' + m.t);
  ok(/1 payment and 1 planned lump sum/.test(m.b), 'says what goes with it: ' + m.b);
  await p.click('#delete-debt-modal .btn-ghost:has-text("Cancel")'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => debts.length === 2 && payments.length === 2 && lumpSums.length === 1), 'Cancel keeps everything');
  await p.evaluate(() => removeDebt(2)); await p.click('#delete-debt-modal .dd-yes'); await p.waitForTimeout(300);
  let r = await p.evaluate(() => ({ debts: debts.map(d => d.id), pays: payments.map(x => x.debtId), lumps: lumpSums.length, orphans: findOrphans(), card: document.getElementById('orphan-card').hidden }));
  ok(r.debts.join() === '1' && r.pays.join() === '1' && r.lumps === 0, 'confirmed: debt, its payment and its lump sum removed; Visa untouched');
  ok(!r.orphans.payments.length && !r.orphans.lumps.length && r.card, 'no orphans left behind, no card');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await ctx.close();

  console.log('Example screen');
  ({ ctx, p, errs } = await open(browser, {}));
  ok(await p.evaluate(() => _demoMode && document.getElementById('orphan-card').hidden), 'first visit: example showing, no card');
  await ctx.close();
  ({ ctx, p, errs } = await open(browser, { debtfree_payments: JSON.stringify(orphanPays) }));
  ok(await p.evaluate(() => !_demoMode && !document.getElementById('orphan-card').hidden), 'payments left but no debts: no example, the card shows');
  await ctx.close();

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
