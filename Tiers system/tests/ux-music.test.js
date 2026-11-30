'use strict';
// Music bar: playlist folders become file: addresses, only the known folders open, the page skips files that cannot play, the
// Spotify helper's answers are checked and come back in order, and only one music plays at a time.
const assert = require('assert');
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const { EventEmitter } = require('events');
const { list, open, bridge, spotify } = require('../src/engine/ux-music');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btier-music-'));
(async () => {
  assert.deepStrictEqual(list(dir).map((p) => [p.id, p.tracks.length]), [['rl', 0], ['stream', 0], ['focus', 0]], 'no folders yet');

  const opened = [];
  const openPath = async (f) => { opened.push(f); return ''; };
  assert.strictEqual(await open('../..', dir, openPath), '');
  assert.strictEqual(opened.length, 0, 'an unknown id opens nothing');
  assert.strictEqual(await open('stream', dir, openPath), '');
  assert.deepStrictEqual(opened, [path.join(dir, 'Stream safe')]);
  assert(/no app/.test(await open('rl', dir, async () => 'no app')), 'a failure is reported');

  for (const n of ['10 Last.mp3', '2 A #1?.OGG'.replace('?', ''), 'cover.jpg', 'notes.txt']) fs.writeFileSync(path.join(dir, 'Rocket League', n), 'x');
  const rl = list(dir)[0].tracks;
  assert.deepStrictEqual(rl.map((t) => t.title), ['2 A #1', '10 Last'], 'audio only, in number order');
  assert(rl[0].url.startsWith('file://') && rl[0].url.endsWith('/Rocket%20League/2%20A%20%231.OGG'), rl[0].url);

  const heard = {}, ran = [];
  const wc = { isDestroyed: () => false, on: (n, f) => { heard[n] = f; }, executeJavaScript: async (c) => { ran.push(c); } };
  bridge(wc, () => {});
  await heard['console-message']({}, 1, 'something else');
  assert.strictEqual(ran.length, 0);
  await heard['console-message']({ message: '__btier_music__{"cmd":"list"}' });
  assert(ran[0].startsWith('window.__btierMusic&&window.__btierMusic.set({"playlists":'));

  // the Spotify helper, with a stand-in process
  assert(!fs.readFileSync(path.join(__dirname, '..', 'src', 'engine', 'ux-music-spotify.ps1'), 'utf8').includes('"'), 'passed with -Command: no double quotes');
  const kids = [];
  const fake = () => {
    const k = new EventEmitter(); k.written = [];
    k.stdout = new EventEmitter(); k.stdout.setEncoding = () => {};
    k.stdin = { write: (t) => k.written.push(t), on() {} };
    k.kill = () => { k.killed = true; };
    kids.push(k); return k;
  };
  const helper = spotify(fake);
  assert.deepStrictEqual(await helper.ask('quit'), { error: 'unknown command' });
  assert.strictEqual(kids.length, 0, 'nothing starts before a real request');
  const first = helper.ask('state'), second = helper.ask('next');
  assert.deepStrictEqual(kids[0].written, ['state\n', 'next\n']);
  const lines = JSON.stringify({ running: true, playing: true, title: 'T', artist: 'A', art: 'iVBORw0KGgo=', pos: 12.5, dur: -3, extra: 1 }) + '\r\n{"running":false}\r\n';
  kids[0].stdout.emit('data', lines.slice(0, 10)); kids[0].stdout.emit('data', lines.slice(10));
  const song = await first;
  assert.deepStrictEqual([song.title, song.art, song.artKey.length, 'extra' in song], ['T', 'data:image/png;base64,iVBORw0KGgo=', 12, false]);
  assert.deepStrictEqual([song.pos, song.dur], [12.5, 0], 'times are numbers or nothing');
  assert.strictEqual((await second).running, false);
  const odd = helper.ask('state'); kids[0].stdout.emit('data', '{"running":true,"art":"PHN2Zz4="}\n');
  assert.strictEqual((await odd).art, '', 'only PNG and JPEG covers pass');
  const lost = helper.ask('state'); kids[0].emit('exit');
  assert((await lost).error, 'a helper that ends answers what was waiting');
  const stuck = []; for (let i = 0; i < 9; i++) stuck.push(helper.ask('state'));
  assert.strictEqual((await stuck[0]).error, 'no answer');
  assert(kids[1].killed && kids.length === 3, 'a stuck helper is replaced');
  helper.close();

  // the page script, on a stand-in page
  const on = {}, sent = [];
  let src = '', plays = 0, click, tick;
  const audio = { volume: 1, paused: true, addEventListener: (n, f) => { on[n] = f; }, play() { plays++; this.paused = false; }, pause() { this.paused = true; }, set src(v) { src = v; }, get src() { return src; } };
  const el = () => ({ addEventListener: (n, f) => { if (n === 'click') click = f; }, contains: () => false, querySelector: () => null, dataset: {} });
  const window = { addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-music-ui.js'), 'utf8'), {
    window, console: { debug: (m) => sent.push(m) }, Audio: function () { return audio; }, setInterval: (f) => { tick = f; },
    localStorage: { getItem: () => JSON.stringify({ tab: 'focus', volume: 0.2, track: { id: 'focus', url: 'b' } }), setItem() {} },
    document: { createElement: el, head: { appendChild() {} }, body: { appendChild() {} }, addEventListener() {} },
  });
  const press = (what, more) => click({ stopPropagation() {}, target: { closest: () => ({ dataset: Object.assign({ mu: what }, more) }) } });
  const last = () => JSON.parse(sent[sent.length - 1].slice('__btier_music__'.length));
  assert.strictEqual(sent[0], '__btier_music__{"cmd":"list"}');
  const bar = window.__btierMusic;
  assert.strictEqual(bar.styles().map((x) => x[0]).join() + ' / ' + bar.style(), 'midnight,candy,mono,studio / midnight');
  bar.setStyle('toString'); assert.strictEqual(bar.style(), 'midnight', 'only the four looks');
  bar.setStyle('studio'); assert.strictEqual(bar.style(), 'studio');
  window.__btierMusic.set({ playlists: [{ id: 'focus', name: 'Focus', tracks: ['a', 'b', 'c'].map((u) => ({ title: u, url: u })) }] });
  assert.deepStrictEqual([src, plays, audio.volume], ['', 0, 0.2], 'volume comes back, nothing is opened or played by itself');
  press('play'); assert.deepStrictEqual([src, plays], ['b', 1], 'play resumes the track of last time');
  press('next'); press('next'); assert.strictEqual(src, 'a', 'next wraps round');
  press('prev'); assert.strictEqual(src, 'c', 'previous wraps round');
  press('prev'); on.error(); assert.strictEqual(src, 'a', 'going back, a broken file is skipped backwards');
  press('play'); press('play');
  plays = 0;
  for (let i = 0; i < 10 && plays === i; i++) on.error();
  assert.strictEqual(plays, 2, 'files that all fail are tried once each, then it stops');

  press('tab', { id: 'spotify' });
  assert.deepStrictEqual(last(), { cmd: 'spotify', do: 'state', have: '' });
  assert(!audio.paused, 'looking at the Spotify tab does not stop the playlist');
  press('sp-toggle'); assert(audio.paused, 'pressing play for Spotify does');
  window.__btierMusic.spotify({ running: true, playing: true, title: 'S', artist: 'A', art: 'data:image/png;base64,AA==', artKey: 'k' });
  plays = 0;
  press('play'); assert.deepStrictEqual([last(), plays], [{ cmd: 'spotify', do: 'toggle', have: 'k' }, 0], 'the closed bar controls Spotify now');
  tick(); assert.deepStrictEqual(last(), { cmd: 'spotify', do: 'state', have: 'k' });
  press('tab', { id: 'focus' });
  const before = sent.length; tick(); assert.strictEqual(sent.length, before, 'Spotify is asked only while its tab is chosen');
  press('track', { i: '0' }); assert.deepStrictEqual([last().do, plays], ['pause', 1], 'a playlist track pauses Spotify');
  press('p-next'); assert.strictEqual(src, 'b', 'the panel buttons step through the playlist it shows');
  press('p-play'); assert(audio.paused);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ux-music ok');
})().catch((e) => { console.error(e); process.exit(1); });
