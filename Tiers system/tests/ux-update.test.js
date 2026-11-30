'use strict';
// Updater: a download must match the released file before it replaces the exe; the player is told when the game version differs.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const https = require('https');
const { Readable } = require('stream');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'updtest-'));
process.env.LOCALAPPDATA = tmp; // before the require: the updater keeps its settings there
const U = require('../src/engine/ux-update');

// ---- game version ----
const made = '0.2.0-beta.36';
assert.strictEqual(U.gameNote(made, made), '');
assert.strictEqual(U.gameNote('', made), '', 'unknown game version: nothing to say');
assert.strictEqual(U.gameNote(made, undefined), '');
for (const have of ['0.2.0-beta.37', '0.2.0-beta.100', '0.2.0', '0.3.0-beta.1', '1.0.0']) assert(/made for game 0\.2\.0-beta\.36.*newer/.test(U.gameNote(have, made)), have + ' is newer');
for (const have of ['0.2.0-beta.35', '0.2.0-beta.9', '0.1.9']) assert(/older/.test(U.gameNote(have, made)), have + ' is older');
// fails when the extracted game is updated and version.json is not
assert.strictEqual(require('../version.json').game, require('../../app_extracted/package.json').version, 'version.json "game" names the game version the Modifier is built against');

// ---- the popup ----
const shown = [];
const page = () => {
  const p = { window: {}, document: { addEventListener() {}, querySelector: () => null, body: {} }, console: { debug() {} }, MutationObserver: class { observe() {} }, requestAnimationFrame() {}, showModal: (h) => shown.push(h), closeModal() {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-update-ui.js'), 'utf8'), p);
  return (o) => p.window.__btierUpd.set(Object.assign({ current: '0.12.1', auto: true, phase: 'idle', latest: '', msg: '', game: '' }, o));
};
let set = page();
set({}); set({ phase: 'uptodate' });
assert.strictEqual(shown.length, 0, 'nothing to tell');
set({ game: 'GAME NOTE' }); set({ game: 'GAME NOTE', phase: 'checking' });
assert(shown.length === 1 && shown[0].includes('GAME NOTE') && !shown[0].includes('Update now'), 'told once');
set({ game: 'GAME NOTE', phase: 'available', latest: '0.13.0' }); set({ game: 'GAME NOTE', phase: 'available', latest: '0.13.0' });
assert(shown.length === 2 && shown[1].includes('GAME NOTE') && shown[1].includes('Update now') && shown[1].includes('0.13.0'), 'the update popup repeats the note');
shown.length = 0; set = page();
set({ phase: 'available', latest: '0.13.0' }); set({ phase: 'done', latest: '0.13.0' });
assert(shown.length === 2 && !shown[0].includes('Game version') && shown[0].includes('Later') && shown[1].includes('is installed') && !shown[1].includes('Update now'), 'update popups as before');

// ---- the download ----
let body;
https.get = (url, options, answer) => { // stands in for GitHub: no network
  const r = new Readable({ read() {} }); r.statusCode = 200; r.headers = {};
  process.nextTick(() => { answer(r); r.push(body); r.push(null); });
  const req = { on: () => req }; return req;
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const exe = path.join(tmp, 'Modifier.exe');
const install = async (digest, size) => {
  fs.writeFileSync(exe, 'MZ old');
  await U.apply({ url: 'https://example.invalid/m.exe', size: size === undefined ? body.length : size, digest, latest: '9.9.9' }, exe);
};
(async () => {
  body = Buffer.from('MZ the new release');
  for (const digest of ['sha256:' + sha(body), 'sha256:' + sha(body).toUpperCase(), undefined, null]) {
    await install(digest);
    assert.strictEqual(fs.readFileSync(exe, 'utf8'), body.toString(), 'installed with digest ' + digest);
    assert.strictEqual(fs.readFileSync(exe + '.old', 'utf8'), 'MZ old');
  }
  await assert.rejects(install('sha256:' + sha(Buffer.from('something else'))), /does not match/);
  await assert.rejects(install('sha256:' + sha(body), body.length + 1), /incomplete/);
  assert.strictEqual(fs.readFileSync(exe, 'utf8'), 'MZ old', 'a refused download leaves the exe alone');
  assert(!fs.existsSync(exe + '.new'), 'and nothing behind');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('updater ok');
})().catch((e) => { console.error(e); process.exit(1); });
