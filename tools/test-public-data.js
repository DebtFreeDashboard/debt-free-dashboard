#!/usr/bin/env node
/* test-public-data.js: nothing private in this public repo.
 *
 *   node tools/test-public-data.js     (no browser, no server, about a second)
 *
 * - every file in test-fixtures/ has its own README section that says "Made-up data"
 * - no backup export (debts + payments) sits anywhere else
 * - no keys, certificates or access tokens
 * It can't tell a real figure from an invented one: whoever adds test data still
 * has to make the numbers up (Project_Instructions.md, "Testing expectations").
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const KEY_FILE = /\.(p8|p12|pem|cer|key|mobileprovision|keystore|jks)$|(^|\/)\.env/i;
const KEY_TEXT = new RegExp(['BEGIN (EC |RSA |OPENSSH )?PRIVATE' + ' KEY', 'gh[pousr]_[A-Za-z0-9]{30}', 'github_pat' + '_[A-Za-z0-9_]{30}', 'AIza[0-9A-Za-z_-]{35}'].join('|'));

function isBackup(text) {
  try { const d = JSON.parse(text); return !!d && Array.isArray(d.debts) && Array.isArray(d.payments); } catch (e) { return false; }
}
// files: [{ name: 'test-fixtures/x.json', text }]; readme: test-fixtures/README.md
function problems(files, readme) {
  const out = [], sections = {};
  readme.split(/^## /m).slice(1).forEach(s => { const m = s.match(/^`([^`]+)`/); if (m) sections[m[1]] = s; });
  files.forEach(f => {
    if (KEY_FILE.test(f.name)) out.push(f.name + ': key or certificate file');
    if (f.text !== undefined && KEY_TEXT.test(f.text)) out.push(f.name + ': contains a key or token');
    if (f.name.startsWith('test-fixtures/') && f.name !== 'test-fixtures/README.md') {
      const s = sections[f.name.slice('test-fixtures/'.length)];
      if (!s) out.push(f.name + ': no section in test-fixtures/README.md');
      else if (!/Made-up data/.test(s)) out.push(f.name + ': its README section does not say "Made-up data"');
    } else if (/\.json$/i.test(f.name) && isBackup(f.text)) out.push(f.name + ': looks like an exported backup');
  });
  return out;
}
module.exports = { problems };

if (require.main === module) {
  let pass = 0, fail = 0;
  const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m + (c || !d ? '' : '\n      ' + d)); };
  const git = a => require('child_process').execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(Boolean);
  // Tracked files plus new ones not committed yet, so it also works before a commit.
  const names = [...new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']))].filter(n => fs.existsSync(path.join(ROOT, n)) && fs.statSync(path.join(ROOT, n)).isFile());
  const files = names.map(name => ({ name, text: /\.(png|jpe?g|webp|mp4|ico|woff2?|gz|wasm|jar|traineddata)$/i.test(name) ? undefined : fs.readFileSync(path.join(ROOT, name), 'utf8') }));
  const bad = problems(files, fs.readFileSync(path.join(ROOT, 'test-fixtures/README.md'), 'utf8'));
  ok(!bad.length, files.length + ' files: no private data, keys or undeclared test data', bad.join('\n      '));
  // The check itself has to be able to fail.
  const B = '{"debts":[],"payments":[]}', R = '# x\n\n## `a.json` x\n\n**Made-up data.**\n\n## `b.json` x\n\nsomething\n';
  const hit = (name, text) => problems([{ name, text }], R).length === 1;
  ok(!problems([{ name: 'test-fixtures/a.json', text: B }], R).length, 'a declared made-up file passes');
  ok(hit('test-fixtures/b.json', B) && hit('test-fixtures/c.json', B), 'an undeclared one, or one not called made-up, fails');
  ok(hit('tools/my-backup.json', B) && !hit('app/version.json', '{"version":"1"}'), 'a backup anywhere else fails; other JSON does not');
  ok(hit('x/upload.keystore') && hit('notes.md', '-----BEGIN ' + 'PRIVATE KEY-----'), 'key files and key text fail');
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
