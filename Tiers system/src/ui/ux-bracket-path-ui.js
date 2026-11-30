// Bracket path: when your run in an event ends (knocked out, or the event is over), a Home card offers your route: your group and the
// playoffs drawn large, a line that grows from match to match while the camera follows your club, then the whole picture and the verdict.
// Reads the event's own slots and fixtures; saves nothing in the career. Particles come from the Season Recap; Animations on/off is shared.
(function () {
  'use strict';
  if (window.__bpath) return;
  const KEY = 'btier-recap-still', SEEN = 'btier-path-seen';
  const BW = 290, BH = 96, COL = 340, ROW = 132, GAP = 40, HEAD = 70; // board units; the camera scales them to the screen
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

  // ---------- pure: the route ----------
  const ROUNDS = { open: 'Opening match', win: 'Winners match', winners: 'Winners match', elim: 'Elimination match', dec: 'Decider', decider: 'Decider', ubr: 'Upper bracket', lbr: 'Lower bracket', r16: 'Round of 16', qf: 'Quarterfinal', sf: 'Semifinal', final: 'Grand final' };
  const kindOf = (id) => (/-(open|winners|win|elim|decider|dec|ubr|lbr|r16|qf|sf|final)/.exec(id) || [])[1] || '';
  // where each match of one stage sits: a column per step from the first matches, spread evenly over the height, lower bracket below
  function layout(slots, x0, height) {
    const byId = new Map(slots.map((s) => [s.id, s])), memo = new Map();
    const depth = (s) => { if (!memo.has(s.id)) { memo.set(s.id, 0); memo.set(s.id, Math.max(0, ...[s.a, s.b].map((r) => (r && byId.has(r.from) ? depth(byId.get(r.from)) + 1 : 0)))); } return memo.get(s.id); };
    const cols = [];
    for (const s of slots) (cols[depth(s)] = cols[depth(s)] || []).push(s);
    const pos = new Map(), low = (s) => (/^(elim|lbr)$/.test(kindOf(s.id)) ? 1 : 0);
    cols.forEach((list, k) => list.slice().sort((a, b) => low(a) - low(b)).forEach((s, i) => pos.set(s.id, { x: x0 + k * COL, y: HEAD + ((i + 0.5) / list.length) * height - BH / 2 })));
    return { pos, width: cols.length * COL };
  }
  function pathOf(c, e) {
    const me = c.userTeamId, all = e.slots || [], has = (s) => s.teamA === me || s.teamB === me;
    const fixtures = new Map((c.fixtures || []).map((f) => [f.id, f]));
    const playoff = all.filter((s) => /\dP-/.test(s.id));
    const group = (e.groups || []).find((g) => all.some((s) => s.id.startsWith(g.prefix + '-') && has(s)));
    const stages = [group ? { name: group.letter || group.prefix.slice(-1), group: true, slots: all.filter((s) => s.id.startsWith(group.prefix + '-')) } : null, playoff.length ? { name: 'Playoffs', slots: playoff } : null].filter(Boolean);
    // your matches in the order they were played: group stage first, then each step of the playoffs
    const route = [];
    for (const st of stages) route.push(...st.slots.filter((s) => has(s) && s.winner != null).map((s) => ({ s, d: (fixtures.get(s.fixtureId) || {}).date || '', g: !!st.group })).sort((a, b) => b.g - a.g || a.d.localeCompare(b.d)));
    if (!route.length) return null;
    const last = route[route.length - 1].s, lost = last.winner !== me;
    // the run is over: beaten with nowhere left to go, or the whole event is finished
    const out = lost && !all.some((s) => [s.a, s.b].some((r) => r && r.from === last.id && r.take === 'loser'));
    if (!out && e.stage !== 'done') return null;
    const height = Math.max(4, ...stages.map((st) => { const n = layout(st.slots, 0, 1), c2 = {}; for (const p of n.pos.values()) c2[p.x] = (c2[p.x] || 0) + 1; return Math.max(...Object.values(c2)); })) * ROW;
    const boxes = [], heads = []; let x = 0;
    for (const st of stages) {
      const l = layout(st.slots, x, height);
      heads.push({ x, text: st.group ? 'Group {g}' : 'Playoffs', g: st.name });
      for (const s of st.slots) {
        const f = fixtures.get(s.fixtureId), score = (id) => (f && f.played ? (f.homeId === id ? f.homeWins : f.awayWins) : null);
        const side = (id) => ({ id: id == null ? null : id, score: id == null ? null : score(id), won: s.winner != null && s.winner === id });
        boxes.push(Object.assign({ id: s.id, round: ROUNDS[kindOf(s.id)] || '', sides: [side(s.teamA), side(s.teamB)], mine: route.some((r) => r.s === s), links: [s.a, s.b].filter((r) => r && l.pos.has(r.from)).map((r) => r.from) }, l.pos.get(s.id)));
      }
      x += l.width + GAP;
    }
    const steps = route.map(({ s }) => {
      const box = boxes.find((b) => b.id === s.id), mine = box.sides[s.teamA === me ? 0 : 1], them = box.sides[s.teamA === me ? 1 : 0];
      return { id: s.id, round: box.round, won: s.winner === me, opponent: them.id, mine: mine.score, theirs: them.score };
    });
    const row = (e.standings || []).find((r) => r.teamId === me), kind = kindOf(last.id);
    const champion = !lost && kind === 'final';
    const verdict = champion ? 'Champions' : kind === 'final' ? 'Runner-up' : row && !out ? 'Finished #{n}' : /\dP-/.test(last.id) ? 'Out in the {r}' : 'Out in the group stage';
    const date = route.map((r) => r.d).sort().pop() || e.endDate;
    return { key: c.season + ':' + e.id, name: e.name, date, boxes, heads, steps, champion, verdict, vars: { n: row && row.placement, r: (ROUNDS[kind] || '').toLowerCase() }, prize: (row && row.prize) || 0, width: x - GAP - (COL - BW), height: HEAD + height };
  }
  // the freshest finished run, offered for a few days after its last match
  function current(c) {
    const events = (c.events || []).concat((c.uxMajors || {}).events || []).filter((e) => !e.swiss && !e.skipped && (e.season == null || e.season === c.season) && e.startDate && e.startDate <= c.currentDate && c.currentDate <= addDays(e.endDate || e.startDate, 5));
    const there = (p) => { const rules = window.__cabinetRules, at = rules ? rules.clubAt(c, p.date, c.season) : null; return at == null || at === c.userTeamId; }; // not a run from before you joined
    return events.map((e) => pathOf(c, e)).filter((p) => p && c.currentDate <= addDays(p.date, 3) && there(p)).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  }

  const CSS = `
  .bpath{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;outline:0;color:#f4f7ff;font-family:inherit;font-size:clamp(13px,min(1.3vw,2.2vh),48px);background:radial-gradient(90% 90% at 50% 20%,#1b2560,#0a0f2c 55%,#03040e);animation:bpathFade .35s both}
  .bpath>canvas{position:absolute;inset:0;width:100%;height:100%;z-index:5;pointer-events:none}
  .bpath-top{display:flex;align-items:center;gap:1em;padding:1.2em 3vw .6em;z-index:2}.bpath-head{flex:1;min-width:0}.bpath-kick{font-size:.85em;font-weight:900;letter-spacing:.38em;text-transform:uppercase;color:#ffd84d;animation:bpathRise .5s both}.bpath-title{margin:0;font-size:2.5em;line-height:1.05;font-weight:900;text-transform:uppercase;animation:bpathRise .6s .06s both}
  .bpath button{font:inherit;cursor:pointer;color:inherit}.bpath .bpath-b{font-size:max(12px,.74em);font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(5,8,28,.8);border:1px solid rgba(200,215,255,.35);border-radius:999px;padding:.6em 1.2em;transition:transform .15s,border-color .15s}.bpath .bpath-b:hover,.bpath .bpath-b:focus-visible{border-color:#ffd84d;transform:translateY(-2px)}
  .bpath-view{flex:1;min-height:0;position:relative;overflow:hidden}
  .bpath-board{position:absolute;left:0;top:0;transform-origin:0 0;transition:transform .95s cubic-bezier(.6,0,.2,1);will-change:transform;font-size:16px;line-height:1.2}
  .bpath-board svg{position:absolute;left:0;top:0;overflow:visible}.bpath-board svg path{fill:none;stroke:rgba(160,180,255,.2);stroke-width:3}
  .bpath-board svg path.bpath-way{stroke:#ffd84d;stroke-width:7;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;filter:drop-shadow(0 0 8px #ffb52e);transition:stroke-dashoffset .7s ease-in-out}.bpath-board svg path.bpath-way.on{stroke-dashoffset:0}
  .bpath-h{position:absolute;top:0;white-space:nowrap;font-size:30px;font-weight:900;letter-spacing:.24em;text-transform:uppercase;color:#8ea4ff}
  .bpath-box{position:absolute;width:290px;height:96px;display:flex;flex-direction:column;border-radius:12px;background:#111842;border:2px solid rgba(150,170,255,.22);transition:transform .45s cubic-bezier(.2,1.6,.4,1),opacity .4s,border-color .3s,box-shadow .3s}
  .bpath-box small{position:absolute;left:0;bottom:100%;margin-bottom:5px;font-size:12px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;opacity:.6;white-space:nowrap}
  .bpath-side{flex:1;display:flex;align-items:center;gap:10px;padding-left:12px;min-height:0;font-weight:800;text-transform:uppercase}.bpath-side+.bpath-side{border-top:1px solid rgba(150,170,255,.18)}
  .bpath-side .crest,.bpath-side img{width:28px!important;height:28px!important;flex:none}.bpath-side .crest img{width:100%!important;height:100%!important}.bpath-side span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bpath-side b{align-self:stretch;width:46px;display:grid;place-items:center;font-size:22px;background:rgba(0,0,0,.28);border-radius:0 10px 10px 0}.bpath-side+.bpath-side b{border-radius:0 0 10px 0}
  .bpath-side.win b{background:#e9eeff;color:#0a0f2c}.bpath-box:not(.mine){opacity:.45}
  .bpath-box.mine .bpath-side.me{color:#ffd84d}.bpath-box.mine .bpath-side b{color:transparent;background:rgba(0,0,0,.28)}
  .bpath-box.mine.shown{border-color:#7dffb0;box-shadow:0 0 34px -6px #7dffb0}.bpath-box.mine.shown.lost{border-color:#ff7a7a;box-shadow:0 0 34px -6px #ff7a7a}
  .bpath-box.mine.shown .bpath-side b{color:inherit;animation:bpathSlam .5s cubic-bezier(.2,1.7,.4,1) both}.bpath-box.mine.shown .bpath-side.win b{background:#ffd84d;color:#231800}
  .bpath-box.now{transform:scale(1.12);z-index:2}
  .bpath-tag{position:absolute;right:-14px;top:-18px;font-style:normal;font-size:17px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;padding:4px 14px;border-radius:999px;background:#7dffb0;color:#03251a;animation:bpathSlam .5s .18s cubic-bezier(.2,1.7,.4,1) both}.bpath-box.lost .bpath-tag{background:#ff7a7a;color:#2b0505}
  .bpath-foot{min-height:7.2em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.35em;text-align:center;padding:0 1em 1em;z-index:2}
  .bpath-cap{font-size:1.5em;font-weight:900;text-transform:uppercase;animation:bpathRise .4s both}.bpath-sub{font-size:1.1em;font-weight:800;opacity:.85;animation:bpathRise .4s .08s both}
  .bpath-verdict{font-size:3.4em;line-height:1;font-weight:900;text-transform:uppercase;animation:bpathSlam .65s cubic-bezier(.2,1.6,.4,1) both}.bpath-verdict.gold{color:#ffd84d;text-shadow:0 0 .6em #ff9f1c}
  @keyframes bpathFade{from{opacity:0}}@keyframes bpathRise{from{opacity:0;transform:translateY(1.1em)}}@keyframes bpathSlam{from{opacity:0;transform:scale(2.3)}}
  .bpath.still,.bpath.still *,.bpath.jump *{animation:none!important;transition:none!important}
  .bpath-invite .card-b{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}`;

  // ---------- the route on screen ----------
  let el = null, st = null, fx = null, cues = [];
  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const later = (ms, fn) => cues.push(setTimeout(() => { if (el) fn(); }, ms));
  const hush = () => { cues.forEach(clearTimeout); cues = []; };
  const $ = (s) => el.querySelector(s);
  const club = (id) => (typeof teamById === 'function' && teamById(id)) || null;
  const nameOf = (id) => (club(id) || {}).name || T('To be decided');
  const boxEl = (id) => el.querySelector('.bpath-box[data-id="' + id + '"]');
  const burst = (node, n, power) => { if (!fx || !node || !node.isConnected) return; const b = node.getBoundingClientRect(); fx.burst(b.left + b.width / 2, b.top + b.height / 2, n, power); };
  const wire = (a, b) => { const x1 = a.x + BW, y1 = a.y + BH / 2, x2 = b.x, y2 = b.y + BH / 2, m = (x1 + x2) / 2; return 'M' + x1 + ' ' + y1 + ' C' + m + ' ' + y1 + ' ' + m + ' ' + y2 + ' ' + x2 + ' ' + y2; };

  function board(p, me) {
    const at = new Map(p.boxes.map((b) => [b.id, b]));
    const lines = p.boxes.flatMap((b) => b.links.map((from) => '<path d="' + wire(at.get(from), b) + '"/>')).join('');
    const way = p.steps.slice(1).map((s, i) => '<path class="bpath-way" data-to="' + s.id + '" pathLength="1" d="' + wire(at.get(p.steps[i].id), at.get(s.id)) + '"/>').join('');
    const side = (s) => '<div class="bpath-side' + (s.won ? ' win' : '') + (s.id === me ? ' me' : '') + '">' + (club(s.id) && typeof crest === 'function' ? crest(club(s.id), 'small') : '') + '<span>' + h(nameOf(s.id)) + '</span><b>' + (s.score == null ? '&ndash;' : s.score) + '</b></div>';
    return '<svg width="' + p.width + '" height="' + p.height + '">' + lines + way + '</svg>' + p.heads.map((x) => '<div class="bpath-h" style="left:' + x.x + 'px">' + h(T(x.text, { g: x.g })) + '</div>').join('') +
      p.boxes.map((b) => '<div class="bpath-box' + (b.mine ? ' mine' : '') + '" data-id="' + h(b.id) + '" style="left:' + b.x + 'px;top:' + b.y + 'px"><small>' + h(T(b.round)) + '</small>' + b.sides.map(side).join('') + '</div>').join('');
  }
  // the camera: on one match, or (no id) on the whole picture
  function camera(id) {
    const v = $('.bpath-view'), w = v.clientWidth, hgt = v.clientHeight, b = id && st.p.boxes.find((x) => x.id === id);
    const s = b ? Math.min(w / 760, hgt / 330) : Math.min(w / (st.p.width + 80), hgt / (st.p.height + 40));
    const cx = b ? b.x + BW / 2 : st.p.width / 2, cy = b ? b.y + BH / 2 : st.p.height / 2;
    st.at = id || null;
    $('.bpath-board').style.transform = 'translate(' + (w / 2 - cx * s) + 'px,' + (hgt / 2 - cy * s) + 'px) scale(' + s + ')';
  }
  function reveal(step) {
    const node = boxEl(step.id);
    node.classList.add('shown'); node.classList.toggle('lost', !step.won);
    if (!node.querySelector('.bpath-tag')) node.insertAdjacentHTML('beforeend', '<em class="bpath-tag">' + h(T(step.won ? 'Win' : 'Loss')) + '</em>');
  }
  function travel(i) {
    const step = st.p.steps[i];
    el.querySelectorAll('.bpath-box.now').forEach((n) => n.classList.remove('now'));
    const line = el.querySelector('.bpath-way[data-to="' + step.id + '"]');
    if (line) line.classList.add('on');
    camera(step.id);
    $('.bpath-foot').innerHTML = '<div class="bpath-cap">' + h(T(step.round)) + '</div><div class="bpath-sub">' + h(T('against {name}', { name: nameOf(step.opponent) })) + '</div>';
    later(900, () => {
      reveal(step); boxEl(step.id).classList.add('now');
      $('.bpath-sub').textContent = T(step.won ? 'You beat {name}' : '{name} beat you', { name: nameOf(step.opponent) }) + (step.mine == null ? '' : '  ' + step.mine + '–' + step.theirs);
      if (step.won) burst(boxEl(step.id), 34, 360);
    });
  }
  function finale() {
    hush();
    st.done = true;
    const p = st.p, wins = p.steps.filter((s) => s.won).length;
    p.steps.forEach(reveal);
    el.querySelectorAll('.bpath-way').forEach((n) => n.classList.add('on'));
    el.querySelectorAll('.bpath-box.now').forEach((n) => n.classList.remove('now'));
    camera();
    const money = p.prize && C().mode !== 'player' ? (typeof fmtMoney === 'function' ? fmtMoney(p.prize) : '$' + p.prize) : '';
    $('.bpath-foot').innerHTML = '<div class="bpath-verdict' + (p.champion ? ' gold' : '') + '">' + h(T(p.verdict, p.vars)) + '</div><div class="bpath-sub">' + h([T('Matches won: {w}', { w: wins }), T('lost: {l}', { l: p.steps.length - wins }), money].filter(Boolean).join('  ·  ')) + '</div>';
    if (p.champion && fx) for (let i = 0; i < 8; i++) later(i * 330, () => fx && fx.burst(el.clientWidth * (0.12 + Math.random() * 0.76), el.clientHeight * (0.18 + Math.random() * 0.45), 50, 480));
    try { localStorage.setItem(SEEN, seenKey(p)); } catch (e) { /* the card stays */ }
    if (typeof render === 'function') render();
  }
  // whole picture first, then match by match, then the whole picture again
  function play() {
    hush();
    st.done = false;
    el.classList.add('jump');
    $('.bpath-board').innerHTML = board(st.p, st.me);
    $('.bpath-foot').innerHTML = '<div class="bpath-cap">' + h(T('Your route')) + '</div>';
    camera();
    void el.offsetHeight; // the starting picture is on screen before anything moves
    el.classList.remove('jump');
    if (st.still) return finale();
    st.p.steps.forEach((s, i) => later(1100 + i * 2300, () => travel(i)));
    later(1100 + st.p.steps.length * 2300, finale);
  }
  // straight to the end: a click while it plays
  function settle() { el.classList.add('jump'); finale(); void el.offsetHeight; el.classList.remove('jump'); }
  const seenKey = (p) => { const c = C(); return [c.userTeamId, c.userRegion, c.currentDate.slice(0, 4), p.key].join('|'); };

  function act(what) {
    if (what === 'close') return close();
    if (what === 'replay') return play();
    if (what === 'still') { st.still = !st.still; try { localStorage.setItem(KEY, st.still ? '1' : '0'); } catch (e) { /* not kept */ } setStill(); return play(); }
  }
  function setStill() {
    el.classList.toggle('still', st.still);
    $('[data-bpath="still"]').textContent = T(st.still ? 'Animations: off' : 'Animations: on');
    if (st.still) { if (fx) { fx.stop(); fx = null; } return; }
    const make = window.__recap && window.__recap.particles;
    if (make && !fx) { fx = make($('canvas')); fx.set({ style: 'quiet', colors: ['#ffffff', '#ffd84d', '#7dffb0', '#8ea4ff'] }); } // bursts only
  }
  function keys(e) { if (!el) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } }
  const refit = () => { if (el) camera(st.done ? null : st.at); };
  function close() {
    if (!el) return;
    hush();
    if (fx) { fx.stop(); fx = null; }
    el.remove(); el = null; window.removeEventListener('keydown', keys, true); window.removeEventListener('resize', refit);
  }
  function style() { if (!document.getElementById('bpath-css')) { const s = document.createElement('style'); s.id = 'bpath-css'; s.textContent = CSS; document.head.appendChild(s); } }
  function open() {
    const p = typeof C === 'function' && C() && current(C());
    if (!p) return;
    close(); style();
    st = { p, me: C().userTeamId, still: stored(), done: false, at: null };
    el = document.createElement('div');
    el.className = 'bpath';
    el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Bracket path'));
    const b = (a, label) => '<button type="button" class="bpath-b" data-bpath="' + a + '">' + h(label) + '</button>';
    el.innerHTML = '<div class="bpath-top"><div class="bpath-head"><div class="bpath-kick">' + h(T('Bracket path')) + '</div><h2 class="bpath-title">' + h(T(p.name)) + '</h2></div>' + b('replay', T('Replay')) + b('still', '') + b('close', T('Close')) +
      '</div><div class="bpath-view"><div class="bpath-board"></div></div><div class="bpath-foot" aria-live="polite"></div><canvas aria-hidden="true"></canvas>';
    el.addEventListener('click', (e) => { e.stopPropagation(); const node = e.target.closest('[data-bpath]'); if (node) act(node.dataset.bpath); else if (!st.done) settle(); });
    document.body.appendChild(el);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('resize', refit);
    setStill();
    $('[data-bpath="close"]').focus();
    play();
  }

  window.__bpath = { current, pathOf, open, close };

  // ---------- where it shows in the game ----------
  if (typeof document === 'undefined') return;
  style();
  if (typeof nextMatchCardHtml === 'function') {
    const card = nextMatchCardHtml;
    nextMatchCardHtml = function () { // eslint-disable-line no-global-assign
      let invite = '';
      try {
        const p = current(C());
        let seen = ''; try { seen = localStorage.getItem(SEEN) || ''; } catch (e) { /* offer it */ }
        if (p && seen !== seenKey(p)) invite = '<div class="card bpath-invite"><div class="card-h">' + h(T('Your bracket path')) + '</div><div class="card-b"><div>' + h(T(p.name)) + ' · <b>' + h(T(p.verdict, p.vars)) + '</b></div><button type="button" class="btn primary" data-bpathopen="1">' + h(T('Watch')) + '</button></div></div>';
      } catch (e) { console.error(e); }
      return invite + card.apply(this, arguments);
    };
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-bpathopen]'); if (b) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
