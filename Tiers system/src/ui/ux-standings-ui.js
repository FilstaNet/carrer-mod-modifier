// Live standings: after an event (season points, engine/ux-standings.js) or a Swiss / promotion group round, a Home card offers the
// "table update": points land, then every row sweeps to its new place while the camera follows your club. The normal Standings card
// and window also slide their rows when their order changes. Particles come from the Season Recap; Animations on/off is shared with it.
(function () {
  'use strict';
  if (window.__live) return;
  const KEY = 'btier-recap-still', SEEN = 'btier-live-seen';
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const tierBUser = (c) => /_b$/.test(c.userRegion || '');

  // ---------- pure: what can be played. A show = { key, title, sub, points, frames: [{ label, rows: [{ id, n, text, tag }] }], lines } ----------
  // The game's own Standings table (its points and tie-breaks), for the points as they are or as they were
  function gameTable(c, ids, ranking, splits) {
    if (typeof standingsTableHtml !== 'function') return null;
    const keep = [c.ranking, c.splitRanking];
    c.ranking = ranking; c.splitRanking = splits;
    try {
      const rows = Array.from(standingsTableHtml(0).matchAll(/<tr[^>]*?data-team="(\d+)"[\s\S]*?<\/tr>/g), (m) => ({ id: Number(m[1]), n: Number(((m[0].match(/<td[^>]*>\s*([\d.,]+)\s*<\/td>\s*<\/tr>$/) || [])[1] || '0').replace(/\D/g, '')) })).filter((r) => ids.includes(r.id));
      return rows.length === ids.length ? rows : null;
    } catch (e) { console.error(e); return null; } finally { c.ranking = keep[0]; c.splitRanking = keep[1]; }
  }
  const byPoints = (ids, ranking) => ids.map((id) => ({ id, n: ranking[id] || 0 })).sort((a, b) => b.n - a.n || a.id - b.id);
  const moved = (a, b) => a.some((r, i) => r.id !== b[i].id || r.n !== b[i].n);
  function seasonShow(c) {
    const m = c.uxStand && c.uxStand.moment;
    if (tierBUser(c) || !m || c.uxStand.season !== c.season || c.currentDate > addDays(m.date, 3)) return null;
    const rules = window.__cabinetRules, at = rules ? rules.clubAt(c, m.date, c.season) : null;
    if (at != null && at !== c.userTeamId) return null; // it happened before you joined this club
    const ids = Object.keys(m.before.r).map(Number);
    const prior = Object.assign({}, c.ranking, m.before.r), splits = c.splitRanking || {};
    const priorSplits = Object.fromEntries(Object.keys(splits).map((k) => [k, Object.assign({}, splits[k], m.before.s[k] || Object.fromEntries(ids.map((id) => [id, 0])))]));
    let a = gameTable(c, ids, prior, priorSplits), b = gameTable(c, ids, c.ranking, splits);
    // the game's table can stand still while season points move (an event outside the split it shows): then show the season points
    if (!a || !b || !moved(a, b)) { a = byPoints(ids, prior); b = byPoints(ids, c.ranking || {}); }
    if (!moved(a, b)) return null;
    const slots = c.u64 && (c.u64.slots || {})[c.userRegion];
    const lines = c.u64 ? [slots ? { at: slots, label: 'Major places', up: 'Into the Major places', down: 'Out of the Major places' } : null, ids.length > 32 ? { at: 32, label: 'Top 32', up: 'Into the Top 32', down: 'Out of the Top 32' } : null].filter(Boolean)
      : c.tierB && ids.length >= 8 ? [{ at: ids.length - 4, label: 'Relegation zone', up: 'Out of the relegation zone', down: 'Into the relegation zone' }] : [];
    return { key: 's:' + m.key, kicker: 'Standings', title: m.name, points: true, lines, frames: [{ label: 'Before', rows: a }, { label: 'Now', rows: b }] };
  }
  function tierBShow(c) {
    const t = window.__btierTables, tb = c.tierB;
    if (!tierBUser(c) || !t || !tb) return null;
    const r = t.region(), all = (tb.history || []).filter((x) => x.region === r && x.season === tb.season).sort((a, b) => String(a.endDate).localeCompare(String(b.endDate)));
    const last = all[all.length - 1];
    if (!last || c.currentDate > addDays(last.endDate, 7)) return null; // a cup enters the history some days after its end date
    const frame = (label, history) => ({ label, rows: t.table(r, history).map((o) => ({ id: o.t.id, n: o.points })) });
    return { key: 'b:' + tb.season + ':' + r + ':' + last.endDate, kicker: 'Tier B standings', title: last.name || 'B-Tier Cup', points: true,
      lines: [{ at: 2, label: 'Promoted', up: 'Into the promotion places', down: 'Out of the promotion places' }, { at: 6, label: 'Promotion group', up: 'Into the promotion group', down: 'Out of the promotion group' }],
      frames: [frame('Before', all.slice(0, -1)), frame('Now')] };
  }
  // Swiss / Play-In: the user's own group, one frame per finished round
  function swissShow(c) {
    const me = c.userTeamId;
    const evs = ((c.uxMajors || {}).events || []).filter((e) => e.swiss && e.season === c.season && e.region === c.userRegion && (e.stage === 'running' || (e.stage === 'done' && c.currentDate <= addDays(e.endDate, 1))))
      .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
    for (const e of evs) {
      const g = (e.sw || []).find((x) => x.sw.seeds.includes(me));
      if (!g || !g.sw.log || !g.sw.round || g.sw.log.length !== g.sw.played.length) continue; // a Swiss already under way in an older save has no full log
      const need = g.sw.pi ? 2 : 3, seeds = g.sw.seeds;
      const frame = (k) => {
        const rec = {}; for (const id of seeds) rec[id] = { w: 0, l: 0 };
        for (const [round, w, l] of g.sw.log) if (round < k) { rec[w].w++; rec[l].l++; }
        return { label: k ? 'Round ' + k : 'Seeding', rows: seeds.slice().sort((a, b) => rec[b].w - rec[a].w || rec[a].l - rec[b].l || seeds.indexOf(a) - seeds.indexOf(b))
          .map((id) => ({ id, n: rec[id].w, text: rec[id].w + '-' + rec[id].l, tag: rec[id].w >= need ? 'in' : rec[id].l >= need ? 'out' : '' })) };
      };
      const through = g.sw.pi ? 32 : 8;
      return { key: 'w:' + e.id + ':' + g.sw.round, kicker: g.sw.pi ? 'Play-In' : 'Swiss stage', title: e.name, lines: seeds.length > through ? [{ at: through, label: 'Qualification line' }] : [],
        frames: Array.from({ length: g.sw.round + 1 }, (_, k) => frame(k)) };
    }
    return null;
  }
  function promoShow(c) {
    const t = window.__btierTables, p = tierBUser(c) && t ? t.promo() : null;
    if (!p || p.format !== 'rr' || !p.slots || (p.stage === 'done' && c.currentDate > addDays(p.endDate, 1))) return null;
    const played = (s) => (c.fixtures || []).some((f) => f.id === s.fixtureId && f.played);
    let n = 0;
    while (n < 3 && p.slots.some((s) => s.round === n) && p.slots.filter((s) => s.round === n).every(played)) n++;
    if (!n) return null;
    return { key: 'p:' + c.season + ':' + n, kicker: 'Promotion group', title: 'Promotion group', lines: [{ at: 2, label: 'Promoted' }],
      frames: Array.from({ length: n + 1 }, (_, k) => ({ label: k ? 'Matchday ' + k : 'Seeding', rows: t.promoTable(Object.assign({}, p, { slots: p.slots.filter((s) => s.round < k) })).map((r) => ({ id: r.teamId, n: r.w, text: r.w + '-' + r.l })) })) };
  }
  const current = (c) => swissShow(c) || promoShow(c) || tierBShow(c) || seasonShow(c);
  // what changed between two frames, for every club and for yours
  function changes(show, i, me) {
    const a = show.frames[i - 1].rows, b = show.frames[i].rows, was = new Map(a.map((r, k) => [r.id, { r, k }]));
    const rows = b.map((r, k) => { const o = was.get(r.id) || { r, k }; return { id: r.id, from: o.k, to: k, old: o.r, now: r }; });
    const mine = rows.find((r) => r.id === me) || null;
    const climber = rows.filter((r) => r.from > r.to).sort((x, y) => (y.from - y.to) - (x.from - x.to) || x.to - y.to)[0] || null;
    const crossed = [];
    if (mine) for (const l of show.lines) {
      if (l.up && mine.from >= l.at && mine.to < l.at) crossed.push({ text: l.up, good: true });
      if (l.down && mine.from < l.at && mine.to >= l.at) crossed.push({ text: l.down, good: false });
    }
    if (mine && mine.now.tag && mine.now.tag !== mine.old.tag) crossed.push(mine.now.tag === 'in' ? { text: 'You are through!', good: true } : { text: 'You are out', good: false });
    return { rows, mine, climber, crossed };
  }

  const CSS = `
  .lv{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;outline:0;color:#eef8ff;font-family:inherit;font-size:clamp(13px,min(1.3vw,2.2vh),48px);background:radial-gradient(90% 90% at 70% 10%,#123a63,#081a33 55%,#030a17);animation:lvFade .35s both}
  .lv>canvas,.lv-bg{position:absolute;inset:0;pointer-events:none}.lv>canvas{z-index:5;width:100%;height:100%}.lv-bg{z-index:-1;overflow:hidden}
  .lv-bg i{position:absolute;inset:-50%;background:repeating-linear-gradient(115deg,transparent 0 5em,rgba(80,200,255,.05) 5em 7em);animation:lvDrift 7s linear infinite;will-change:transform}
  .lv-bg u{position:absolute;top:-20%;bottom:-20%;width:22vw;background:linear-gradient(90deg,transparent,rgba(110,230,255,.12),transparent);transform:rotate(18deg);animation:lvBeam 5.5s ease-in-out infinite alternate}
  .lv-top{display:flex;align-items:center;gap:1em;padding:1.2em 3vw .6em}.lv-head{flex:1;min-width:0}.lv-kick{font-size:.85em;font-weight:900;letter-spacing:.38em;text-transform:uppercase;color:#5fe3ff;animation:lvRise .5s both}
  .lv-title{margin:0;font-size:2.5em;line-height:1.05;font-weight:900;text-transform:uppercase;animation:lvRise .6s .06s both}
  .lv button{font:inherit;cursor:pointer;color:inherit}.lv .lv-b{font-size:max(12px,.74em);font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(4,14,30,.8);border:1px solid rgba(190,230,255,.35);border-radius:999px;padding:.6em 1.2em;transition:transform .15s,border-color .15s}.lv .lv-b:hover,.lv .lv-b:focus-visible{border-color:#5fe3ff;transform:translateY(-2px)}.lv .lv-b.on{background:#5fe3ff;color:#042033;border-color:#5fe3ff}
  .lv-main{flex:1;min-height:0;display:flex;gap:2.5vw;padding:.4em 3vw 1em}
  .lv-me{width:27%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.7em;text-align:center;animation:lvLeft .6s .15s both}
  .lv-me .crest,.lv-me img{width:6em!important;height:6em!important;font-size:1em}.lv-me .crest img{width:100%!important;height:100%!important}.lv-me h3{margin:0;font-size:1.5em;font-weight:900;text-transform:uppercase;line-height:1.1}
  .lv-rank{font-size:7.5em;font-weight:900;line-height:1;font-variant-numeric:tabular-nums;text-shadow:0 .04em .3em rgba(0,0,0,.6)}.lv-rank small{font-size:.4em;opacity:.6;margin-right:.08em}.lv-rank.pop{animation:lvSlam .55s cubic-bezier(.2,1.7,.4,1) both}.lv-rank.good{color:#7dffb0}.lv-rank.bad{color:#ff8f8f}
  .lv-says{min-height:9.5em;display:flex;flex-direction:column;align-items:center;gap:.55em}.lv-move{font-size:1.7em;font-weight:900;text-transform:uppercase;animation:lvRise .45s both}.lv-move.good{color:#7dffb0}.lv-move.bad{color:#ff8f8f}
  .lv-val{font-size:1.15em;font-weight:800;animation:lvRise .45s .1s both}.lv-cross{font-size:1.05em;font-weight:900;letter-spacing:.1em;text-transform:uppercase;padding:.35em 1.4em;clip-path:polygon(.8em 0,100% 0,calc(100% - .8em) 100%,0 100%);background:linear-gradient(90deg,#7dffb0,#d6ffe6);color:#03251a;animation:lvSlam .55s .25s cubic-bezier(.2,1.6,.4,1) both}.lv-cross.bad{background:linear-gradient(90deg,#ff7a7a,#ffc1c1);color:#2b0505}
  .lv-climb{font-size:.9em;font-weight:700;opacity:.85;animation:lvRise .45s .4s both}.lv-climb b{color:#7dffb0}
  .lv-view{flex:1;min-width:0;position:relative;overflow:hidden;-webkit-mask:linear-gradient(transparent,#000 7%,#000 93%,transparent)}
  .lv-track{position:absolute;left:0;right:0;top:0;--h:3em;transition:transform 1.35s cubic-bezier(.6,0,.2,1)}
  .lv-slot,.lv-row{position:absolute;top:0;height:calc(var(--h) - .35em);transform:translateY(calc(var(--i) * var(--h)))}
  .lv-slot{left:0;width:3.2em;display:flex;align-items:center;justify-content:flex-end;font-weight:900;font-size:1em;opacity:.55;font-variant-numeric:tabular-nums}
  .lv-row{left:4em;right:.6em;transition:transform 1.25s cubic-bezier(.6,0,.2,1)}.lv-row.up{z-index:2}.lv-row.mine{z-index:3}
  .lv-card{height:100%;display:flex;align-items:center;gap:.8em;padding:0 1em;border-radius:.45em;background:linear-gradient(90deg,rgba(22,52,90,.95),rgba(12,30,58,.88));border-left:.35em solid transparent;transition:transform .35s cubic-bezier(.2,1.4,.4,1),background .35s,border-color .35s,box-shadow .35s;animation:lvIn .5s cubic-bezier(.2,1,.3,1) both;animation-delay:calc(var(--d) * 35ms + .15s)}
  .lv-card .crest,.lv-card img{width:1.8em!important;height:1.8em!important;flex:none}.lv-card .crest img{width:100%!important;height:100%!important}
  .lv-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800;text-transform:uppercase}
  .lv-gain,.lv-arrow,.lv-tag{font-style:normal;font-weight:900;font-size:.82em;border-radius:999px;padding:.15em .7em;animation:lvPop .45s cubic-bezier(.2,1.8,.4,1) both}
  .lv-gain{background:#ffd84d;color:#2c2000}.lv-arrow.good{color:#7dffb0}.lv-arrow.bad{color:#ff8f8f}.lv-tag.in{background:#7dffb0;color:#03251a}.lv-tag.out{background:#ff7a7a;color:#2b0505}
  .lv-num{min-width:3.2em;text-align:right;font-weight:900;font-size:1.25em;font-variant-numeric:tabular-nums}.lv-num.flip{animation:lvFlip .5s both}
  .lv-row.lit .lv-card{background:linear-gradient(90deg,rgba(40,78,108,.96),rgba(16,40,74,.9))}
  .lv-row.up .lv-card{border-left-color:#7dffb0;box-shadow:0 0 1.1em -.45em #7dffb0;transform:scale(1.008,1.06)}.lv-row.down .lv-card{border-left-color:#ff7a7a;transform:scale(.985,.96)}
  .lv-row.mine .lv-card{background:linear-gradient(90deg,#ffd84d,#ffb02e);color:#241800;border-left-color:#fff;box-shadow:0 0 2em -.3em #ffc93d}.lv-row.mine.moving .lv-card{transform:scale(1.012,1.14)}.lv-row.mine .lv-gain{background:#241800;color:#ffd84d}.lv-row.mine .lv-arrow{background:#241800}.lv-row.out:not(.mine) .lv-card{opacity:.55}
  .lv-line{position:absolute;left:1em;right:0;height:0;top:calc(var(--at) * var(--h) - .18em);border-top:.14em dashed #5fe3ff;z-index:4;pointer-events:none}.lv-line span{position:absolute;right:7em;top:-.75em;font-size:.68em;font-weight:900;letter-spacing:.2em;text-transform:uppercase;background:#5fe3ff;color:#042033;padding:.12em .8em;border-radius:999px}.lv-line.hit{animation:lvHit .6s 3 both}
  .lv-chips{display:flex;justify-content:center;gap:.5em;padding:0 1em 1em;flex-wrap:wrap}
  @keyframes lvFade{from{opacity:0}}@keyframes lvDrift{to{transform:translateX(13.2em)}}@keyframes lvBeam{from{left:-10%}to{left:90%}}
  @keyframes lvRise{from{opacity:0;transform:translateY(1.2em)}}@keyframes lvLeft{from{opacity:0;transform:translateX(-3em)}}@keyframes lvIn{from{opacity:0;transform:translateX(5em)}}
  @keyframes lvPop{from{opacity:0;transform:scale(0)}}@keyframes lvSlam{from{opacity:0;transform:scale(2.2)}}@keyframes lvFlip{from{transform:rotateX(90deg)}}@keyframes lvHit{50%{border-top-color:#fff;filter:drop-shadow(0 0 .6em #5fe3ff)}}
  .lv.still,.lv.still *{animation:none!important;transition:none!important}.lv.jump .lv-row,.lv.jump .lv-track{transition:none!important}
  .lv-invite .card-b{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.lv-invite b.good{color:#1fa05a}.lv-invite b.bad{color:#d6293f}`;

  // ---------- the update on screen ----------
  let el = null, st = null, fx = null, cues = [];
  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const later = (ms, fn) => cues.push(setTimeout(() => { if (el) fn(); }, ms));
  const hush = () => { cues.forEach(clearTimeout); cues = []; };
  const $ = (s) => el.querySelector(s);
  const club = (id) => (typeof teamById === 'function' && teamById(id)) || { name: '?' };
  const badge = (id, size) => (typeof crest === 'function' && typeof teamById === 'function' && teamById(id) ? crest(teamById(id), size) : '');
  const burst = (node, n, power) => { if (!fx || !node || !node.isConnected) return; const b = node.getBoundingClientRect(); fx.burst(b.left + b.width / 2, b.top + b.height / 2, n, power); };
  const places = (n) => T(n === 1 ? '1 place' : '{n} places', { n });
  // the camera keeps the given place in the middle, without running past either end of the table
  function camera(index) {
    const view = $('.lv-view').clientHeight, slot = $('.lv-slot'), row = slot ? slot.offsetHeight + parseFloat(getComputedStyle(slot).fontSize) * 0.35 : 0, all = row * st.d.rows.length;
    const y = all <= view ? (all - view) / 2 : Math.max(-view * 0.08, Math.min(all - view * 0.92, index * row - view / 2 + row / 2));
    $('.lv-track').style.transform = 'translateY(' + -y + 'px)';
  }
  const mark = (sel, html, where) => { const node = $(sel); if (node) node.insertAdjacentHTML(where || 'beforebegin', html); };
  const rowOf = (id) => el.querySelector('.lv-row[data-id="' + id + '"]');

  function count(node, from, to, ms) {
    const t0 = Date.now(), tick = () => { const k = Math.min(1, (Date.now() - t0) / ms); node.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) later(33, tick); };
    tick();
  }
  // step 1: the old table. step 2: points and results land. step 3: the sweep. step 4: the verdict.
  function play(i) {
    hush();
    st.i = i; st.done = false;
    const d = (st.d = changes(st.show, i, st.me)), start = d.mine || d.rows[0];
    el.classList.add('jump');
    $('.lv-track').style.height = 'calc(var(--h) * ' + d.rows.length + ')';
    $('.lv-track').innerHTML = d.rows.map((r, k) => '<div class="lv-slot" style="--i:' + k + '">' + (k + 1) + '</div>').join('') +
      d.rows.map((r) => '<div class="lv-row' + (r.id === st.me ? ' mine' : '') + (r.old.tag === 'out' ? ' out' : '') + '" data-id="' + r.id + '" style="--i:' + r.from + ';--d:' + Math.max(0, Math.min(12, r.from - start.from + 6)) + '"><div class="lv-card">' + badge(r.id, 'small') +
        '<span class="lv-name">' + h(club(r.id).name) + '</span>' + (r.old.tag ? '<em class="lv-tag ' + r.old.tag + '">' + h(T(r.old.tag === 'in' ? 'Through' : 'Out')) + '</em>' : '') + '<span class="lv-num">' + h(st.show.points ? r.old.n : r.old.text) + '</span></div></div>').join('') +
      st.show.lines.map((l) => '<div class="lv-line" style="--at:' + l.at + '"><span>' + h(T(l.label)) + '</span></div>').join('');
    $('.lv-rank').className = 'lv-rank'; $('.lv-rank').innerHTML = d.mine ? '<small>#</small><span>' + (d.mine.from + 1) + '</span>' : '';
    $('.lv-says').innerHTML = '';
    el.querySelectorAll('[data-lv="round"]').forEach((b) => { const on = Number(b.dataset.i) === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    camera(start.from);
    void el.offsetHeight; // the old table is on screen before anything is allowed to move
    el.classList.remove('jump');
    if (st.still) return settle();
    later(1000, score);
    later(2300, sweep);
    later(3750, verdict);
  }
  function score() {
    for (const r of st.d.rows) {
      const row = rowOf(r.id), num = row.querySelector('.lv-num');
      if (st.show.points) {
        if (r.now.n === r.old.n) continue;
        row.classList.add('lit'); num.insertAdjacentHTML('beforebegin', '<em class="lv-gain">' + (r.now.n > r.old.n ? '+' : '') + (r.now.n - r.old.n) + '</em>'); count(num, r.old.n, r.now.n, 1000);
      } else if (r.now.text !== r.old.text) {
        if (r.now.n > r.old.n) row.classList.add('lit');
        num.textContent = r.now.text; num.classList.add('flip');
      }
    }
  }
  function place(r) {
    const row = rowOf(r.id);
    row.style.setProperty('--i', r.to);
    row.classList.toggle('up', r.to < r.from); row.classList.toggle('down', r.to > r.from);
  }
  function sweep() {
    const d = st.d;
    d.rows.forEach(place);
    if (!d.mine) return camera(0);
    if (d.mine.to !== d.mine.from) rowOf(d.mine.id).classList.add('moving');
    camera(d.mine.to);
    count($('.lv-rank span'), d.mine.from + 1, d.mine.to + 1, 1300);
  }
  function verdict() {
    const d = st.d, m = d.mine;
    st.done = true;
    for (const r of d.rows) {
      const row = rowOf(r.id), card = row.querySelector('.lv-card'), by = r.from - r.to;
      row.classList.remove('moving', 'lit');
      if (r.now.tag && r.now.tag !== r.old.tag) { row.classList.toggle('out', r.now.tag === 'out'); card.querySelectorAll('.lv-tag').forEach((n) => n.remove()); card.querySelector('.lv-num').insertAdjacentHTML('beforebegin', '<em class="lv-tag ' + r.now.tag + '">' + h(T(r.now.tag === 'in' ? 'Through' : 'Out')) + '</em>'); }
      if (by) card.querySelector('.lv-num').insertAdjacentHTML('beforebegin', '<em class="lv-arrow ' + (by > 0 ? 'good' : 'bad') + '">' + (by > 0 ? '&#9650;' : '&#9660;') + Math.abs(by) + '</em>');
    }
    if (m) {
      const by = m.from - m.to, tone = by > 0 ? 'good' : by < 0 ? 'bad' : '', gained = m.now.n - m.old.n;
      $('.lv-rank').className = 'lv-rank pop ' + tone;
      $('.lv-says').innerHTML = '<div class="lv-move ' + tone + '">' + h(by > 0 ? T('Up {p}', { p: places(by) }) : by < 0 ? T('Down {p}', { p: places(-by) }) : T('Holding your place')) + '</div>' +
        '<div class="lv-val">' + h(st.show.points ? (gained ? T('{n} points this event', { n: (gained > 0 ? '+' : '') + gained }) : T('No points this time')) : T('Record {r}', { r: m.now.text })) + '</div>' +
        d.crossed.map((x) => '<div class="lv-cross' + (x.good ? '' : ' bad') + '">' + h(T(x.text)) + '</div>').join('') +
        (d.climber && d.climber.id !== m.id ? '<div class="lv-climb">' + h(T('Biggest climber')) + ': ' + h(club(d.climber.id).name) + ' <b>&#9650;' + (d.climber.from - d.climber.to) + '</b></div>' : '');
      for (const [k, l] of st.show.lines.entries()) if ((m.from < l.at) !== (m.to < l.at)) el.querySelectorAll('.lv-line')[k].classList.add('hit');
      if (by > 0 || d.crossed.some((x) => x.good)) { burst(rowOf(m.id), 70, 520); burst($('.lv-rank'), 40, 380); }
    }
    if (st.i === st.show.frames.length - 1) { try { localStorage.setItem(SEEN, seenKey(st.show)); } catch (e) { /* the card stays */ } if (typeof render === 'function') render(); }
  }
  // straight to the result: animations off, or a click while it plays
  function settle() {
    hush();
    el.classList.add('jump');
    el.querySelectorAll('.lv-gain,.lv-arrow').forEach((n) => n.remove());
    for (const r of st.d.rows) { place(r); rowOf(r.id).querySelector('.lv-num').textContent = st.show.points ? r.now.n : r.now.text; }
    if (st.d.mine) $('.lv-rank span').textContent = st.d.mine.to + 1;
    camera(st.d.mine ? st.d.mine.to : 0);
    verdict();
    void el.offsetHeight;
    el.classList.remove('jump');
  }
  const seenKey = (show) => { const c = C(); return [c.userTeamId, c.userRegion, c.currentDate.slice(0, 4), show.key].join('|'); };

  function act(what, node) {
    if (what === 'close') return close();
    if (what === 'replay') return play(st.i);
    if (what === 'round') return play(Number(node.dataset.i));
    if (what === 'still') { st.still = !st.still; try { localStorage.setItem(KEY, st.still ? '1' : '0'); } catch (e) { /* not kept */ } setStill(); return play(st.i); }
  }
  function setStill() {
    el.classList.toggle('still', st.still);
    $('[data-lv="still"]').textContent = T(st.still ? 'Animations: off' : 'Animations: on');
    if (st.still) { if (fx) { fx.stop(); fx = null; } return; }
    const make = window.__recap && window.__recap.particles;
    if (make && !fx) { fx = make($('canvas')); fx.set({ style: 'quiet', colors: ['#ffffff', '#5fe3ff', '#7dffb0', '#ffd84d'] }); } // bursts only, no falling confetti
  }
  function keys(e) {
    if (!el) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    const to = e.key === 'ArrowRight' ? st.i + 1 : e.key === 'ArrowLeft' ? st.i - 1 : 0;
    if (to >= 1 && to < st.show.frames.length) { e.preventDefault(); play(to); }
  }
  const refit = () => { if (el && st.d) { const m = st.d.mine; camera(m ? (st.done ? m.to : m.from) : 0); } };
  function close() {
    if (!el) return;
    hush();
    if (fx) { fx.stop(); fx = null; }
    el.remove(); el = null; window.removeEventListener('keydown', keys, true); window.removeEventListener('resize', refit);
  }
  function style() { if (!document.getElementById('lv-css')) { const s = document.createElement('style'); s.id = 'lv-css'; s.textContent = CSS; document.head.appendChild(s); } }
  function open() {
    const show = typeof C === 'function' && C() && current(C());
    if (!show) return;
    close(); style();
    st = { show, me: C().userTeamId, still: stored(), i: 1, d: null, done: false };
    el = document.createElement('div');
    el.className = 'lv';
    el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Live standings'));
    const b = (a, label, extra) => '<button type="button" class="lv-b" data-lv="' + a + '"' + (extra || '') + '>' + h(label) + '</button>';
    el.innerHTML = '<div class="lv-bg" aria-hidden="true"><i></i><u></u></div><div class="lv-top"><div class="lv-head"><div class="lv-kick">' + h(T(show.kicker)) + '</div><h2 class="lv-title">' + h(T(show.title)) + '</h2></div>' +
      b('replay', T('Replay')) + b('still', '') + b('close', T('Close')) + '</div><div class="lv-main"><div class="lv-me" aria-live="polite">' + badge(st.me, 'big') + '<h3>' + h(club(st.me).name) + '</h3><div class="lv-rank"></div><div class="lv-says"></div></div><div class="lv-view"><div class="lv-track"></div></div></div>' +
      (show.frames.length > 2 ? '<div class="lv-chips">' + show.frames.slice(1).map((f, k) => b('round', T(f.label), ' data-i="' + (k + 1) + '"')).join('') + '</div>' : '') + '<canvas aria-hidden="true"></canvas>';
    el.addEventListener('click', (e) => { e.stopPropagation(); const node = e.target.closest('[data-lv]'); if (node) act(node.dataset.lv, node); else if (!st.done) settle(); });
    document.body.appendChild(el);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('resize', refit);
    setStill();
    $('[data-lv="close"]').focus();
    play(show.frames.length - 1);
  }

  window.__live = { current, changes, open, close };

  // ---------- where it shows in the game ----------
  if (typeof document === 'undefined') return;
  style();
  if (typeof nextMatchCardHtml === 'function') {
    const card = nextMatchCardHtml;
    nextMatchCardHtml = function () { // eslint-disable-line no-global-assign
      let invite = '';
      try {
        const c = C(), show = current(c);
        let seen = ''; try { seen = localStorage.getItem(SEEN) || ''; } catch (e) { /* offer it */ }
        if (show && seen !== seenKey(show)) {
          const m = changes(show, show.frames.length - 1, c.userTeamId).mine;
          const move = m ? '<b class="' + (m.to < m.from ? 'good' : m.to > m.from ? 'bad' : '') + '">#' + (m.from + 1) + ' &rarr; #' + (m.to + 1) + '</b>' : '';
          invite = '<div class="card lv-invite"><div class="card-h">' + h(T('The table moved')) + '</div><div class="card-b"><div>' + h(T(show.title)) + (show.frames.length > 2 ? ' · ' + h(T(show.frames[show.frames.length - 1].label)) : '') + ' ' + move + '</div><button type="button" class="btn primary" data-live="open">' + h(T('Watch')) + '</button></div></div>';
        }
      } catch (e) { console.error(e); }
      return invite + card.apply(this, arguments);
    };
  }
  // The normal Standings card and window move too: a view you switch to comes in piece by piece, and when its data has changed since
  // you last saw it, rows slide to their new places, records and scores pop and the clubs that went through slide into their next box.
  const seen = new Map(), shown = {}, running = {}, handled = new WeakSet();
  const text = (n) => (n ? n.textContent.trim() : '');
  const all = (n, s) => Array.from(n.querySelectorAll(s));
  // every moving piece of a view: { key, el, at (place in its list), val (what it says), sides (bracket match) }
  function pieces(box) {
    const out = [];
    all(box, '.gfx-group').forEach((g, gi) => all(g, '.gfx-row').forEach((el, i) => out.push({ key: 'r|' + text(el.querySelector('.gfx-name')), el, at: i, group: gi, val: text(el.querySelector('.gfx-rec')) + '|' + text(el.querySelector('.gfx-diff')), parts: [el.querySelector('.gfx-rec'), el.querySelector('.gfx-diff')] })));
    all(box, 'tbody tr').filter((el) => el.querySelector('.tname')).forEach((el, i) => out.push({ key: 'r|' + text(el.querySelector('.tname')), el, at: i, group: 0, val: text(el.lastElementChild), parts: [el.lastElementChild] }));
    const match = (el, key, side, name, score) => out.push({ key, el, sides: all(el, side).map((x) => ({ el: x, name: text(x.querySelector(name)), score: text(x.querySelector(score)), won: /(^| )(won|win)( |$)/.test(x.className) })) });
    all(box, '.brk-match').forEach((el, i) => match(el, 'b|' + (el.getAttribute('data-slot') || i), '.brk-side', '.brk-name', '.brk-score'));
    all(box, '.dg-match').forEach((el, i) => match(el, 'd|' + i, '.dg-team', '.dg-n', 'b'));
    for (const x of out) if (x.sides) x.val = x.sides.map((s) => s.name + ':' + s.score + ':' + s.won).join('|');
    return out;
  }
  function animate(list, job, elapsed) {
    const go = (el, frames, ms, delay) => { if (!el || !el.animate) return; const a = el.animate(frames, { duration: ms, delay: delay || 0, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' }); if (elapsed) a.currentTime = elapsed; };
    const pop = (el, delay) => go(el, [{ transform: 'scale(2.1)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 500, delay);
    if (!job.prev) { // coming in: rows cascade down, brackets build from left to right
      const lefts = [...new Set(list.filter((x) => x.sides).map((x) => Math.round(x.el.getBoundingClientRect().left / 40)))].sort((a, b) => a - b);
      for (const x of list) {
        if (x.sides) go(x.el, [{ opacity: 0, transform: 'translateX(-28px)' }, { opacity: 1, transform: 'none' }], 450, lefts.indexOf(Math.round(x.el.getBoundingClientRect().left / 40)) * 170);
        else go(x.el, [{ opacity: 0, transform: 'translateX(-36px)' }, { opacity: 1, transform: 'translateX(0)' }], 420, Math.min(x.at, 24) * 32);
      }
      return;
    }
    for (const x of list) {
      const was = job.prev.get(x.key);
      if (x.sides) {
        x.sides.forEach((s, i) => {
          const old = was && was.sides[i];
          if (!old || old.name !== s.name) go(s.el, [{ opacity: 0, transform: 'translateX(-60px)', filter: 'brightness(2)' }, { opacity: 1, transform: 'none', filter: 'brightness(1)' }], 800, 700);
          else {
            if (old.score !== s.score) pop(s.el.querySelector('.brk-score, b'), 150);
            if (s.won && !old.won) go(s.el, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.09)', filter: 'brightness(1.8)', offset: 0.4 }, { transform: 'scale(1)', filter: 'brightness(1)' }], 900, 450);
          }
        });
        continue;
      }
      const moved = !was || was.group !== x.group ? null : was.at - x.at; // null: new in this list
      if (moved !== 0) {
        // only the climbers are tinted and ride on top, so one club moving up does not paint the whole view
        const up = moved == null || moved > 0, dy = (moved == null ? 6 : moved) * x.el.offsetHeight, tint = up ? 'rgba(46,220,130,.35)' : 'transparent', base = { position: 'relative', zIndex: up ? 2 : 0 };
        go(x.el, [Object.assign({ transform: 'translateY(' + dy + 'px)', backgroundColor: tint, opacity: moved == null ? 0 : 1 }, base), Object.assign({ transform: 'translateY(0)', backgroundColor: tint, opacity: 1, offset: 0.7 }, base), Object.assign({ transform: 'translateY(0)', backgroundColor: 'transparent' }, base)], 1400, 200);
      }
      if (was && was.val !== x.val) for (const part of x.parts) pop(part, 1100);
    }
  }
  function watch() {
    const c = typeof C === 'function' && C();
    if (!c) return;
    for (const [name, sel] of [['card', '.stand-card'], ['window', '.ow-standings']]) {
      const box = document.querySelector(sel);
      if (!box) { delete shown[name]; continue; }
      const marker = box.querySelector('.gfx-row, .brk-match, .dg-match, tbody .tname');
      if (!marker || handled.has(marker)) continue;
      handled.add(marker);
      const list = pieces(box);
      const view = [name, c.userTeamId, c.season, all(box, '.ptab.active, .tb-item.on, .gfx-title, .gfx-event, .tbl-band, thead th').map(text).join('/')].join('|');
      const prev = seen.get(view), changed = !!prev && list.some((x) => !prev.has(x.key) || prev.get(x.key).val !== x.val || prev.get(x.key).at !== x.at);
      const switched = shown[name] !== view;
      shown[name] = view;
      seen.set(view, new Map(list.map((x) => [x.key, { at: x.at, group: x.group, val: x.val, sides: x.sides && x.sides.map((s) => ({ name: s.name, score: s.score, won: s.won })) }])));
      if (stored()) continue;
      if (changed || switched) running[name] = { view, prev: changed ? prev : null, start: Date.now() };
      const job = running[name];
      // the page redraws while it moves: the new elements carry on from where the old ones were
      if (job && job.view === view && Date.now() - job.start < 2400) animate(list, job, changed || switched ? 0 : Date.now() - job.start);
    }
  }
  if (typeof MutationObserver !== 'undefined' && document.body) new MutationObserver(() => { try { watch(); } catch (e) { console.error(e); } }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-live]'); if (b) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
