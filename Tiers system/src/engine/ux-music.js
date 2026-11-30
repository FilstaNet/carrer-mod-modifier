'use strict';
// Main-process side of the music bar (src/ui/ux-music-ui.js): each playlist is a folder in the player's Music folder, and the
// Spotify tab mirrors the desktop app. The page's security policy blocks the web but allows local files, so it gets file: addresses.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const PREFIX = '__btier_music__';
const PLAYLISTS = [{ id: 'rl', name: 'Rocket League' }, { id: 'stream', name: 'Stream safe' }, { id: 'focus', name: 'Focus' }];
const AUDIO = /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i;
// No official Rocket League playlist link could be confirmed, so the button opens Spotify's search.
const RL_SPOTIFY = 'spotify:search:Rocket%20League%20x%20Monstercat';

function root() {
  let music; try { music = require('electron').app.getPath('music'); } catch (e) { music = path.join(require('os').homedir(), 'Music'); }
  return path.join(music, 'RL Career Hub Modifier');
}

function list(dir) {
  return PLAYLISTS.map((p) => {
    const folder = path.join(dir, p.name);
    let names = [];
    try { names = fs.readdirSync(folder).filter((n) => AUDIO.test(n)); } catch (e) { /* not made yet */ }
    names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return { id: p.id, name: p.name, tracks: names.map((n) => ({ title: n.replace(AUDIO, ''), url: pathToFileURL(path.join(folder, n)).href })) };
  });
}

// Makes the folders on first use and shows one. Only the three known folders can be opened. Answers '' or what went wrong.
async function open(id, dir, openPath) {
  const p = PLAYLISTS.find((x) => x.id === id);
  if (!p) return '';
  try {
    for (const x of PLAYLISTS) fs.mkdirSync(path.join(dir, x.name), { recursive: true });
    const failed = await openPath(path.join(dir, p.name));
    return failed ? 'Could not open the folder: ' + failed : '';
  } catch (e) { return 'Could not open the folder: ' + e.message; }
}

// ---- Spotify: ux-music-spotify.ps1 reads and controls the desktop app through Windows media controls. ----
const COMMANDS = ['state', 'toggle', 'pause', 'next', 'prev'];
function startHelper() {
  const shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'); // the full path: nothing else on PATH may stand in
  const script = fs.readFileSync(path.join(__dirname, 'ux-music-spotify.ps1'), 'utf8');
  return spawn(shell, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
}

// Another program wrote these: only known fields leave, and the cover only if it really is a PNG or JPEG.
function clean(line) {
  let j; try { j = JSON.parse(line); } catch (e) { return { error: 'unreadable answer' }; }
  if (!j || j.error) return { error: String((j && j.error) || 'unreadable answer') };
  const seconds = (v) => (typeof v === 'number' && v > 0 && v < 1e6 ? v : 0);
  const out = { running: j.running === true, playing: j.playing === true, title: String(j.title || ''), artist: String(j.artist || ''), pos: seconds(j.pos), dur: seconds(j.dur), art: '', artKey: '' };
  const kind = typeof j.art === 'string' && /^[A-Za-z0-9+/]+=*$/.test(j.art) && (j.art.startsWith('iVBOR') ? 'png' : j.art.startsWith('/9j/') ? 'jpeg' : '');
  if (kind) { out.art = 'data:image/' + kind + ';base64,' + j.art; out.artKey = crypto.createHash('sha1').update(j.art).digest('hex').slice(0, 12); }
  return out;
}

// One helper process, started on first use and closed after a quiet minute. It answers in the order asked.
function spotify(start = startHelper, quiet = 60000) {
  let child = null, waiting = [], idle = null;
  function end(why) {
    const old = child, left = waiting;
    child = null; waiting = []; clearTimeout(idle);
    if (old) old.kill();
    left.forEach((done) => done({ error: why }));
  }
  function open() {
    const c = start();
    let buf = '';
    c.stdout.setEncoding('utf8');
    c.stdout.on('data', (d) => {
      if (c !== child) return;
      const lines = (buf + d).split('\n');
      buf = lines.pop();
      lines.forEach((l) => { const done = waiting.shift(); if (done) done(clean(l)); });
    });
    c.stdin.on('error', () => { /* it ended: 'exit' says so */ });
    c.on('error', (e) => { if (c === child) end(e.message); });
    c.on('exit', () => { if (c === child) end('the helper ended'); });
    return c;
  }
  return {
    ask(cmd) {
      if (!COMMANDS.includes(cmd)) return Promise.resolve({ error: 'unknown command' });
      if (waiting.length >= 8) end('no answer'); // stuck: start afresh
      return new Promise((done) => {
        try { if (!child) child = open(); } catch (e) { return done({ error: e.message }); }
        clearTimeout(idle);
        idle = setTimeout(() => end('closed'), quiet);
        if (idle.unref) idle.unref();
        waiting.push(done);
        child.stdin.write(cmd + '\n');
      });
    },
    close: () => end('closed'),
  };
}

// The page talks to us through console messages (as the updater does); we answer with executeJavaScript.
const seen = new WeakSet();
const player = spotify();
let told = false; // the log gets the first Spotify problem only: the page asks every two seconds
function bridge(wc, log) {
  if (seen.has(wc)) return;
  seen.add(wc);
  const call = (fn, data) => { if (!wc.isDestroyed()) wc.executeJavaScript('window.__btierMusic&&window.__btierMusic.' + fn + '(' + JSON.stringify(data) + ')').catch(() => {}); };
  const send = (msg) => call('set', { playlists: list(root()), msg });
  wc.on('console-message', async (e, level, message) => {
    const m = typeof e.message === 'string' ? e.message : message;
    if (typeof m !== 'string' || !m.startsWith(PREFIX)) return;
    try {
      const c = JSON.parse(m.slice(PREFIX.length));
      if (c.cmd === 'list') send('');
      else if (c.cmd === 'open') send(await open(c.id, root(), (f) => require('electron').shell.openPath(f)));
      else if (c.cmd === 'rl-spotify') await require('electron').shell.openExternal(RL_SPOTIFY).catch(() => send('Could not open Spotify. Is the app installed?'));
      else if (c.cmd === 'spotify') {
        const a = await player.ask(c.do);
        if (a.error && !told) { told = true; log('music bar, Spotify: ' + a.error); }
        if (a.art && a.artKey === c.have) delete a.art; // the page has this cover already
        call('spotify', a);
      }
    } catch (x) { log('music bar: ' + x.message); }
  });
}

module.exports = { list, open, bridge, spotify };
