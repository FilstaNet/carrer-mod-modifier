// Music bar in the top left corner: plays the audio files of the playlist folders that src/engine/ux-music.js lists, and shows
// and controls the Spotify desktop app (also through ux-music.js; Spotify's sound comes from its own app, not from the game).
// It sits on <body>, outside everything the game re-renders, so music keeps playing between screens. Nothing plays until clicked.
// Four looks from the "Music widget" design canvas, chosen in the Modifier window (ux-overview-ui.js). The page may load no web
// fonts, so Windows' own stand in for the design's.
(function () {
  'use strict';
  if (window.__btierMusic || typeof document === 'undefined') return;
  const KEY = 'btier-music';
  const NOTES = {
    spotify: 'Personal listening only. Not safe to stream.',
    rl: 'Add your own Rocket League tracks. Treat them as not safe to stream.',
    stream: 'Add only music you are cleared to stream.',
    focus: 'Calm music for the office and the transfer window.',
  };
  const DOTS = { spotify: ' mu-warn', rl: ' mu-warn', stream: ' mu-ok', focus: '' };
  const send = (cmd, more) => console.debug('__btier_music__' + JSON.stringify(Object.assign({ cmd }, more)));
  const h = (v) => String(v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const T = (text) => (typeof tl === 'function' ? tl(text) : text);
  const svg = (inner) => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + inner + '</svg>';
  const NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
  const PLAY = svg('<path d="M7 4.8v14.4a1.2 1.2 0 0 0 1.8 1.04l12-7.2a1.2 1.2 0 0 0 0-2.08l-12-7.2A1.2 1.2 0 0 0 7 4.8z"/>');
  const PAUSE = svg('<rect x="6" y="4.5" width="4" height="15" rx="1.4"/><rect x="14" y="4.5" width="4" height="15" rx="1.4"/>');
  const PREV = svg('<rect x="5" y="5" width="2.6" height="14" rx="1"/><path d="M19 6.2v11.6a1 1 0 0 1-1.55.83L9.2 13.1a1.3 1.3 0 0 1 0-2.2l8.25-5.53A1 1 0 0 1 19 6.2z"/>');
  const NEXT = svg('<rect x="16.4" y="5" width="2.6" height="14" rx="1"/><path d="M5 6.2v11.6a1 1 0 0 0 1.55.83l8.25-5.53a1.3 1.3 0 0 0 0-2.2L6.55 5.37A1 1 0 0 0 5 6.2z"/>');

  // ---------- looks ----------
  // shared by all four; & stands for the bar
  const BASE = '&{position:fixed;top:2px;left:10px;z-index:10001;-webkit-app-region:no-drag;width:352px;text-align:left;direction:ltr;line-height:1.35}' +
    '& *{box-sizing:border-box}& p{margin:0}& p:empty{display:none}& svg{width:18px;height:18px;flex:none}' +
    '& button{position:relative;display:flex;align-items:center;font:inherit;cursor:pointer;border:0;background:none;color:inherit;padding:0;margin:0;text-transform:none;letter-spacing:0;text-align:left}' +
    '& button:focus-visible,& input:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    '& .mu-bar{position:relative;display:flex;align-items:center;gap:10px;padding:9px 10px 9px 12px;overflow:hidden}' +
    '& .mu-badge img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}& .mu-badge.mu-cover::after{display:none}' +
    '& .mu-open{flex:1;min-width:0;gap:10px}& .mu-badge{position:relative;overflow:hidden;width:36px;height:36px;display:grid;place-items:center;flex:none}' +
    '& .mu-meta{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}& .mu-t,& .mu-a{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}& .mu-t{font-weight:700;font-size:15px}& .mu-a{font-size:12.5px;font-weight:500}' +
    '& .mu-row{display:flex;align-items:center}& .mu-ib{overflow:hidden;width:44px;height:44px;justify-content:center;flex:none;border-radius:999px;transition:transform .15s ease,background-color .2s ease,box-shadow .2s ease}' +
    '& .mu-ib:hover{transform:translateY(-1px)}& .mu-ib:active{transform:scale(.9)}& .mu-ib svg{position:relative;z-index:1}' +
    '& .mu-panel{position:relative;overflow:hidden;margin-top:8px}& .mu-body{position:relative;z-index:1;display:flex;flex-direction:column;gap:14px;padding:16px;max-height:calc(100vh - 90px);overflow-y:auto}& .mu-body>*{flex:none}' +
    '& .mu-tabs{display:flex;gap:6px}& .mu-tab{overflow:hidden;justify-content:center;flex:1 0 auto;height:32px;padding:0 7px;border-radius:999px;font-size:12.5px;font-weight:700;white-space:nowrap;transition:background-color .2s ease,color .2s ease,transform .15s ease}& .mu-tab:active{transform:scale(.96)}' +
    '& .mu-np{display:flex;gap:14px;align-items:center}& .mu-art{position:relative;width:84px;height:84px;flex:none;overflow:hidden}& .mu-art-in{position:absolute;inset:0}& .mu-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '& .mu-np .mu-meta{gap:3px}& .mu-np .mu-t{font-size:18px;white-space:normal;overflow-wrap:anywhere;max-height:2.7em}& .mu-np .mu-a{font-size:13.5px}' +
    '& .mu-eq{display:flex;align-items:flex-end;gap:3px;height:24px;margin-top:8px}& .mu-eq span{display:block;width:4px;height:100%;border-radius:2px;transform-origin:bottom;animation:mu-eq .72s ease-in-out infinite alternate}' +
    '& .mu-eq span:nth-child(2){animation-duration:.53s;animation-delay:-.2s}& .mu-eq span:nth-child(3){animation-duration:.91s;animation-delay:-.45s}& .mu-eq span:nth-child(4){animation-duration:.61s;animation-delay:-.1s}& .mu-eq span:nth-child(5){animation-duration:.78s;animation-delay:-.55s}& .mu-eq span:nth-child(6){animation-duration:.66s;animation-delay:-.3s}& .mu-eq span:nth-child(7){animation-duration:.85s;animation-delay:-.15s}' +
    '& .mu-eq.mu-paused span{animation-play-state:paused;transform:scaleY(.3)}& .mu-eq.mu-small{height:16px;gap:2px;margin:0;flex:none}& .mu-eq.mu-small span{width:3px}' +
    '& .mu-prog{height:4px;border-radius:2px;overflow:hidden}& .mu-prog i{display:block;height:100%;width:0;border-radius:inherit;transition:width .3s linear}' +
    '& .mu-ctl{display:flex;justify-content:center;align-items:center;gap:18px}& .mu-ctl .mu-play{width:56px;height:56px}& .mu-ctl .mu-play svg{width:22px;height:22px}' +
    '& .mu-note{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:500}& .mu-dot{width:8px;height:8px;border-radius:50%;flex:none;background:currentColor}& .mu-dot.mu-on{animation:mu-blink 2s ease-in-out infinite}' +
    '& .mu-empty,& .mu-msg{font-size:13px;font-weight:500}& .mu-msg{color:var(--mu-warn)}' +
    '& .mu-tracks{display:flex;flex-direction:column;gap:2px;max-height:22vh;overflow-y:auto}& .mu-tracks button{flex:none;min-height:30px;padding:4px 10px;border-radius:8px;font-size:13px;font-weight:500;overflow-wrap:anywhere}& .mu-tracks button:hover,& .mu-tracks button[aria-current="true"]{background:var(--mu-soft)}& .mu-tracks button[aria-current="true"]{color:var(--mu-mark);font-weight:700}' +
    '& .mu-vol{display:flex;align-items:center;gap:10px;font-size:12.5px;font-weight:600}& .mu-vol input{flex:1;min-width:0;accent-color:var(--mu-range)}' +
    '& .mu-wide{justify-content:center;min-height:36px;padding:0 12px;border:1px solid var(--mu-line);border-radius:999px;font-size:13px;font-weight:700}& .mu-wide:hover{background:var(--mu-soft)}' +
    // the game's top gap shrinks with the window (down to 42px): a lower bar there, so it stays off the club card
    '@media (max-height:1049px){&{width:320px}& .mu-bar{gap:8px;padding:3px 6px 3px 8px}& .mu-bar .mu-badge{width:28px;height:28px}& .mu-bar .mu-badge svg{width:15px;height:15px}& .mu-bar .mu-meta{gap:0}& .mu-bar .mu-t{font-size:12.5px;line-height:15px}& .mu-bar .mu-a{font-size:11px;line-height:13px}& .mu-bar .mu-ib{width:30px;height:30px}& .mu-bar .mu-ib svg{width:15px;height:15px}' +
    '& .mu-panel{margin-top:6px}& .mu-body{gap:10px;padding:12px;max-height:calc(100vh - 62px)}& .mu-tab{padding:0 4px;font-size:12px}& .mu-art{width:64px;height:64px}& .mu-np .mu-t{font-size:16px}& .mu-eq{height:18px;margin-top:4px}& .mu-ctl .mu-play{width:48px;height:48px}& .mu-ctl .mu-ib:not(.mu-play){width:38px;height:38px}}';
  const SHARED = '@keyframes mu-eq{0%{transform:scaleY(.18)}45%{transform:scaleY(.8)}70%{transform:scaleY(.45)}100%{transform:scaleY(1)}}@keyframes mu-blink{50%{opacity:.35}}@keyframes mu-spin{to{transform:rotate(360deg)}}' +
    '@keyframes mu-sheen{0%,72%{transform:translateX(-160%) rotate(18deg)}100%{transform:translateX(520%) rotate(18deg)}}@keyframes mu-breathe{50%{transform:scale(1.06)}}@keyframes mu-grow{from{transform:scaleX(0)}}' +
    // the Modifier's Animations switch stops everything; the system's setting spares the equalizer, which shows that music is playing
    '.mod-still #btier-music *,.mod-still #btier-music *::before,.mod-still #btier-music *::after{animation:none!important;transition:none!important}@media (prefers-reduced-motion:reduce){#btier-music *:not(.mu-eq>span),#btier-music *::before,#btier-music *::after{animation:none!important;transition:none!important}}';
  const gloss = (a) => '& .mu-play::after,& .mu-badge::after,& .mu-tab[aria-pressed="true"]::after{content:"";position:absolute;left:2px;right:2px;top:1px;height:52%;border-radius:999px 999px 60% 60%/999px 999px 40% 40%;background:linear-gradient(180deg,rgba(255,255,255,' + a + '),rgba(255,255,255,.04));pointer-events:none}';
  const sheen = (a) => '& .mu-panel::before{content:"";position:absolute;top:-40%;left:0;width:22%;height:180%;background:linear-gradient(90deg,transparent,rgba(255,255,255,' + a + '),transparent);animation:mu-sheen 7s ease-in-out infinite;pointer-events:none}';
  const STYLES = {
    midnight: { name: 'Midnight Gloss', css: '&{--mu-warn:#ffb454;--mu-mark:#c6f432;--mu-soft:rgba(255,255,255,.08);--mu-line:rgba(255,255,255,.14);--mu-range:#c6f432;color:#f2f5f8;font-family:"Segoe UI Variable Text","Segoe UI",Arial,sans-serif}' +
      '& .mu-bar,& .mu-panel{background:linear-gradient(180deg,#1b2331,#0d1219);border:1px solid rgba(255,255,255,.08);box-shadow:0 12px 28px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14)}& .mu-bar{border-radius:16px}& .mu-panel{border-radius:20px}' +
      '& .mu-bar::before{content:"";position:absolute;left:20px;right:20px;top:0;height:1px;background:linear-gradient(90deg,transparent,#c6f432,transparent)}' +
      '& .mu-badge{border-radius:10px;background:linear-gradient(180deg,#2c3749,#141a24);color:#c6f432;border:1px solid rgba(255,255,255,.08)}& .mu-a,& .mu-note,& .mu-empty{color:#9ca8b8}' +
      '& .mu-ib{color:#e8edf3}& .mu-ib:hover{background:rgba(255,255,255,.08)}& .mu-ctl .mu-play{background:linear-gradient(180deg,#e6ff7a,#b8e620 55%,#8dbd00);color:#0b0f14;box-shadow:0 0 26px rgba(198,244,50,.35),inset 0 -3px 6px rgba(0,0,0,.25)}& .mu-ctl .mu-play:hover{box-shadow:0 0 36px rgba(198,244,50,.55),inset 0 -3px 6px rgba(0,0,0,.25)}' +
      '& .mu-tab{color:#c3ccd8;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}& .mu-tab:hover{color:#fff;background:rgba(255,255,255,.08)}& .mu-tab[aria-pressed="true"]{background:linear-gradient(180deg,#e6ff7a,#a6d40f);color:#0b0f14;border-color:transparent;box-shadow:0 0 16px rgba(198,244,50,.3)}' +
      '& .mu-art{border-radius:14px;background:#0b0f15;border:1px solid rgba(255,255,255,.08)}& .mu-art-in{background:radial-gradient(circle,#c6f432 0 6%,transparent 7%),repeating-radial-gradient(circle,rgba(198,244,50,.55) 0 1.5px,transparent 2px 8px)}& .mu-art-in.mu-on{animation:mu-breathe 1.6s ease-in-out infinite}' +
      '& .mu-eq span{background:linear-gradient(180deg,#e6ff7a,#7fae00);box-shadow:0 0 8px rgba(198,244,50,.45)}& .mu-prog{background:rgba(255,255,255,.08)}& .mu-prog i{background:#c6f432;box-shadow:0 0 10px #c6f432}' +
      '& .mu-dot.mu-warn{background:#ff6b6b;box-shadow:0 0 8px #ff6b6b}& .mu-dot.mu-ok{background:#c6f432;box-shadow:0 0 8px #c6f432}' + gloss('.55') + sheen('.07') },
    candy: { name: 'Candy Jelly', css: '&{--mu-warn:#ffe08a;--mu-mark:#ffe08a;--mu-soft:rgba(255,255,255,.14);--mu-line:rgba(255,255,255,.3);--mu-range:#ff9f1a;color:#fff;font-family:"Nunito","Arial Rounded MT Bold","Segoe UI",Arial,sans-serif}' +
      '& .mu-bar,& .mu-panel{background:linear-gradient(180deg,#6a22b8,#3a0b75);border:1px solid rgba(255,255,255,.22);box-shadow:0 12px 28px rgba(90,26,160,.35),inset 0 2px 0 rgba(255,255,255,.28),inset 0 -8px 18px rgba(0,0,0,.25)}& .mu-bar{border-radius:999px;padding-left:10px}& .mu-panel{border-radius:28px}' +
      '& .mu-badge{border-radius:50%;background:linear-gradient(180deg,#ff8ac6,#ff2f84);color:#fff;box-shadow:0 4px 10px rgba(255,47,132,.45)}& .mu-t{font-weight:900}& .mu-a,& .mu-note,& .mu-empty{color:#ead9fd}' +
      '& .mu-ib:hover{background:rgba(255,255,255,.12)}& .mu-ctl .mu-play{background:linear-gradient(180deg,#ff9ccf,#ff3d8b 55%,#d80f69);color:#fff;box-shadow:0 10px 22px rgba(255,61,139,.55),inset 0 -4px 8px rgba(120,0,60,.35)}& .mu-ctl .mu-play:hover{transform:translateY(-2px) scale(1.04)}' +
      '& .mu-tab{color:#f4e8ff;background:rgba(255,255,255,.1);font-weight:800}& .mu-tab:hover{background:rgba(255,255,255,.18)}& .mu-tab[aria-pressed="true"]{background:linear-gradient(180deg,#ffe08a,#ff9f1a);color:#3a1000;box-shadow:0 4px 12px rgba(255,159,26,.45),inset 0 -2px 4px rgba(140,60,0,.3)}' +
      '& .mu-art{border-radius:20px;background:linear-gradient(135deg,#ff8ac6,#ffb35c);box-shadow:inset 0 2px 0 rgba(255,255,255,.4)}& .mu-art-in{inset:7px;border-radius:50%;background:radial-gradient(circle,#ffd36b 0 15%,#1a0630 16% 18%,transparent 19%),conic-gradient(from 0deg,transparent 0 30deg,rgba(255,255,255,.22) 55deg,transparent 80deg,transparent 210deg,rgba(255,255,255,.14) 235deg,transparent 260deg),repeating-radial-gradient(circle,#1a0630 0 2px,#2e0f52 2px 4px);box-shadow:0 4px 10px rgba(0,0,0,.35);animation:mu-spin 3.2s linear infinite;animation-play-state:paused}& .mu-art-in.mu-on{animation-play-state:running}' +
      '& .mu-eq span{width:5px;border-radius:3px;background:linear-gradient(180deg,#ffe08a,#ff3d8b)}& .mu-prog{height:6px;border-radius:3px;background:rgba(255,255,255,.16)}& .mu-prog i{background:linear-gradient(90deg,#ffe08a,#ff3d8b)}& .mu-dot.mu-warn{background:#ff7a9c}& .mu-dot.mu-ok{background:#7dffb3}' + gloss('.7') + sheen('.14') },
    mono: { name: 'Mono Minimal', css: '&{--mu-warn:#c5221f;--mu-mark:#111;--mu-soft:#f0f0ed;--mu-line:#e4e4e0;--mu-range:#111;color:#111;font-family:"Inter","Segoe UI",Arial,sans-serif}' +
      '& .mu-bar,& .mu-panel{background:#fff;border:1px solid #e4e4e0;box-shadow:0 6px 18px rgba(0,0,0,.08)}& .mu-bar{border-radius:12px}& .mu-panel{border-radius:16px}& .mu-badge{border-radius:8px;background:#111;color:#fff}& .mu-t{font-weight:600}& .mu-a,& .mu-note,& .mu-empty{color:#5c5c57}' +
      '& .mu-ib{color:#111}& .mu-ib:hover{background:#f0f0ed;transform:none}& .mu-ctl .mu-play{background:#111;color:#fff}& .mu-ctl .mu-play:hover{background:#333}' +
      '& .mu-tabs{gap:8px;border-bottom:1px solid #ececea}& .mu-tab{border-radius:0;height:auto;padding:0 2px 10px;color:#6b6b66;font-weight:600}& .mu-tab:hover,& .mu-tab[aria-pressed="true"]{color:#111}& .mu-tab[aria-pressed="true"]::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:#111;transform-origin:left;animation:mu-grow .25s ease}' +
      '& .mu-art{border-radius:10px;background:#ececea}& .mu-art-in{background:radial-gradient(circle at 68% 68%,#111 0 30%,transparent 31%),radial-gradient(circle at 30% 30%,#bdbdb8 0 14%,transparent 15%)}& .mu-art-in.mu-on{animation:mu-spin 14s linear infinite}' +
      '& .mu-eq span{background:#111;width:3px;border-radius:1px}& .mu-prog{height:2px;background:#e6e6e2}& .mu-prog i{background:#111}& .mu-dot.mu-warn{background:#c5221f}& .mu-dot.mu-ok{background:#137333}& .mu-wide{border-radius:10px}' },
    studio: { name: 'Studio Dark', css: '&{--mu-warn:#ffb454;--mu-mark:#ff7a1a;--mu-soft:#222226;--mu-line:#26262a;--mu-range:#ff7a1a;color:#f5f5f4;font-family:"Space Grotesk","Bahnschrift","Segoe UI",Arial,sans-serif}' +
      '& .mu-bar,& .mu-panel{background:#151517;border:1px solid #26262a;box-shadow:0 10px 24px rgba(0,0,0,.4)}& .mu-bar{border-radius:10px}& .mu-panel{border-radius:14px}& .mu-badge{border-radius:6px;background:#ff7a1a;color:#111}& .mu-a,& .mu-note,& .mu-empty{color:#a3a3a8}' +
      '& .mu-ib{color:#f5f5f4;border-radius:8px}& .mu-ib:hover{background:#222226;transform:none}& .mu-ctl .mu-play{background:#ff7a1a;color:#111;border-radius:12px}& .mu-ctl .mu-play:hover{background:#ff9040}' +
      '& .mu-tabs{background:#0f0f11;border:1px solid #26262a;border-radius:10px;padding:3px;gap:2px}& .mu-tab{border-radius:7px;height:30px;padding:0 6px;color:#a3a3a8;font-weight:500}& .mu-tab:hover{color:#fff}& .mu-tab[aria-pressed="true"]{background:#26262a;color:#fff;box-shadow:inset 0 -2px 0 #ff7a1a}' +
      '& .mu-art{border-radius:8px;background:#ff7a1a}& .mu-art-in{background:radial-gradient(circle,#111 0 26%,transparent 27%),repeating-linear-gradient(0deg,transparent 0 6px,rgba(0,0,0,.2) 6px 8px)}& .mu-art-in.mu-on{animation:mu-spin 10s linear infinite}' +
      '& .mu-eq span{background:#ff7a1a;border-radius:1px}& .mu-prog{height:3px;background:#2a2a2e}& .mu-prog i{background:#ff7a1a}& .mu-dot.mu-warn{background:#ff5c5c}& .mu-dot.mu-ok{background:#3ddc84}& .mu-wide{border-radius:8px}' },
  };

  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* defaults */ }
  const audio = new Audio();
  audio.volume = saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 0.4;
  let lists = [], msg = '', open = false, failed = 0, way = 1; // way: where a file that cannot play is skipped to
  let tab = NOTES[saved.tab] ? saved.tab : 'rl'; // the playlist shown
  let style = STYLES.hasOwnProperty(saved.style) ? saved.style : 'midnight';
  let now = null; // the loaded track: { id (its playlist), url, title }
  let sp = null, spAt = { pos: 0, dur: 0 }, art = '', artKey = ''; // what the Spotify app last said, how far it is, and its cover

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ tab, style, volume: audio.volume, track: now })); } catch (e) { /* not kept */ } };
  const tracksOf = (id) => (lists.find((l) => l.id === id) || { tracks: [] }).tracks;
  const nameOf = (id) => (lists.find((l) => l.id === id) || { name: '' }).name;
  const spot = (what) => {
    if (what !== 'state' && what !== 'pause' && !audio.paused) audio.pause(); // one music at a time
    send('spotify', { do: what, have: artKey });
  };
  const onSpotify = () => tab === 'spotify' && audio.paused; // the closed bar then shows and controls Spotify
  function start() {
    if (sp && sp.playing) { sp.playing = false; spot('pause'); }
    const p = audio.play(); if (p) p.catch(() => {}); // a file that cannot play raises 'error', handled below
  }

  function load(id, i) {
    const all = tracksOf(id);
    if (!all.length) return;
    const t = all[(i + all.length) % all.length];
    now = { id, url: t.url, title: t.title };
    audio.src = t.url;
    start(); save(); render();
  }
  function step(d) {
    way = d;
    if (!now || !tracksOf(now.id).length) return load(tab, 0);
    const i = tracksOf(now.id).findIndex((t) => t.url === now.url);
    load(now.id, i < 0 ? 0 : i + d); // a file removed meanwhile: back to the first
  }
  function playPause() {
    if (!now) return load(tab, 0);
    if (!audio.paused) return audio.pause();
    if (!audio.src) audio.src = now.url; // the track of last time: opened only now, so a broken one cannot start playing by itself
    start();
  }
  // the panel's own buttons act on the playlist it shows
  function here(what) {
    const mine = now && now.id === tab;
    if (what === 'play') { if (mine) playPause(); else load(tab, 0); }
    else if (mine) step(what === 'prev' ? -1 : 1);
    else load(tab, what === 'prev' ? -1 : 0);
  }

  const css = document.createElement('style');
  css.textContent = SHARED + BASE.replace(/&/g, '#btier-music') + Object.keys(STYLES).map((id) => STYLES[id].css.replace(/&/g, '#btier-music[data-style="' + id + '"]')).join('');
  document.head.appendChild(css);
  const box = document.createElement('div');
  box.id = 'btier-music';
  box.dataset.style = style;
  document.body.appendChild(box);

  const button = (what, label, inner, cls, extra) => '<button type="button" class="' + cls + '" data-mu="' + what + '" data-key="' + what + '" aria-label="' + h(T(label)) + '" title="' + h(T(label)) + '"' + (extra || '') + '>' + inner + '</button>';
  const keys = (prefix, playing, cls) => button(prefix + 'prev', 'Previous track', PREV, cls) +
    button(prefix + (prefix === 'sp-' ? 'toggle' : 'play'), playing ? 'Pause' : 'Play', playing ? PAUSE : PLAY, cls + (prefix ? ' mu-play' : '')) + button(prefix + 'next', 'Next track', NEXT, cls);
  const eq = (bars, playing, cls) => '<span class="mu-eq' + cls + (playing ? '' : ' mu-paused') + '" aria-hidden="true">' + '<span></span>'.repeat(bars) + '</span>';
  const running = () => !!(sp && sp.running);
  const quiet = () => (!sp ? 'Looking for Spotify...' : sp.error ? 'Windows media controls did not answer.' : 'Open the Spotify desktop app and play a song. It shows here.');

  // the song, its progress and the three big buttons; picture: Spotify's cover, else the look's own artwork
  const player = (title, under, picture, playing, prefix) => '<div class="mu-np"><div class="mu-art" aria-hidden="true">' +
    (picture ? '<img alt="" src="' + h(picture) + '">' : '<div class="mu-art-in' + (playing ? ' mu-on' : '') + '"></div>') +
    '</div><div class="mu-meta"><span class="mu-t">' + h(title) + '</span><span class="mu-a">' + h(under) + '</span>' + eq(7, playing, '') + '</div></div>' +
    '<div class="mu-prog" aria-hidden="true"><i></i></div><div class="mu-ctl">' + keys(prefix, playing, 'mu-ib') + '</div>';
  const note = (playing) => '<p class="mu-note"><span class="mu-dot' + DOTS[tab] + (playing ? ' mu-on' : '') + '"></span>' + h(T(NOTES[tab])) + '</p><p class="mu-msg" role="status">' + h(msg) + '</p>';
  const wide = (what, label) => '<button type="button" class="mu-wide" data-mu="' + what + '" data-key="' + what + '">' + h(T(label)) + '</button>';

  function spotifyHtml() {
    if (!running()) return '<p class="mu-empty">' + h(T(quiet())) + '</p>' + note(false);
    return player(sp.title, sp.artist, art, sp.playing, 'sp-') + note(sp.playing);
  }
  function playlistHtml() {
    const all = tracksOf(tab), mine = now && now.id === tab, playing = !!mine && !audio.paused;
    const list = '<div class="mu-tracks">' + all.map((t, i) => '<button type="button" data-mu="track" data-i="' + i + '" data-key="track-' + i + '"' + (now && now.url === t.url ? ' aria-current="true"' : '') + '>' + h(t.title) + '</button>').join('') + '</div>' +
      '<label class="mu-vol">' + h(T('Volume')) + '<input type="range" min="0" max="100" step="1" data-key="volume" value="' + Math.round(audio.volume * 100) + '"></label>';
    return (all.length ? player(mine ? now.title : T('Choose a track'), T(nameOf(tab)), '', playing, 'p-') + note(playing) + list
      : '<p class="mu-empty">' + h(T('No tracks yet. Add audio files to this folder.')) + '</p>' + note(false)) +
      wide('folder', 'Open this playlist\'s folder') + (tab === 'rl' ? wide('rl-spotify', 'Find Rocket League playlists in Spotify') : '');
  }
  function panel() {
    return '<div class="mu-panel"><div class="mu-body"><div class="mu-tabs">' +
      [{ id: 'spotify', name: 'Spotify' }].concat(lists).map((l) => '<button type="button" class="mu-tab" data-mu="tab" data-id="' + h(l.id) + '" data-key="tab-' + h(l.id) + '" aria-pressed="' + (l.id === tab) + '">' + h(T(l.name)) + '</button>').join('') +
      '</div>' + (tab === 'spotify' ? spotifyHtml() : playlistHtml()) + '</div></div>';
  }
  // moved without a redraw: it changes several times a second
  function progress() {
    const bar = box.querySelector('.mu-prog i');
    if (!bar) return;
    const at = tab === 'spotify' ? spAt.pos / spAt.dur : now && now.id === tab ? audio.currentTime / audio.duration : 0;
    bar.style.width = (at > 0 && isFinite(at) ? Math.min(100, at * 100) : 0) + '%';
  }
  function render() {
    const focused = box.contains(document.activeElement) && document.activeElement.getAttribute('data-key');
    const scrolled = box.querySelector('.mu-body'), top = scrolled ? scrolled.scrollTop : 0;
    const list = now && lists.find((l) => l.id === now.id), s = onSpotify();
    const playing = s ? running() && sp.playing : !audio.paused;
    const title = s ? (running() ? sp.title : 'Spotify') : now ? now.title : T('Music');
    const under = s ? (running() ? sp.artist : T('Open the Spotify app')) : list ? T(list.name) : T('Choose a playlist');
    box.innerHTML = '<div class="mu-bar">' +
      button('toggle', 'Music playlists', (s && running() && art ? '<span class="mu-badge mu-cover"><img alt="" src="' + h(art) + '"></span>' : '<span class="mu-badge">' + NOTE + '</span>') + '<span class="mu-meta"><span class="mu-t">' + h(title) + '</span><span class="mu-a">' + h(under) + '</span></span>' + eq(3, playing, ' mu-small'), 'mu-open', ' aria-expanded="' + open + '"') +
      '<div class="mu-row">' + keys('', playing, 'mu-ib') + '</div></div>' + (open ? panel() : '');
    const body = box.querySelector('.mu-body'); if (body) body.scrollTop = top;
    progress();
    if (focused) { const el = box.querySelector('[data-key="' + focused + '"]'); if (el) el.focus({ preventScroll: true }); }
  }
  const show = (on) => { open = on; if (on) send('list'); render(); };

  audio.addEventListener('ended', () => step(1));
  audio.addEventListener('play', () => render());
  audio.addEventListener('pause', () => render());
  audio.addEventListener('timeupdate', () => progress());
  audio.addEventListener('playing', () => { failed = 0; });
  audio.addEventListener('error', () => {
    if (!now) return;
    msg = 'Could not play ' + now.title + '.';
    if (++failed < tracksOf(now.id).length) step(way); else { failed = 0; render(); } // stop after one round of files that all fail
  });

  // clicks and keys stay in the bar: the game's own page handlers must not see them
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button[data-mu]');
    if (!b) return;
    const what = b.dataset.mu;
    if (what !== 'toggle') { msg = ''; failed = 0; way = 1; }
    if (what === 'toggle') show(!open);
    else if (what === 'play') { if (onSpotify()) spot('toggle'); else playPause(); }
    else if (what === 'prev') { if (onSpotify()) spot('prev'); else step(-1); }
    else if (what === 'next') { if (onSpotify()) spot('next'); else step(1); }
    else if (what.startsWith('sp-')) spot(what.slice(3));
    else if (what.startsWith('p-')) here(what.slice(2));
    else if (what === 'rl-spotify') send('rl-spotify');
    else if (what === 'tab') { tab = b.dataset.id; save(); render(); if (tab === 'spotify') spot('state'); }
    else if (what === 'track') load(tab, Number(b.dataset.i));
    else if (what === 'folder') send('open', { id: tab });
  });
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && open) { show(false); box.querySelector('[data-key="toggle"]').focus(); } });
  box.addEventListener('input', (e) => { if (e.target.type === 'range') { audio.volume = e.target.value / 100; save(); } });
  document.addEventListener('click', () => { if (open) show(false); });
  window.addEventListener('focus', () => { if (open) send('list'); }); // files added in Explorer show on the way back

  let first = true;
  window.__btierMusic = {
    styles: () => Object.keys(STYLES).map((id) => [id, STYLES[id].name]),
    style: () => style,
    setStyle(id) { if (!STYLES.hasOwnProperty(id)) return; style = id; box.dataset.style = id; save(); },
    set(s) {
      lists = s.playlists || []; msg = s.msg || '';
      if (first) { // the track of last time is ready, not playing
        first = false;
        const t = saved.track && tracksOf(saved.track.id).find((x) => x.url === saved.track.url);
        if (t) now = { id: saved.track.id, url: t.url, title: t.title };
      }
      render();
    },
    spotify(a) {
      const next = { running: a.running, playing: a.playing, title: a.title, artist: a.artist, error: a.error };
      let cover = artKey;
      if (a.art) { art = a.art; cover = a.artKey; } else if (!a.artKey) { art = ''; cover = ''; }
      const same = JSON.stringify(next) === JSON.stringify(sp) && cover === artKey;
      sp = next; artKey = cover; spAt = { pos: a.pos, dur: a.dur };
      if (tab !== 'spotify') return;
      if (same) progress(); else render(); // redrawn only on a change: it is asked every two seconds
    },
  };
  render();
  send('list');
  if (tab === 'spotify') spot('state');
  setInterval(() => { if (tab === 'spotify') spot('state'); }, 2000);
})();
