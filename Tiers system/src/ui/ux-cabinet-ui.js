// Trophy cabinet: shelves with a trophy of its own design for every event, side by side as they add up over the years, and a shelf
// for your Awards Night awards. It is the first tab of the game's Trophy room (ux-awards-ui.js), also opened by the Club screen button;
// after a win a Home card leads there and the new trophy is placed on its shelf.
// What is won comes from engine/ux-trophies.js (injected as window.__cabinetRules). Particles come from the Season Recap.
(function () {
  'use strict';
  if (window.__cabinet) return;
  const KEY = 'btier-recap-still', SEEN = 'btier-cabinet-seen', FRESH_DAYS = 14;
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

  // ---------- the trophies themselves: one silhouette per event, metal drawn with gradients and a glint ----------
  const METALS = { gold: ['#7a4b00', '#e3a81c', '#fff3b0', '#d4930d', '#6b3f00'], plat: ['#4b5563', '#b9c6d8', '#ffffff', '#9fb0c8', '#374151'], silver: ['#52525b', '#c4c4cc', '#fafafa', '#9f9fa9', '#3f3f46'], bronze: ['#5a2c0e', '#c0713a', '#ffd3ae', '#a45a28', '#47220b'], ice: ['#0b5a86', '#6fd3f7', '#f0fdff', '#4ab4e6', '#08466b'] };
  const NAMES = { worlds: 'World Championship', major: 'Major', ewc: 'Esports World Cup', kickoff: 'Kick-Off Weekend', challenger: 'Challenger Cup', winter: 'Winter Cup', open: 'Open', lcq: 'Last Chance Qualifier', open1v1: '1v1 Open', open2v2: '2v2 Open', worlds1v1: '1v1 World title', worlds2v2: '2v2 World title', award: 'Awards Night', mvp: 'Tournament MVP' };
  const METAL = { worlds: 'gold', major: 'plat', ewc: 'gold', kickoff: 'silver', challenger: 'bronze', winter: 'ice', open: 'gold', lcq: 'silver', open1v1: 'silver', open2v2: 'silver', worlds1v1: 'gold', worlds2v2: 'gold', award: 'gold', mvp: 'silver' };
  const p = (d) => '<path d="' + d + '"/>';
  const FOOT = p('M44 86h12l3 12H41z') + p('M32 98h36l4 10H28z');
  const STAR = (x, y, r) => { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; pts.push((x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1)); } return p('M' + pts.join('L') + 'z'); };
  const figure = (x, s) => '<circle cx="' + x + '" cy="' + (52 - 18 * s) + '" r="' + 8 * s + '"/>' + p('M' + x + ' ' + (62 - 16 * s) + 'l' + 8 * s + ' ' + 2 * s + 'l' + 11 * s + ' ' + -20 * s + 'l' + 5 * s + ' ' + 3 * s + 'l' + -12 * s + ' ' + 27 * s + 'l' + -2 * s + ' ' + 36 * s + 'h' + -20 * s + 'l' + -2 * s + ' ' + -36 * s + 'l' + -12 * s + ' ' + -27 * s + 'l' + 5 * s + ' ' + -3 * s + 'l' + 11 * s + ' ' + 20 * s + 'z');
  // [solid parts (filled with metal, they also clip the glint), details drawn on top]
  const SHAPES = {
    open: [p('M28 24h44v20c0 18-10 30-22 30S28 62 28 44z') + p('M28 29C8 29 10 60 34 62l1-6C18 53 17 36 28 36z') + p('M72 29c20 0 18 31-6 33l-1-6c17-3 18-20 7-20z') + p('M45 73h10v26H45z') + p('M32 98h36l4 10H28z'), '<path class="tc-cut" d="M31 32h38"/>'],
    major: [p('M50 2l14 56-6 36H42l-6-36z') + p('M34 92h32v7H34z') + '<ellipse cx="50" cy="103" rx="25" ry="7"/>', '<path class="tc-cut" d="M50 2v92M36 58l14 12 14-12M42 94l8-24 8 24"/>'],
    worlds: [STAR(50, 10, 10) + '<circle cx="50" cy="45" r="23"/>' + p('M44 74C26 70 8 56 6 26c8 10 14 12 20 13-6 2-8 3-10 2 4 8 10 11 15 11-3 2-6 2-8 2 6 8 14 11 23 12z') + p('M56 74c18-4 36-18 38-48-8 10-14 12-20 13 6 2 8 3 10 2-4 8-10 11-15 11 3 2 6 2 8 2-6 8-14 11-23 12z') + p('M44 66h12l2 20H42z') + FOOT, '<g class="tc-cut"><ellipse cx="50" cy="45" rx="10" ry="23"/><path d="M27 45h46M31 32h38M31 58h38"/></g>'],
    kickoff: [p('M10 54h80c-3 24-20 34-40 34S13 78 10 54z') + '<ellipse cx="50" cy="54" rx="40" ry="8"/>' + FOOT, '<ellipse class="tc-cut" cx="50" cy="54" rx="31" ry="4"/><path class="tc-cut" d="M20 68q30 14 60 0"/>'],
    challenger: [p('M22 18h56v34L50 86 22 52z') + p('M14 24h8v22l-8-8z') + p('M86 24h-8v22l8-8z') + p('M44 78h12l2 20H42z') + p('M32 98h36l4 10H28z'), '<path class="tc-cut" d="M30 28h40v20L50 72 30 48zM30 36l20 18 20-18"/>'],
    winter: [p('M50 2l11 30-11 56-11-56z') + p('M25 28l14 12 7 48-18-18z') + p('M75 28L61 40l-7 48 18-18z') + p('M10 56l17 8 12 26-20-10z') + p('M90 56l-17 8-12 26 20-10z') + p('M26 88h48l-5 8H31z') + p('M30 98h40l4 10H26z'), '<path class="tc-cut" d="M50 2v86M25 28l21 60M75 28L54 88M39 32l11 12 11-12"/>'],
    ewc: [p('M38 98C20 76 62 66 52 46 44 30 40 20 56 4c-4 16 8 24 14 36 12 24-24 34-14 58z') + p('M48 98c-6-18 30-28 24-50 14 18 6 34-6 50z') + p('M36 98C22 84 26 66 38 56c-6 18 6 26 6 42z') + p('M30 98h40l4 10H26z'), '<path class="tc-cut" d="M42 92c-8-18 26-28 20-46C58 32 50 22 55 8"/>'],
    lcq: [p('M50 30a32 32 0 100 64 32 32 0 100-64z') + p('M32 98h36l4 10H28z') + p('M42 90h16v10H42z'), '<g class="tc-cut"><circle cx="50" cy="62" r="25"/><circle cx="50" cy="62" r="10"/></g>'],
    open1v1: [figure(50, 1) + p('M30 98h40l4 10H26z'), ''],
    open2v2: [figure(33, 0.85) + figure(67, 0.85) + p('M18 94h64l4 14H14z'), ''],
    worlds1v1: [STAR(50, 9, 9) + figure(50, 0.95) + p('M30 98h40l4 10H26z'), ''],
    worlds2v2: [STAR(50, 9, 9) + figure(33, 0.8) + figure(67, 0.8) + p('M18 94h64l4 14H14z'), ''],
    mvp: [p('M28 4h18l8 34-14 6zM72 4H54l-8 34 14 6z') + '<circle cx="50" cy="60" r="27"/>' + p('M45 85h10l2 13H43z') + p('M32 98h36l4 10H28z'), '<circle class="tc-cut" cx="50" cy="60" r="20"/><path class="tc-cut" d="M50 46l4 10h10l-8 7 3 10-9-6-9 6 3-10-8-7h10z"/>'],
    award: [STAR(50, 30, 28) + p('M45 50h10l5 48H40z') + p('M32 98h36l4 10H28z'), '<circle class="tc-cut" cx="50" cy="31" r="8"/>']
  };
  let made = 0;
  function svg(kind) {
    const k = SHAPES[kind] ? kind : 'open', id = 'tc' + ++made, m = METALS[METAL[k]], [solid, detail] = SHAPES[k];
    return '<svg class="tc-art" viewBox="0 0 100 124" aria-hidden="true" style="--g:' + (made % 7) + '"><defs><linearGradient id="' + id + 'm" gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="92" y2="26">' + m.map((c, i) => '<stop offset="' + [0, 0.3, 0.45, 0.68, 1][i] + '" stop-color="' + c + '"/>').join('') + '</linearGradient>' +
      '<clipPath id="' + id + 'c">' + solid + '</clipPath></defs><g fill="url(#' + id + 'm)" stroke="' + m[4] + '" stroke-width="1.2" stroke-linejoin="round">' + solid + '</g><g fill="none" stroke="' + m[2] + '" stroke-width="1.3" opacity=".75">' + detail + '</g>' +
      '<g clip-path="url(#' + id + 'c)"><path class="tc-glint" fill="#fff" opacity=".7" d="M-46-10h14L-62 134h-14z"/></g><rect x="22" y="108" width="56" height="14" rx="2" fill="#25140b" stroke="#6b4a2a"/><rect x="34" y="112" width="32" height="6" rx="1" fill="url(#' + id + 'm)"/></svg>';
  }

  // ---------- pure: what stands on which shelf ----------
  const awardsWon = (c) => ((c.uxGala || {}).nights || []).filter((n) => n.status === 'done').flatMap((n) => (n.awards || []).flatMap((a) =>
    (a.kind === 'team' ? a.nominees : [a.nominees[a.winner]]).filter((w) => w && (c.mode === 'player' && w.playerId != null ? w.playerId === c.userPlayerId : w.mine)).map((w) => ({ key: n.season + ':award:' + a.id + ':' + w.name, k: 'award', award: a.id, who: w.name, season: n.season, date: n.date, teamId: w.teamId }))));
  // your own Tournament MVPs (player career)
  const mvpsWon = (c) => (c.mode !== 'player' ? [] : ((c.uxAwards || {}).mvp || []).filter((m) => m.playerId === c.userPlayerId).map((m) => ({ key: m.season + ':mvp:' + m.key, k: 'mvp', name: m.event, who: m.name, season: m.season, date: m.endDate || '', teamId: m.teamId })));
  function items(c) {
    const rules = window.__cabinetRules, won = rules ? rules.collect(c) : (c.uxCabinet || {}).items || [];
    return won.concat(awardsWon(c), mvpsWon(c));
  }
  // every club of the career, in the order you joined them, with the seasons you were there
  function clubsOf(c, list) {
    const found = new Map(), add = (id, from, to) => { if (id == null || id < 0) return; const x = found.get(id) || { id, from, to }; x.from = Math.min(x.from, from); x.to = Math.max(x.to, to); found.set(id, x); };
    for (const s of (c.uxManager || {}).stints || []) add(s.teamId, s.from, s.to);
    for (const h of c.seasonHistory || []) add(h.userTeamId, h.season, h.season);
    for (const x of (c.uxCabinet || {}).clubs || []) add(x.teamId, x.season, x.season);
    for (const t of list) add(t.teamId, t.season, t.season);
    add(c.userTeamId, c.season || 1, c.season || 1);
    return [...found.values()].sort((a, b) => a.from - b.from || a.to - b.to);
  }
  const SIDE = ['open1v1', 'open2v2', 'worlds1v1', 'worlds2v2'];
  function shelves(list) {
    const rows = [['worlds', 'major'], ['ewc', 'kickoff', 'challenger', 'winter'], ['open', 'lcq']];
    if (list.some((t) => SIDE.includes(t.k))) rows.push(SIDE);
    rows.push(list.some((t) => t.k === 'mvp') ? ['award', 'mvp'] : ['award']);
    return rows.map((kinds) => kinds.map((k) => ({ k, items: list.filter((t) => t.k === k) })));
  }
  const storedSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch (e) { return []; } };
  const seenId = (c, t) => [c.userRegion, t.teamId, t.key, t.date].join('|');
  // won in the last two weeks and not yet watched
  const fresh = (c, list, seen) => list.filter((t) => t.date && c.currentDate <= addDays(t.date, FRESH_DAYS) && !seen.includes(seenId(c, t)));

  const CSS = `
  .history-page:has(.tc-mount){max-width:none!important;width:100%!important}
  .tc{position:relative;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;border-radius:.6em;text-align:left;color:#fbeed8;font-family:inherit;font-size:clamp(13px,min(1.15vw,2vh),42px);background:repeating-linear-gradient(90deg,#2a160b 0 3.2em,#321b0d 3.2em 3.35em,#261309 3.35em 7em);animation:tcFade .4s both}
  .tc::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(90% 80% at 50% 30%,transparent,rgba(0,0,0,.72))}
  .tc>canvas{position:absolute;inset:0;width:100%;height:100%;z-index:8;pointer-events:none}
  .tc-top{display:flex;align-items:center;gap:1em;padding:.5em 1.2em .35em}.tc-head{flex:1;min-width:0;display:flex;align-items:baseline;flex-direction:row-reverse;justify-content:flex-end;gap:1em}.tc-kick{font-size:.85em;font-weight:900;letter-spacing:.38em;text-transform:uppercase;color:#f0b84d}.tc-title{margin:0;font-size:1.4em;line-height:1.05;font-weight:900;text-transform:uppercase}
  .tc button{font:inherit;cursor:pointer;color:inherit}.tc .tc-b{font-size:max(12px,.74em);font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(20,9,3,.8);border:1px solid rgba(255,220,170,.35);border-radius:999px;padding:.6em 1.2em;transition:transform .15s,border-color .15s}.tc .tc-b:hover,.tc .tc-b:focus-visible{border-color:#f0b84d;transform:translateY(-2px)}
  .tc-clubs{display:flex;flex-wrap:wrap;gap:.5em;padding:0 1.2em .4em}.tc-clubs:empty{display:none}.tc .tc-clubs .tc-b{display:flex;align-items:center;gap:.5em;padding:.35em 1em}.tc .tc-clubs .tc-b.on{background:#e8c58a;color:#2a1604;border-color:#e8c58a}.tc-clubs .crest,.tc-clubs img{width:1.5em!important;height:1.5em!important}.tc-clubs .crest img{width:100%!important;height:100%!important}
  .tc-cup small{display:flex;align-items:center;gap:.25em}.tc-cup small .crest,.tc-cup small img{width:1.5em!important;height:1.5em!important}.tc-cup small .crest img{width:100%!important;height:100%!important}
  .tc-case{flex:1;min-height:0;display:flex;flex-direction:column;gap:.5em;margin:0 1.2em .3em;padding:.35em .8em;border:.35em solid #6b4526;border-radius:.8em;background:rgba(10,5,3,.62);box-shadow:inset 0 0 4em #000,0 1em 3em -1em #000}
  .tc-shelf{flex:1;min-height:0;display:flex;gap:.8em;border-bottom:.55em solid #8a5a30;box-shadow:0 .5em .7em -.4em #000;position:relative}
  .tc-shelf::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(rgba(255,214,140,.2),transparent 75%);opacity:0;animation:tcLight .7s forwards;animation-delay:calc(var(--i) * .16s + .15s)}
  .tc-shelf.flash::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(rgba(255,230,170,.55),transparent);animation:tcFlash .9s both}
  .tc-bay{flex:var(--f,1);min-width:0;display:flex;flex-direction:column;align-items:center}
  .tc-row{flex:1;min-height:0;width:100%;display:flex;justify-content:center;align-items:flex-end;perspective:50em}
  .tc .tc-cup{flex:0 1 4.6em;min-width:0;height:100%;max-height:9em;padding:0;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;position:relative;transition:transform .35s cubic-bezier(.2,1.5,.4,1),filter .3s;animation:tcDrop .6s cubic-bezier(.3,1.5,.5,1) both;animation-delay:calc(var(--d) * 70ms + .35s)}
  .tc-cup .tc-art{height:calc(100% - 1.05em);width:auto;max-width:none;overflow:visible;filter:drop-shadow(0 .35em .3em rgba(0,0,0,.65))}.tc-cup small{font-size:.68em;font-weight:900;color:#f6d9a8;line-height:1.5}
  .tc .tc-cup:hover,.tc .tc-cup:focus-visible{z-index:3;transform:translateY(-.35em) scale(1.12) rotateY(22deg);filter:brightness(1.18)}
  .tc-cup.tc-away{visibility:hidden}
  .tc-ghost{height:calc(100% - 1.05em);margin-bottom:1.05em;max-height:8em;opacity:.16;filter:grayscale(1) brightness(1.5)}.tc-ghost .tc-art{height:100%;width:auto}.tc-ghost .tc-glint{display:none}
  .tc-label{max-width:100%;margin:.15em 0 .3em;padding:.1em .8em;border-radius:.3em;background:linear-gradient(#e8c58a,#a97c3f);color:#2a1604;font-size:.72em;font-weight:900;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tc-bay.empty .tc-label{background:rgba(255,230,190,.12);color:#c9ad85}
  .tc-note{height:1.5em;text-align:center;font-weight:800;padding-bottom:.2em}
  .tc-art .tc-glint{animation:tcGlint 5.5s ease-in-out infinite;animation-delay:calc(var(--g) * .75s + 1.4s)}
  .tc-stage{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.7em;text-align:center;background:rgba(8,3,1,.84);animation:tcFade .35s both;cursor:pointer;transition:background .6s}
  .tc-stage::before{content:"";position:absolute;left:50%;top:42%;width:140vmax;height:140vmax;margin:-70vmax;pointer-events:none;z-index:-1;background:repeating-conic-gradient(rgba(255,200,90,.13) 0 6deg,transparent 6deg 18deg);-webkit-mask:radial-gradient(#000,transparent 52%);animation:tcSpin 24s linear infinite;will-change:transform}
  .tc-big{height:52%;transition:transform .75s cubic-bezier(.6,0,.3,1);animation:tcRise .8s cubic-bezier(.2,1.4,.4,1) both}.tc-big .tc-art{height:100%;width:auto;overflow:visible;filter:drop-shadow(0 0 1.4em rgba(255,190,70,.55))}
  .tc-new{font-size:1em;font-weight:900;letter-spacing:.4em;text-transform:uppercase;color:#f0b84d;animation:tcUp .5s .25s both}.tc-name{font-size:3em;line-height:1;font-weight:900;text-transform:uppercase;animation:tcSlam .6s .45s cubic-bezier(.2,1.6,.4,1) both}.tc-sub{font-size:1.15em;font-weight:800;opacity:.85;animation:tcUp .5s .7s both}
  .tc-stage.fly{background:transparent}.tc-stage.fly::before,.tc-stage.fly .tc-new,.tc-stage.fly .tc-name,.tc-stage.fly .tc-sub{opacity:0;animation:none;transition:opacity .3s}
  @keyframes tcFade{from{opacity:0}}@keyframes tcLight{0%{opacity:0}40%{opacity:1}55%{opacity:.35}100%{opacity:1}}@keyframes tcFlash{from{opacity:1}to{opacity:0}}
  @keyframes tcDrop{from{opacity:0;transform:translateY(-3em) scale(.85)}}@keyframes tcGlint{0%{transform:translateX(0)}22%,100%{transform:translateX(210px)}}
  @keyframes tcSpin{to{transform:rotate(360deg)}}@keyframes tcRise{from{opacity:0;transform:translateY(60%) scale(.4)}}@keyframes tcUp{from{opacity:0;transform:translateY(1.2em)}}@keyframes tcSlam{from{opacity:0;transform:scale(2.4)}}
  .tc.settled .tc-shelf::before{animation:none;opacity:1}.tc.settled .tc-cup{animation:none}
  .tc.still *,.tc.still *::before,.tc.still *::after{animation:none!important;transition:none!important}.tc.still .tc-shelf::before{opacity:1}.tc.still .tc-glint{display:none}
  .tc-invite .card-b{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}`;

  // ---------- the cabinet on screen ----------
  let el = null, st = null, fx = null, cues = [];
  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const later = (ms, fn) => cues.push(setTimeout(() => { if (el) fn(); }, ms));
  const hush = () => { cues.forEach(clearTimeout); cues = []; };
  const $ = (s) => el.querySelector(s);
  const burst = (node, n, power) => { if (!fx || !node || !node.isConnected) return; const b = node.getBoundingClientRect(), o = $('canvas').getBoundingClientRect(); fx.burst(b.left - o.left + b.width / 2, b.top - o.top + b.height / 2, n, power); };
  const clubName = (id) => ((typeof teamById === 'function' && teamById(id)) || {}).name || '';
  const awardName = (id) => { const a = window.__gala && window.__gala.AWARDS && window.__gala.AWARDS[id]; return a ? a[0] : 'Award'; };
  const titleOf = (t) => (t.k === 'award' ? T(awardName(t.award)) : t.k === 'mvp' ? T('Tournament MVP') : T(t.name));
  const detail = (t) => [T('Season {n}', { n: t.season }), t.k === 'mvp' ? T(t.name) : t.k === 'award' ? t.who : '', clubName(t.teamId)].filter(Boolean).join(' · ');
  const badge = (id) => (st.clubs.length > 1 && st.club == null && typeof teamById === 'function' && teamById(id) && typeof crest === 'function' ? crest(teamById(id), 'small') : '');
  const shown = () => (st.club == null ? st.list : st.list.filter((t) => t.teamId === st.club));
  const cupEl = (key) => Array.from(el.querySelectorAll('.tc-cup')).find((n) => n.dataset.key === key);
  function seenNow(list) { const c = C(), all = storedSeen().concat(list.map((t) => seenId(c, t))); try { localStorage.setItem(SEEN, JSON.stringify([...new Set(all)].slice(-600))); } catch (e) { /* offered again */ } }

  function draw() {
    let d = 0;
    const list = shown(), c = C(), many = st.clubs.length > 1;
    $('.tc-kick').textContent = T(list.length === 1 ? '1 trophy' : '{n} trophies', { n: list.length });
    $('.tc-title').textContent = !many ? clubName(c.userTeamId) : st.club == null ? T('Your career') : clubName(st.club);
    const years = (x) => (x.from === x.to ? 'S' + x.from : 'S' + x.from + '–S' + x.to);
    $('.tc-clubs').innerHTML = !many ? '' : [{ id: null }].concat(st.clubs).map((x) => '<button type="button" class="tc-b' + (st.club === x.id ? ' on' : '') + '" data-tc="club" data-id="' + (x.id == null ? '' : x.id) + '" aria-pressed="' + (st.club === x.id) + '">' + (x.id == null ? h(T('All career')) : (typeof teamById === 'function' && teamById(x.id) && typeof crest === 'function' ? crest(teamById(x.id), 'small') : '') + '<span>' + h(clubName(x.id) || '?') + ' · ' + years(x) + '</span>') + '</button>').join('');
    $('.tc-case').innerHTML = shelves(list).map((row, i) => '<div class="tc-shelf" style="--i:' + i + '">' + row.map((bay) => {
      const wide = bay.k === 'worlds' || bay.k === 'major' || bay.k === 'open' ? 3 : 1;
      return '<div class="tc-bay' + (bay.items.length ? '' : ' empty') + '" style="--f:' + wide + '"><div class="tc-row">' + (bay.items.length
        ? bay.items.map((t) => '<button type="button" class="tc-cup' + (st.queue.some((q) => q.key === t.key) ? ' tc-away' : '') + '" style="--d:' + (d++ % 24) + '" data-tc="cup" data-key="' + h(t.key) + '" aria-label="' + h(titleOf(t) + ', ' + detail(t)) + '">' + svg(t.k) + '<small>' + badge(t.teamId) + 'S' + h(t.season) + '</small></button>').join('')
        : '<div class="tc-ghost" aria-hidden="true">' + svg(bay.k) + '</div>') + '</div><div class="tc-label">' + h(T(NAMES[bay.k])) + (bay.items.length > 1 ? ' &times;' + bay.items.length : bay.items.length ? '' : ' · ' + h(T('still to win'))) + '</div></div>';
    }).join('') + '</div>').join('');
  }
  function stage(t, kicker) {
    const s = document.createElement('div');
    s.className = 'tc-stage';
    s.innerHTML = '<div class="tc-big">' + svg(t.k) + '</div><div class="tc-new">' + h(kicker) + '</div><div class="tc-name">' + h(titleOf(t)) + '</div><div class="tc-sub">' + h(detail(t)) + '</div>';
    el.appendChild(s);
    return s;
  }
  // one new trophy: shown large, then flown to its place on the shelf
  function present() {
    const t = st.queue[0];
    if (!t) return;
    const s = stage(t, T('New trophy'));
    later(500, () => { burst(s.querySelector('.tc-big'), 80, 520); for (let i = 0; i < 3; i++) later(i * 330, () => fx && fx.burst(el.clientWidth * (0.2 + Math.random() * 0.6), el.clientHeight * (0.15 + Math.random() * 0.35), 40, 420)); });
    later(2700, () => {
      const big = s.querySelector('.tc-big'), cupAt = cupEl(t.key);
      big.style.animation = cupAt.style.animation = 'none'; // both measured where they rest, not mid entrance
      const a = big.querySelector('.tc-art').getBoundingClientRect(), b = cupAt.querySelector('.tc-art').getBoundingClientRect();
      s.classList.add('fly');
      big.style.transform = 'translate(' + (b.left + b.width / 2 - a.left - a.width / 2) + 'px,' + (b.top + b.height / 2 - a.top - a.height / 2) + 'px) scale(' + b.height / a.height + ')';
      later(800, () => {
        s.remove(); st.queue.shift(); seenNow([t]);
        const cup = cupEl(t.key);
        cup.style.animation = 'none'; cup.classList.remove('tc-away'); cup.closest('.tc-shelf').classList.add('flash'); burst(cup, 55, 340);
        later(900, present);
      });
    });
  }
  // everything straight onto the shelves
  function settle() {
    hush();
    el.querySelectorAll('.tc-stage').forEach((n) => n.remove());
    el.querySelectorAll('.tc-away').forEach((n) => n.classList.remove('tc-away'));
    seenNow(st.queue); st.queue = [];
  }

  function act(what, node) {
    if (what === 'still') { settle(); st.still = !st.still; try { localStorage.setItem(KEY, st.still ? '1' : '0'); } catch (e) { /* not kept */ } setStill(); return draw(); }
    if (what === 'club') { settle(); st.club = node.dataset.id === '' ? null : Number(node.dataset.id); el.classList.remove('settled'); return draw(); }
    if (what === 'cup') { const t = st.list.find((x) => x.key === node.dataset.key); if (t) { burst(node, 30, 260); stage(t, T(NAMES[t.k])); } }
  }
  function setStill() {
    el.classList.toggle('still', st.still);
    $('[data-tc="still"]').textContent = T(st.still ? 'Animations: off' : 'Animations: on');
    if (st.still) { if (fx) { fx.stop(); fx = null; } return; }
    const make = window.__recap && window.__recap.particles;
    if (make && !fx) { fx = make($('canvas')); fx.set({ style: 'quiet', colors: ['#ffffff', '#ffe08a', '#f0b84d', '#9fd8ff'] }); } // bursts only
  }
  function unmount() {
    if (!el) return;
    hush();
    if (fx) { fx.stop(); fx = null; }
    el = null;
  }
  function style() { if (!document.getElementById('tc-css')) { const s = document.createElement('style'); s.id = 'tc-css'; s.textContent = CSS; document.head.appendChild(s); } }
  // fills the empty place the Trophy room leaves for it; "again" = the page redrew while the cabinet was already on screen
  function mount(node, again) {
    const c = C();
    const list = items(c), still = stored(), queue = still ? [] : fresh(c, list, storedSeen()).slice(-5); // a long skip: the five newest are presented
    st = { list, still, queue, clubs: clubsOf(c, list), club: null };
    el = node;
    el.classList.add('tc');
    if (again) el.classList.add('settled'); // no second entrance
    const room = el.parentElement.clientHeight; // as tall as the window leaves, without a second scroll bar
    el.style.height = Math.max(340, room > 340 ? room - 4 : window.innerHeight - el.getBoundingClientRect().top - 48) + 'px';
    el.innerHTML = '<div class="tc-top"><div class="tc-head"><div class="tc-kick"></div><h2 class="tc-title"></h2></div><button type="button" class="tc-b" data-tc="still"></button>' +
      '</div><div class="tc-clubs"></div><div class="tc-case"></div><div class="tc-note" aria-live="polite"></div><canvas aria-hidden="true"></canvas>';
    el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('.tc-stage')) return settle(); const hit = e.target.closest('[data-tc]'); if (hit) act(hit.dataset.tc, hit); });
    const note = (e) => { const cup = e.target.closest && e.target.closest('.tc-cup'), t = cup && st.list.find((x) => x.key === cup.dataset.key), line = $('.tc-note'), words = t ? titleOf(t) + ' · ' + detail(t) : ''; if (line.textContent !== words) line.textContent = words; };
    el.addEventListener('mouseover', note); el.addEventListener('focusin', note);
    draw(); setStill();
    if (still) seenNow(fresh(c, list, storedSeen())); else later(again ? 300 : 1500, present);
  }
  function watch() {
    const node = document.querySelector('.tc-mount');
    if (el && el === node) return;
    const again = !!el && !!node;
    unmount();
    if (node && typeof C === 'function' && C()) mount(node, again);
  }
  const open = () => { if (window.__trophyRoom) window.__trophyRoom(); };

  window.__cabinet = { svg, items, clubsOf, shelves, fresh, open };

  // ---------- where it shows in the game ----------
  if (typeof document === 'undefined') return;
  style();
  if (typeof nextMatchCardHtml === 'function') {
    const card = nextMatchCardHtml;
    nextMatchCardHtml = function () { // eslint-disable-line no-global-assign
      let invite = '';
      try {
        const c = C(), list = c ? fresh(c, items(c), storedSeen()) : [], t = list[list.length - 1];
        if (t) invite = '<div class="card tc-invite"><div class="card-h">' + h(T(list.length > 1 ? 'New trophies' : 'New trophy')) + '</div><div class="card-b"><div>' + h(titleOf(t)) + (list.length > 1 ? ' +' + (list.length - 1) : '') + '</div><button type="button" class="btn primary" data-cabinet="open">' + h(T('Watch')) + '</button></div></div>';
      } catch (e) { console.error(e); }
      return invite + card.apply(this, arguments);
    };
  }
  if (typeof MutationObserver !== 'undefined' && document.body) new MutationObserver(() => { try { watch(); } catch (e) { console.error(e); } }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-cabinet]'); if (b) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
