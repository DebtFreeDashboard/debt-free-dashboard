#!/usr/bin/env node
/* verify.js: every check for the website and the Google Play app, one summary.
 * Exit 0 = all passed. It changes nothing, uploads nothing and never touches a signing key.
 *
 *   node tools/verify.js               website + Google Play + last iPhone result
 *   node tools/verify.js web           website only
 *   node tools/verify.js play          Google Play only
 *   node tools/verify.js --fast words  only tests whose name contains a word (not a push gate)
 *   node tools/verify.js --github      don't run the browser tests here: use GitHub's results for this exact code
 *
 * Needs Node and git. The browser tests also need bash, Python and Playwright at the
 * paths the tests use (cloud sessions, GitHub). Where those are missing, as on Kevin's
 * Windows laptop, it uses GitHub's results by itself.
 *
 * Summary format, shared with tools/verify.py in debtfree-ios:
 *   PASS|FAIL  <check>  <passed>/<total>  <seconds>s
 *   VERIFY web: PASS|FAIL
 */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), WIN = process.platform === 'win32';
const RUNS = 'https://api.github.com/repos/DebtFreeDashboard/debt-free-dashboard/actions/workflows/';
const PLAY_TESTS = ['test-play.js', 'test-age-signal.js', 'test-premium-offer.js', 'test-review-prompt.js'];
const args = process.argv.slice(2), rows = [];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const run = (cmd, a, o) => { const r = spawnSync(cmd, a, Object.assign({ cwd: ROOT, encoding: 'utf8', maxBuffer: 1e9 }, o)); return { code: r.status === null ? 1 : r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const git = (...a) => run('git', a);

function row(group, name, ok, counts, t0, why) {
  rows.push({ group, ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name.padEnd(22) + String(counts).padEnd(10) + String(Math.round((Date.now() - t0) / 1000)).padStart(4) + 's' + (why ? '  ' + why : ''));
}

function privacy(g) {
  const t = Date.now(), r = run(process.execPath, ['tools/test-public-data.js']), m = r.out.match(/(\d+) passed, (\d+) failed/);
  row(g, 'no private data', r.code === 0, m ? m[1] + '/' + (+m[1] + +m[2]) : '-', t, r.code ? (r.out.match(/FAIL.*\n\s+(.*)/) || [])[1] : '');
}
function versions() {
  const t = Date.now(), a = (read('app/dashboard.html').match(/APP_VERSION = '([^']+)'/) || [])[1], c = (read('sw.js').match(/CACHE_NAME = 'debtfree-([^']+)'/) || [])[1];
  let v; try { v = JSON.parse(read('app/version.json')).version; } catch (e) { v = 'unreadable'; }
  row('web', 'versions match', !!a && a === c && a === v, a, t, a === c && a === v ? '' : `dashboard ${a}, sw.js ${c}, version.json ${v}`);
}
// Regenerate, compare, and put the file back: this script never leaves a change behind.
function generated() {
  const t = Date.now(), stale = [], list = [['app/dev.html', 'tools/make-dev.js'], ['calculators/assets/engine.js', 'tools/make-calc-engine.js']];
  list.forEach(([f, tool]) => { const p = path.join(ROOT, f), before = fs.readFileSync(p), want = read(f);
    try { if (run(process.execPath, [tool]).code !== 0 || read(f) !== want) stale.push(`${f} (run node ${tool})`); } finally { fs.writeFileSync(p, before); } });
  row('web', 'generated files', !stale.length, (list.length - stale.length) + '/' + list.length, t, stale.length ? 'out of date: ' + stale.join(', ') : '');
}

function canRunHere() {
  if (WIN || args.includes('--github')) return false;
  const root = run('npm', ['root', '-g']).out.trim();
  return run('bash', ['--version']).code === 0 && run('python3', ['--version']).code === 0 && fs.existsSync(path.join(root, 'playwright')) && fs.existsSync('/opt/pw-browsers/chromium');
}
function suite(group, name, words) {
  const t = Date.now(), r = run('bash', ['tools/run-tests.sh'].concat(words)), m = r.out.match(/(\d+) passed, (\d+) failed \(known:(.*)\)/);
  const bad = (r.out.match(/NEW FAILURES:(.*?) {2}->/) || [])[1], known = m && m[3].trim() !== 'none' ? m[3].trim() : '';
  const n = m ? +m[1] + +m[2] : 0;
  row(group, name, r.code === 0 && n > 0, m ? m[1] + '/' + n : '-', t, bad ? 'failed:' + bad + ' (logs: tools/test-results/)' : known ? 'known failures: ' + known : n ? '' : 'no test ran');
}
// The Play tests are part of the full suite: read their results instead of running them twice.
function playFromSuite() {
  const t = Date.now(), s = read('tools/test-results/summary.md'), good = PLAY_TESTS.filter(x => s.includes('| ' + x + ' | pass |'));
  row('play', 'Play app tests', good.length === PLAY_TESTS.length, good.length + '/' + PLAY_TESTS.length, t, PLAY_TESTS.filter(x => !good.includes(x)).join(', '));
}

// GitHub's newest finished run on main counts only if the files it covers are the same here.
async function github(group, name, workflow, covers) {
  const t = Date.now(); let runs;
  try {
    const r = await fetch(RUNS + workflow + '/runs?branch=main&per_page=20', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'debtfree-verify' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('HTTP ' + r.status); runs = (await r.json()).workflow_runs;
  } catch (e) {   // some sandboxes only let curl out
    try { runs = JSON.parse(run('curl', ['-sS', '--max-time', '30', RUNS + workflow + '/runs?branch=main&per_page=20']).out).workflow_runs; } catch (e2) { runs = null; }
  }
  if (!runs) return row(group, name, false, '-', t, 'could not read GitHub');
  const x = runs.find(q => q.conclusion !== 'cancelled');
  if (!x) return row(group, name, false, '-', t, 'no run on main');
  const sha = x.head_sha, s7 = sha.slice(0, 7);
  if (git('cat-file', '-e', sha).code !== 0) git('fetch', '-q', 'origin', 'main');
  if (git('cat-file', '-e', sha).code !== 0) return row(group, name, false, s7, t, 'GitHub tested ' + s7 + ', which is not in this copy: pull first');
  if (git('diff', '--quiet', sha, '--', ...covers).code !== 0 || git('ls-files', '--others', '--exclude-standard', '--', ...covers).out.trim())
    return row(group, name, false, s7, t, 'the files here differ from what GitHub tested (' + s7 + ')');
  if (x.status !== 'completed') return row(group, name, false, s7, t, 'still running: ' + x.html_url);
  row(group, name, x.conclusion === 'success', s7, t, x.conclusion === 'success' ? 'GitHub, ' + x.created_at.slice(0, 10) : x.conclusion + ': ' + x.html_url);
}
const ANDROID = ['android', '.github/workflows/android.yml'];
async function android() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || fs.existsSync(path.join(ROOT, 'android/local.properties'));
  if (!args.includes('--github') && sdk && /version "17/.test(run('java', ['-version']).out)) {
    const t = Date.now(), r = run(WIN ? 'gradlew.bat' : './gradlew', ['--no-daemon', 'testDebugUnitTest', 'bundleRelease'], { cwd: path.join(ROOT, 'android'), shell: WIN });
    return row('play', 'Android app', r.code === 0, r.code === 0 ? '2/2' : '-', t, r.code === 0 ? 'unit tests, unsigned bundle' : (r.out.match(/(FAILED|went wrong:\s*)(.*)/) || [])[0]);
  }
  await github('play', 'Android app', 'android.yml', ANDROID);
}
// Read-only: the iPhone project is private and has its own verify on K-Mac.
function ios() {
  const f = path.join(ROOT, '..', 'debtfree-ios', 'STATUS.md');
  if (!fs.existsSync(f)) return console.log('info  iPhone: debtfree-ios is not next to this folder; its results are in STATUS.md there');
  const s = fs.readFileSync(f, 'utf8').split(/^## /m).slice(1).find(q => /verify|Checks:|TestFlight/i.test(q)) || '';
  console.log('info  iPhone (STATUS.md, as last pulled): ' + s.split('\n').slice(0, 2).join(' ').slice(0, 230));
}

(async () => {
  const t0 = Date.now(), fi = args.indexOf('--fast'), words = fi >= 0 ? args.slice(fi + 1).filter(a => !a.startsWith('--')) : [];
  const only = (fi >= 0 ? args.slice(0, fi) : args).find(a => a === 'web' || a === 'play');
  if (fi >= 0 && !words.length) { console.log('--fast needs at least one word, for example: node tools/verify.js --fast recap'); process.exit(2); }
  const here = canRunHere(), web = only !== 'play', play = only !== 'web' && fi < 0;
  const WEB = ['.', ':(exclude)android', ':(exclude)*.md'];
  privacy(web ? 'web' : 'play');
  if (web) {
    versions(); generated();
    if (fi >= 0) { if (here) suite('web', 'chosen tests', words.concat('ios-contract')); else row('web', 'chosen tests', false, '-', Date.now(), 'this computer can\'t run the browser tests: leave out --fast to use GitHub\'s'); }
    else if (here) suite('web', 'web tests', []); else await github('web', 'web tests', 'tests.yml', WEB);
  }
  if (play) {
    if (!here) { if (!web) await github('play', 'Play app tests', 'tests.yml', WEB); }   // already counted under web otherwise
    else if (web) playFromSuite(); else suite('play', 'Play app tests', PLAY_TESTS);
    await android();
  }
  if (!only && fi < 0) ios();
  console.log('');
  ['web', 'play'].forEach(g => { const r = rows.filter(x => x.group === g); if (r.length) console.log('VERIFY ' + g + ': ' + (r.every(x => x.ok) ? 'PASS' : 'FAIL') + (fi >= 0 ? '  (chosen tests only, not a push gate)' : '')); });
  console.log('(' + rows.length + ' checks, ' + Math.round((Date.now() - t0) / 60000) + ' min)');
  process.exitCode = rows.every(x => x.ok) ? 0 : 1;
})();
