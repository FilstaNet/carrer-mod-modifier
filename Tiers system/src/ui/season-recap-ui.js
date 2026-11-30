// Season Recap: story-style slides about one season, opened from the "Season N complete" card and from Season history. Read only:
// it draws from the game's season record (window.hub.getSeasonHistory) and the mod's own events in the career; nothing is saved
// but the Animations choice (localStorage). Three looks (STYLES); title seasons get their own.
// Layers, back to front: moving backdrop, particle canvas, the slide, flash, wipe between slides. All sizes are in em of one
// screen-sized root font, so a slide fills a small window and a large screen alike.
(function () {
  'use strict';
  if (window.__recap) return;
  const SECONDS = 8; // each slide, while playing
  // Every season draws its look at random (lookFor): no look comes back before all of them have been shown.
  const STYLES = [['neon', 'Neon'], ['broadcast', 'Broadcast'], ['arena', 'Arena'], ['aurora', 'Aurora'], ['inferno', 'Inferno'], ['blueprint', 'Blueprint'], ['arcade', 'Arcade'], ['gilded', 'Black & Gold'], ['ocean', 'Deep Sea'], ['comic', 'Comic'], ['galaxy', 'Galaxy'], ['champion', 'Champions']];
  // each look's particles: its colours and what drifts by every tick (add = new particle, r = random between, u = screen scale)
  const MOTION = {
    champion: { colors: ['#ffd25a', '#ffffff', '#ff7a2f'] }, broadcast: { colors: ['#ffffff', '#2ee6ff', '#ff8a1f'] }, neon: { colors: ['#35ffd0', '#ff3fc4', '#8f6bff'] },
    arena: { colors: ['#ffffff', '#bfe3ff', '#ffe27a'], tick(add, r, w, h, u) { add({ kind: 'twinkle', x: r(0, w), y: r(h * 0.55, h), size: r(8, 26) * u, life: r(0.25, 0.6) }); add({ kind: 'glow', x: r(0, w), y: r(0, h * 0.2), vy: r(20, 60) * u, size: r(3, 9) * u, life: r(2, 4) }); } },
    aurora: { colors: ['#ffffff', '#6dffc0', '#9ad8ff'], tick(add, r, w, h, u) { for (let i = 0; i < 2; i++) add({ kind: 'glow', x: r(0, w), y: -20, vx: r(-25, 25) * u, vy: r(35, 90) * u, size: r(3, 9) * u, life: 11 }); if (Math.random() < 0.4) add({ kind: 'twinkle', x: r(0, w), y: r(0, h * 0.6), size: r(5, 14) * u, life: r(0.8, 1.8) }); } },
    inferno: { colors: ['#ffd23f', '#ff6b1a', '#ff2a00'], tick(add, r, w, h, u) { for (let i = 0; i < 4; i++) add({ kind: 'glow', x: r(0, w), y: h + 10, vx: r(-60, 60) * u, vy: r(-330, -110) * u, size: r(3, 13) * u, life: r(1.2, 3.2) }); } },
    blueprint: { colors: ['#ffffff', '#7fd4ff', '#39ffb0'], tick(add, r, w, h, u) { add({ kind: 'cross', x: r(0, w), y: r(0, h), size: r(5, 13) * u, life: r(0.9, 2) }); if (Math.random() < 0.25) add({ kind: 'streak', x: -300, y: Math.round(r(0, h) / 60) * 60, vx: r(500, 900) * u, size: r(80, 200) * u, life: 3 }); } },
    arcade: { colors: ['#ff4d6d', '#ffe14d', '#4dffb8', '#4db8ff'], tick(add, r, w, h, u) { for (let i = 0; i < 2; i++) add({ kind: 'square', x: Math.round(r(0, w) / 24) * 24, y: -24, vy: r(120, 300) * u, size: r(8, 20) * u, life: 8 }); } },
    gilded: { colors: ['#ffe9a8', '#d9a42b', '#fff7dc'], tick(add, r, w, h, u) { for (let i = 0; i < 2; i++) add({ kind: 'twinkle', x: r(0, w), y: r(0, h), vy: r(8, 30) * u, size: r(3, 11) * u, life: r(0.7, 2.2) }); add({ kind: 'glow', x: r(0, w), y: -10, vy: r(30, 70) * u, size: r(2, 6) * u, life: 9 }); } },
    ocean: { colors: ['#bff6ff', '#4fe0e8', '#7fa8ff'], tick(add, r, w, h, u) { for (let i = 0; i < 2; i++) add({ kind: 'bubble', x: r(0, w), y: h + 20, vx: r(-15, 15) * u, vy: r(-160, -50) * u, size: r(4, 20) * u, life: r(4, 9) }); } },
    comic: { colors: ['#ffe600', '#ffffff', '#ff3b6b', '#29d3ff'], tick(add, r, w, h, u) { if (Math.random() < 0.7) add({ kind: 'star', x: r(0, w), y: r(0, h), va: r(-4, 4), size: r(8, 24) * u, life: r(0.7, 1.4) }); add({ kind: 'paper', x: r(0, w), y: -20, vy: r(150, 280) * u, va: r(-7, 7), size: r(6, 12) * u, life: 7 }); } },
    galaxy: { colors: ['#ffffff', '#b79cff', '#7fd0ff'], tick(add, r, w, h, u) { for (let i = 0; i < 2; i++) add({ kind: 'twinkle', x: r(0, w), y: r(0, h), size: r(3, 10) * u, life: r(0.8, 2.4) }); if (Math.random() < 0.12) add({ kind: 'warp', x: r(0, w * 0.7), y: r(0, h * 0.4), vx: r(600, 900) * u, vy: r(220, 380) * u, size: r(2, 4) * u, life: 1.6 }); } }
  };
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);

  // ---------- what happened (pure: season record + career) ----------
  function build(rec, career) {
    const c = career || {}, uid = rec.userTeamId;
    const teams = new Map((rec.teams || []).map((t) => [t.id, t]));
    const team = teams.get(uid) || { id: uid, name: '?' };
    const own = (c.uxMajors && c.uxMajors.events || []).filter((e) => e.season === rec.season && !e.swiss); // Swiss exits are rows of their Open
    const cups = (c.tierB && c.tierB.history || []).filter((e) => e.season === rec.season);
    const events = (rec.events || []).concat(own, cups).filter((e) => e && (e.standings || []).length).sort((a, b) => String(a.endDate).localeCompare(String(b.endDate)));
    const names = new Map();
    for (const e of (rec.events || []).concat((c.uxMajors && c.uxMajors.events) || [], (c.customTournaments && c.customTournaments.events) || [])) names.set(e.id, e.name);
    for (const e of cups) names.set(e.cupId, e.name);

    // a move during the season: the recap is about this club from the day you arrived
    const move = (((c.uxCabinet || {}).clubs) || []).filter((x) => x.teamId === uid && x.season === rec.season && x.since).pop(), since = move ? move.since : null;
    const there = (date) => !since || String(date) > since;
    const matches = (rec.fixtures || []).filter((f) => f.played && f.scrimId == null && f.showId == null && (f.homeId === uid || f.awayId === uid) && there(f.date)).map((f) => {
      const home = f.homeId === uid, w = home ? f.homeWins : f.awayWins, l = home ? f.awayWins : f.homeWins;
      return { opp: home ? f.awayId : f.homeId, w: w || 0, l: l || 0, gf: (home ? f.homeGoals : f.awayGoals) || 0, ga: (home ? f.awayGoals : f.homeGoals) || 0, event: names.get(f.cupId != null ? f.cupId : f.xevId != null ? f.xevId : f.eventId) || '' };
    });
    const won = matches.filter((m) => m.w > m.l);
    const biggest = won.slice().sort((a, b) => (b.w - b.l) - (a.w - a.l) || (b.gf - b.ga) - (a.gf - a.ga))[0] || null;
    const met = new Map();
    for (const m of matches) { const x = met.get(m.opp) || { id: m.opp, played: 0, won: 0, lost: 0 }; x.played++; if (m.w > m.l) x.won++; else x.lost++; met.set(m.opp, x); }
    const rival = [...met.values()].filter((x) => x.played > 1).sort((a, b) => b.played - a.played || b.lost - a.lost || a.id - b.id)[0] || null;

    const results = events.filter((e) => there(e.endDate)).map((e) => { const row = e.standings.find((s) => s.teamId === uid); return row && { name: e.name, kind: e.kind || 'cup', place: row.placement, prize: row.prize || 0 }; }).filter(Boolean);
    const titles = results.filter((r) => r.place === 1);
    // world ranking after each event, from the points in the standings
    const region = new Set([...teams.values()].filter((t) => t.region === team.region).map((t) => t.id)), points = {}, journey = [];
    const rankIn = (table) => 1 + [...region].filter((id) => (table[id] || 0) > (table[uid] || 0)).length;
    for (const e of events) {
      let counted = false;
      for (const s of e.standings) if (s.points) { points[s.teamId] = (points[s.teamId] || 0) + s.points; counted = true; }
      if (counted && points[uid] && there(e.endDate)) journey.push({ name: e.name, rank: rankIn(points), points: points[uid] });
    }
    const official = rec.ranking || {};
    if (journey.length && !/_b$/.test(team.region || '') && official[uid]) journey[journey.length - 1] = Object.assign({}, journey[journey.length - 1], { rank: rankIn(official), points: official[uid] });

    const stats = (p) => Object.assign({ games: 0, goals: 0, assists: 0, saves: 0, mvps: 0, wins: 0 }, p.season);
    const squad = (rec.players || []).filter((p) => p.teamId === uid && stats(p).games).map((p) => ({ id: p.id, name: p.name, s: stats(p) }))
      .sort((a, b) => b.s.mvps - a.s.mvps || b.s.goals - a.s.goals || a.id - b.id);
    const me = c.mode === 'player' ? (rec.players || []).find((p) => p.id === rec.userPlayerId) : null;
    const mvp = (rec.players || []).filter((p) => stats(p).mvps).sort((a, b) => stats(b).mvps - stats(a).mvps || stats(b).goals - stats(a).goals)[0];
    const worlds = (rec.events || []).find((e) => e.kind === 'worlds' && e.championId != null);
    const awards = ((c.uxAwards || {}).mvp || []).filter((m) => m.season === rec.season && (c.mode === 'player' ? m.playerId === rec.userPlayerId : m.teamId === uid && there(m.endDate)));

    return {
      season: rec.season, startDate: rec.startDate, endDate: rec.endDate, team, teams,
      series: { played: matches.length, won: won.length, lost: matches.length - won.length },
      games: { won: sum(matches, (m) => m.w), lost: sum(matches, (m) => m.l) },
      goals: { for: sum(matches, (m) => m.gf), against: sum(matches, (m) => m.ga) },
      biggest, rival, results, titles, journey, squad, awards, since, seed: ((c.uxCabinet || {}).looks) || 0,
      prize: sum(results, (r) => r.prize),
      you: me ? { name: me.name, s: stats(me) } : null,
      mvp: mvp ? { name: mvp.name, team: (teams.get(mvp.teamId) || {}).name || '', mvps: stats(mvp).mvps } : null,
      world: worlds ? teams.get(worlds.championId) || null : null
    };
  }

  function headline(d) {
    const first = d.journey[0], last = d.journey[d.journey.length - 1], n = d.season;
    const say = (list) => T(list[n % list.length]);
    if (d.titles.some((t) => t.kind === 'worlds')) return say(['Champions of the world', 'The whole world watched', 'Nobody above you']);
    if (d.titles.length) return say(['A season with silverware', 'You brought it home', 'One for the cabinet']);
    if (first && last && first.rank - last.rank >= 3) return say(['On the rise', 'Climbing all season', 'They noticed you']);
    if (first && last && last.rank - first.rank >= 3) return say(['A hard-fought year', 'Back to the drawing board', 'Unfinished business']);
    return say(['Building something', 'The story so far', 'One step at a time']);
  }
  // The looks are shuffled by the career's own seed, one round after another; the same season of the same career always looks the same.
  function styleFor(d) {
    const n = STYLES.length, turn = Math.max(0, d.season - 1), round = Math.floor(turn / n);
    const shuffle = (r) => {
      let x = (Math.imul((d.seed | 0) ^ Math.imul(r + 1, 2654435761), 1597334677) >>> 0) || 1;
      const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
      for (let i = 0; i < 4; i++) next();
      const list = STYLES.map((s) => s[0]);
      for (let i = n - 1; i > 0; i--) { const k = Math.floor(next() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
      return list;
    };
    const list = shuffle(round);
    if (round && list[0] === shuffle(round - 1)[n - 1]) [list[0], list[1]] = [list[1], list[0]]; // not the same one twice in a row
    return list[turn % n];
  }

  // ---------- slides (html strings; .a elements come in one after another, [data-n] counts up) ----------
  const badge = (t, big) => (t && typeof crest === 'function' ? crest(t, big ? 'big' : '') : '');
  const money = (n) => (typeof fmtMoney === 'function' ? fmtMoney(n) : '$' + n);
  const emblem = (t) => '<div class="srx-emblem a"><i></i><i></i><i></i><div class="srx-crest">' + badge(t, true) + '</div></div>';
  const num = (n, label, isMoney) => '<div class="srx-num a"><b data-n="' + Number(n) + '"' + (isMoney ? ' data-money="1"' : '') + '>' + h(isMoney ? money(n) : n) + '</b><span>' + h(T(label)) + '</span></div>';
  const kicker = (text) => '<div class="srx-k a">' + h(T(text)) + '</div>';
  const title = (text) => '<h2 class="srx-t a">' + h(text) + '</h2>';
  const sub = (text) => '<div class="srx-sub a">' + h(text) + '</div>';
  const nameOf = (d, id) => (d.teams.get(id) || {}).name || '?';

  function climb(j) {
    const ranks = j.map((p) => p.rank), a = ranks[0], b = ranks[ranks.length - 1], best = Math.min(...ranks);
    if (ranks.every((r) => r === a)) return T('{a} all season', { a: ord(a) });
    if (best < a && best < b) return T('Peaked at {p}, finished {b}', { p: ord(best), b: ord(b) });
    return a === b ? T('Started and finished {a}', { a: ord(a) }) : T('From {a} to {b}', { a: ord(a), b: ord(b) });
  }
  function chart(j) {
    const W = 920, H = 340, worst = Math.max(...j.map((p) => p.rank), 8); // at least eight places, so 1st to 2nd is not drawn as a cliff
    const x = (i) => 70 + (i * (W - 120)) / (j.length - 1), y = (r) => 52 + ((r - 1) * (H - 90)) / (worst - 1);
    const line = j.map((p, i) => x(i) + ',' + y(p.rank)).join(' '), end = j.length - 1;
    const grid = [1, Math.round((worst + 1) / 2), worst].map((r) => '<path class="grid" d="M52 ' + y(r) + 'H' + (W - 30) + '"/><text class="axis" x="40" y="' + (y(r) + 6) + '">' + r + '</text>').join('');
    return '<svg class="srx-chart a" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + h(T('World ranking from {a} to {b}', { a: ord(j[0].rank), b: ord(j[end].rank) })) + '">' +
      '<defs><linearGradient id="srxArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".55"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>' + grid +
      '<polygon class="area" points="' + x(0) + ',' + (H - 20) + ' ' + line + ' ' + x(end) + ',' + (H - 20) + '"/><polyline class="line" pathLength="1" points="' + line + '"/>' +
      '<circle class="comet" r="11"><animateMotion dur="2s" begin="indefinite" fill="freeze" path="M' + line.split(' ').join(' L') + '"/></circle>' +
      j.map((p, i) => '<g style="--d:' + (0.65 + (1.9 * i) / j.length).toFixed(2) + 's">' + (i === end ? '<circle class="halo" cx="' + x(i) + '" cy="' + y(p.rank) + '" r="10"/>' : '') + '<circle class="dot" cx="' + x(i) + '" cy="' + y(p.rank) + '" r="8"><title>' + h(p.name + ': ' + ord(p.rank)) + '</title></circle>' +
        '<text x="' + x(i) + '" y="' + (y(p.rank) - 18) + '">' + ord(p.rank) + '</text></g>').join('') + '</svg>';
  }
  // the Trophy cabinet's art when it is there; the flat cup is the fallback
  const cupSvg = (kind) => (window.__cabinet ? window.__cabinet.svg(kind) : flatCup(kind));
  const flatCup = (kind) => '<svg viewBox="0 0 64 72" aria-hidden="true" class="' + (kind === 'major' ? 'plat' : 'gold') + '">' +
    (kind === 'worlds' ? '<path class="star" d="M32 0l3.2 6.6 7.3 1-5.3 5.1 1.3 7.2-6.5-3.4-6.5 3.4 1.3-7.2-5.3-5.1 7.3-1z"/>' : '') +
    '<path class="body" d="M16 20h32v4h12v7c0 8-6 13-13 13-3 4-6 6-10 8v7h9v5H18v-5h9v-7c-4-2-7-4-10-8-7 0-13-5-13-13v-7h12zm0 10h-6v1c0 4 2 7 7 8zm32 0l-1 9c5-1 7-4 7-8v-1z"/>' +
    '<path class="shine" d="M22 23h6c-1 9 1 18 5 25-7-4-11-13-11-25z"/><rect class="base" x="14" y="64" width="36" height="8" rx="2"/></svg>';

  function slides(d) {
    const out = [], add = (id, ghost, body) => out.push({ id, ghost: T(ghost, { n: d.season }), body });
    add('intro', 'Season {n}', emblem(d.team) + kicker(T('Season {n} recap', { n: d.season })) + '<h1 class="srx-hero a">' + h(headline(d)) + '</h1><div class="srx-plate a">' + h(d.team.name) + '</div>' + (d.since ? sub(T('At this club from {d}', { d: typeof fmtDateShort === 'function' ? fmtDateShort(d.since) : d.since })) : ''));
    if (d.series.played) { const rate = Math.round((100 * d.series.won) / d.series.played);
      add('numbers', 'Numbers', kicker('Your season in numbers') + '<div class="srx-ring a" style="--p:' + rate + '"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="val" cx="60" cy="60" r="52" pathLength="100"/></svg><div><b data-n="' + rate + '" data-suffix="%">' + rate + '%</b><span>' + h(T('Series win rate')) + '</span></div></div>' +
        '<div class="srx-row">' + num(d.series.won, 'Series won') + num(d.series.lost, 'Series lost') + num(d.goals.for, 'Goals scored') + num(d.goals.against, 'Goals conceded') + '</div>' + sub(T('{w} games won, {l} lost across {n} series', { w: d.games.won, l: d.games.lost, n: d.series.played }))); }
    if (d.journey.length > 1) add('journey', 'The climb', kicker('World ranking') + title(climb(d.journey)) + chart(d.journey) + sub(T('{p} ranking points', { p: d.journey[d.journey.length - 1].points })));
    if (d.titles.length) add('trophies', 'Silverware', kicker('Silverware') + title(d.titles.length === 1 ? T('1 title') : T('{n} titles', { n: d.titles.length })) + '<div class="srx-cups' + (d.titles.length > 5 ? ' many' : '') + '">' +
      d.titles.map((t) => '<div class="srx-cup a ' + h(t.kind) + '"><i>' + cupSvg(t.kind) + '</i><span>' + h(t.name) + '</span></div>').join('') + '</div>');
    if (d.results.length) {
      const best = d.results.slice().sort((a, b) => a.place - b.place), shown = d.results.slice(-14);
      add('results', 'Results', kicker('Event by event') + title(d.titles.length ? T('How it went') : T('Best finish: {p}', { p: ord(best[0].place) })) +
        '<ol class="srx-list' + (shown.length > 6 ? ' two' : '') + '">' + shown.map((r) => '<li class="a' + (r.place === 1 ? ' top' : r.place <= 4 ? ' near' : '') + '"><b>' + ord(r.place) + '</b><span>' + h(r.name) + '</span></li>').join('') + '</ol>' +
        (d.results.length > shown.length ? sub(T('The last {a} of {b} events', { a: shown.length, b: d.results.length })) : ''));
    }
    if (d.biggest) { const m = d.biggest, side = (t, name, cls) => '<div class="srx-side ' + cls + '"><div class="srx-crest">' + badge(t, true) + '</div><span>' + h(name) + '</span></div>';
      add('biggest', 'Biggest win', kicker('Biggest win') + '<div class="srx-vs">' + side(d.team, d.team.name, 'left') + '<strong><em>' + m.w + '</em><u>&ndash;</u><em>' + m.l + '</em></strong>' + side(d.teams.get(m.opp), nameOf(d, m.opp), 'right') + '</div>' +
        '<div class="srx-plate a">' + h(T('{f} goals to {a}', { f: m.gf, a: m.ga }) + (m.event ? '  |  ' + m.event : '')) + '</div>'); }
    if (d.rival) { const r = d.rival;
      add('rival', 'Rivalry', kicker('The familiar face') + emblem(d.teams.get(r.id)) + title(nameOf(d, r.id)) +
        '<div class="srx-h2h a" role="img" aria-label="' + h(T('You won {w}, they won {l}', { w: r.won, l: r.lost })) + '"><i style="flex:' + (r.won || 0.04) + '"></i><i style="flex:' + (r.lost || 0.04) + '"></i></div>' +
        '<div class="srx-row">' + num(r.won, 'You won') + num(r.played, 'Times you met') + num(r.lost, 'They won') + '</div>'); }
    if (d.squad.length) { const top = (k) => Math.max(1, ...d.squad.map((p) => p.s[k]));
      add('squad', 'The squad', kicker('Your players') + title(T('{name} led the way', { name: d.squad[0].name })) + '<div class="srx-cards">' + d.squad.slice(0, 4).map((p, i) =>
        '<div class="srx-card a' + (i ? '' : ' star') + '"><div><h3>' + h(p.name) + '</h3><dl>' + [['MVPs', 'mvps'], ['Goals', 'goals'], ['Assists', 'assists'], ['Saves', 'saves']].map(([label, k]) => '<div><dt>' + h(T(label)) + '</dt><dd data-n="' + p.s[k] + '">' + p.s[k] + '</dd><i style="--w:' + (p.s[k] / top(k)).toFixed(3) + '"></i></div>').join('') + '</dl></div></div>').join('') + '</div>'); }
    if (d.you) add('you', 'You', kicker('Your own numbers') + title(d.you.name) + '<div class="srx-row">' + num(d.you.s.games, 'Games') + num(d.you.s.goals, 'Goals') + num(d.you.s.assists, 'Assists') + num(d.you.s.saves, 'Saves') + num(d.you.s.mvps, 'MVPs') + '</div>');
    if (d.prize || d.awards.length) add('earned', 'Prize money', kicker('What you earned') + '<div class="srx-money a"><b data-n="' + d.prize + '" data-money="1">' + h(money(d.prize)) + '</b><span>' + h(T('Prize money')) + '</span></div>' +
      (d.awards.length ? '<div class="srx-row">' + num(d.awards.length, 'Tournament MVPs') + '</div>' : ''));
    if (d.world || d.mvp) add('world', 'The world', kicker('Around the world') + (d.world ? emblem(d.world) + title(d.world.id === d.team.id ? T('You are world champions') : T('{club} are world champions', { club: d.world.name })) : '') +
      (d.mvp ? '<div class="srx-plate a">' + h(T('Most match MVPs: {name} ({team}), {n}', { name: d.mvp.name, team: d.mvp.team, n: d.mvp.mvps })) + '</div>' : ''));
    const last = d.journey[d.journey.length - 1];
    add('summary', 'Season {n}', '<div class="srx-poster a">' + emblem(d.team) + '<div class="srx-k a">' + h(T('Season {n}', { n: d.season })) + '</div><h2 class="srx-t a">' + h(d.team.name) + '</h2><div class="srx-row">' +
      num(d.series.won, 'Series won') + num(d.titles.length, 'Titles') + (last ? '<div class="srx-num a"><b>' + ord(last.rank) + '</b><span>' + h(T('World ranking')) + '</span></div>' : '') + num(d.prize, 'Prize money', true) + '</div>' +
      (d.titles.length ? '<div class="srx-mini">' + d.titles.map((t) => '<i class="a" title="' + h(t.name) + '">' + cupSvg(t.kind) + '</i>').join('') + '</div>' : '') + '</div>');
    return out;
  }
  // the lines that run along the bottom
  function facts(d) {
    const last = d.journey[d.journey.length - 1], list = [[d.series.won + '-' + d.series.lost, 'Series'], [d.goals.for, 'Goals scored'], [d.titles.length, 'Titles'], [money(d.prize), 'Prize money']];
    if (last) list.push([ord(last.rank), 'World ranking']);
    if (d.squad[0]) list.push([d.squad[0].name, 'Team leader']);
    if (d.world) list.push([d.world.name, 'World champions']);
    return list.map(([v, k]) => '<span><b>' + h(v) + '</b> ' + h(T(k)) + '</span>').join('');
  }

  // ---------- looks and motion ----------
  const CSS = `
  .srx{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;outline:0;color:#fff;background:var(--bg);font-family:inherit;font-size:clamp(13px,min(1.35vw,2.35vh),52px);animation:srxFade .3s both}
  .srx-broadcast{--bg:linear-gradient(135deg,#04101f,#0c2c5c 55%,#05142a);--acc:var(--club,#2ee6ff);--acc2:#ff8a1f;--ray:rgba(80,180,255,.13);--panel:rgba(2,12,28,.72);--in:srxSide}
  .srx-neon{--bg:radial-gradient(130% 90% at 50% 100%,#3b0d63,#0d0420 60%,#05010d);--acc:var(--club,#35ffd0);--acc2:#ff3fc4;--ray:rgba(255,63,196,.13);--panel:rgba(14,3,32,.72);--in:srxZoom}
  .srx-champion{--bg:radial-gradient(120% 100% at 50% 20%,color-mix(in srgb,var(--deep,#9c1236) 85%,#2a0610),#12040a 62%,#070204);--acc:#ffd25a;--acc2:#ff7a2f;--ray:rgba(255,210,90,.16);--panel:rgba(18,3,8,.68);--in:srxRise}
  .srx-bg,.srx-fx,.srx-flash,.srx-wipe{position:absolute;inset:0;pointer-events:none}
  .srx-bg{z-index:-2;overflow:hidden}.srx-fx{z-index:-1;width:100%;height:100%}
  .srx-rays{position:absolute;left:50%;top:46%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;will-change:transform;background:repeating-conic-gradient(var(--ray) 0 6deg,transparent 6deg 18deg);-webkit-mask:radial-gradient(closest-side,#000 0,rgba(0,0,0,.55) 40%,transparent 96%);animation:srxSpin 60s linear infinite}
  .srx-beam{position:absolute;top:-25%;width:20vw;height:130%;background:linear-gradient(90deg,transparent,var(--ray),transparent);-webkit-mask:linear-gradient(#000,transparent 82%);will-change:transform;transform-origin:50% 0;animation:srxSway 7s ease-in-out infinite alternate}
  .srx-beam.l{left:8%}.srx-beam.r{right:8%;animation-delay:-7s;animation-direction:alternate-reverse}
  .srx-ghost{position:absolute;bottom:4%;left:0;white-space:nowrap;font-size:13em;font-weight:900;line-height:1;text-transform:uppercase;color:transparent;-webkit-text-stroke:2px rgba(255,255,255,.1);animation:srxDrift 26s linear infinite;will-change:transform}
  .srx-broadcast .srx-bg::before{content:"";position:absolute;inset:-20% -40%;background:repeating-linear-gradient(112deg,transparent 0 7vw,rgba(255,255,255,.035) 7vw 9vw);animation:srxStripes 6s linear infinite}
  .srx-neon .srx-bg::before{content:"";position:absolute;left:-60%;right:-60%;bottom:-60px;height:calc(78% + 60px);background:linear-gradient(var(--acc2) 4px,transparent 4px) 0 0/100% 60px,linear-gradient(90deg,var(--acc2) 4px,transparent 4px) 0 0/90px 100%;opacity:.6;-webkit-mask:linear-gradient(transparent,#000 45%);transform:perspective(500px) rotateX(64deg);transform-origin:bottom;animation:srxFloor 1.2s linear infinite}
  .srx-neon .srx-bg::after{content:"";position:absolute;left:50%;bottom:30%;width:34vmax;height:34vmax;margin-left:-17vmax;border-radius:50%;background:linear-gradient(var(--acc2),#ffb13f);opacity:.14;-webkit-mask:repeating-linear-gradient(#000 0 1.1em,transparent 1.1em 1.45em);animation:srxPulse 4s ease-in-out infinite}

  .srx-top{display:flex;gap:.35em;padding:.8em 4% 0}
  .srx-seg{flex:1;height:.36em;min-height:5px;border:0;padding:0;border-radius:9px;background:rgba(255,255,255,.18);cursor:pointer;overflow:hidden}
  .srx-seg i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--acc2),var(--acc));box-shadow:0 0 .8em var(--acc)}.srx-seg.done i{width:100%}.srx-seg.now i{animation:srxFill ${SECONDS}s linear both}.srx.paused .srx-seg.now i{animation-play-state:paused}
  .srx-tools{display:flex;gap:.6em;justify-content:flex-end;padding:.7em 4% 0}
  .srx button.srx-b{font:inherit;font-size:max(10px,.5em);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#fff;background:var(--panel);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:.45em 1em;cursor:pointer;transition:transform .15s,background .15s,border-color .15s}
  .srx button.srx-b:hover,.srx button.srx-b:focus-visible{border-color:var(--acc);transform:translateY(-2px) scale(1.04);box-shadow:0 0 1.2em -.2em var(--acc)}.srx button.srx-b:disabled{opacity:.35;cursor:default;transform:none;box-shadow:none}
  .srx button.srx-b.main{background:var(--acc);border-color:var(--acc);color:#10060a}
  .srx-stage{flex:1;min-height:0;overflow:hidden auto;display:flex;cursor:pointer}
  .srx-slide{position:relative;margin:auto;width:92%;display:flex;flex-direction:column;align-items:center;text-align:center;gap:1.1em;padding:.6em 0;text-shadow:0 .08em .5em rgba(0,0,0,.65)}
  .srx-slide::before{content:"";position:absolute;inset:0 2%;z-index:-1;background:radial-gradient(closest-side,rgba(0,0,0,.5),transparent)}
  .srx-nav{display:flex;gap:.8em;justify-content:center;padding:.2em 0 .8em}
  .srx-ticker{overflow:hidden;white-space:nowrap;background:var(--panel);border-top:.16em solid var(--acc);padding:.45em 0;font-size:.85em;text-transform:uppercase;letter-spacing:.1em}
  .srx-ticker>div{display:inline-flex;animation:srxTicker 34s linear infinite}.srx-ticker span{padding:0 1.6em;border-right:2px solid var(--acc2)}.srx-ticker b{color:var(--acc);margin-right:.3em}

  .srx-k{font-size:1.05em;font-weight:900;letter-spacing:.42em;text-transform:uppercase;color:var(--acc);display:flex;align-items:center;gap:1em}
  .srx-k::before,.srx-k::after{content:"";width:3.4em;height:.18em;background:linear-gradient(90deg,transparent,var(--acc));animation:srxLine .6s .6s both}.srx-k::after{transform:scaleX(-1)}
  .srx-hero{margin:0;max-width:13em;font-size:5.4em;line-height:.98;font-weight:900;text-transform:uppercase;text-wrap:balance;text-shadow:0 .05em 0 var(--acc2),0 .12em .35em rgba(0,0,0,.6)}
  .srx-t{margin:0;font-size:3.3em;line-height:1.02;font-weight:900;text-transform:uppercase;text-wrap:balance;text-shadow:0 .05em 0 var(--acc2),0 .12em .35em rgba(0,0,0,.6)}
  .srx-word{display:inline-block;white-space:nowrap}.srx-ch{display:inline-block;animation:srxLetter .6s cubic-bezier(.2,1.5,.4,1) both;animation-delay:calc(.42s + var(--c) * .032s)}
  .srx-sub{font-size:1.2em;font-weight:700;color:#fff;opacity:.92}
  .srx-plate{font-size:1.25em;font-weight:900;text-transform:uppercase;letter-spacing:.06em;padding:.45em 1.6em;background:linear-gradient(90deg,var(--acc2),var(--acc));color:#10060a;text-shadow:none;clip-path:polygon(.8em 0,100% 0,calc(100% - .8em) 100%,0 100%)}

  .srx-emblem{position:relative;width:9em;height:9em;display:grid;place-items:center}
  .srx-emblem>i{position:absolute;inset:0;border-radius:50%;border:.18em solid var(--acc);animation:srxRipple 2.4s ease-out infinite}.srx-emblem>i:nth-child(2){animation-delay:.8s;border-color:var(--acc2)}.srx-emblem>i:nth-child(3){animation-delay:1.6s}
  .srx-crest{animation:srxFloat 3.2s ease-in-out infinite;filter:drop-shadow(0 .4em .8em rgba(0,0,0,.55))}
  .srx-crest .crest,.srx-crest img{width:7em!important;height:7em!important;font-size:1em}.srx-crest .crest img{width:100%!important;height:100%!important}

  .srx-row{display:flex;flex-wrap:wrap;gap:1em;justify-content:center;width:100%}
  .srx-num{position:relative;overflow:hidden;min-width:10em;padding:1em 1.4em;background:var(--panel);display:flex;flex-direction:column;gap:.25em;border:1px solid rgba(255,255,255,.16);border-bottom:.32em solid var(--acc);border-radius:.7em;box-shadow:0 1em 2em -1em #000}
  .srx-num b{font-size:3.7em;font-weight:900;line-height:1;font-variant-numeric:tabular-nums}.srx-num span{font-size:.82em;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--acc)}
  .srx-num::after,.srx-list li.top::after,.srx-poster::after{content:"";position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.4),transparent);transform:translateX(-160%) skewX(-18deg);animation:srxShine 3.6s 1.6s ease-in-out infinite;pointer-events:none}
  .srx-num.pop b{animation:srxPop .5s cubic-bezier(.2,1.8,.4,1)}
  .srx-broadcast .srx-num{border-radius:0;border-bottom-width:1px;border-left:.45em solid var(--acc)}.srx-neon .srx-num{border:.14em solid var(--acc);box-shadow:0 0 1.6em -.3em var(--acc),inset 0 0 1.6em -1em var(--acc2)}

  .srx-ring{position:relative;width:12em;height:12em;display:grid;place-items:center}.srx-ring svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
  .srx-ring circle{fill:var(--panel);stroke:rgba(255,255,255,.16);stroke-width:11}.srx-ring .val{fill:none;stroke:var(--acc);stroke-linecap:round;stroke-dasharray:var(--p) 100;filter:drop-shadow(0 0 5px var(--acc));animation:srxArc 1.8s .6s cubic-bezier(.3,.8,.2,1) both}
  .srx-ring div{position:relative;display:flex;flex-direction:column}.srx-ring b{font-size:3.4em;line-height:1;font-weight:900}.srx-ring span{font-size:.68em;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:var(--acc)}

  .srx-chart{width:min(56em,100%);max-height:52vh;overflow:visible}.srx-chart .grid{stroke:rgba(255,255,255,.2);stroke-width:1.5;stroke-dasharray:4 8}.srx-chart text{fill:#fff;font-size:27px;font-weight:900;text-anchor:middle}.srx-chart text.axis{fill:var(--acc);font-size:19px}
  .srx-chart .area{fill:url(#srxArea);animation:srxReveal 2s .6s ease-out both}.srx-chart .line{fill:none;stroke:var(--acc);stroke-width:6;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:1;filter:drop-shadow(0 0 8px var(--acc));animation:srxDraw 2s .6s ease-out both}
  .srx-chart g{animation:srxDot .45s var(--d) cubic-bezier(.2,2,.4,1) both;transform-box:fill-box;transform-origin:center}.srx-chart .dot{fill:#fff;stroke:var(--acc);stroke-width:5}.srx-chart .halo{fill:none;stroke:var(--acc2);stroke-width:4;transform-box:fill-box;transform-origin:center;animation:srxRipple 1.6s ease-out infinite}.srx-chart .comet{fill:#fff;filter:drop-shadow(0 0 14px var(--acc2));animation:srxComet 2.2s .6s linear both}

  .srx-cups{display:flex;flex-wrap:wrap;gap:1.2em;justify-content:center;align-items:flex-end;max-width:64em}
  .srx-cup{position:relative;width:11em;display:flex;flex-direction:column;align-items:center;gap:.5em;animation-name:srxDropIn!important;animation-duration:.8s!important}.srx-cup span{font-size:1.05em;font-weight:900;text-transform:uppercase;padding:.25em .8em;background:var(--panel);border-radius:.4em}
  .srx-cup i{position:relative;width:8em;height:9em;display:block;animation:srxFloat 3.4s ease-in-out infinite;filter:drop-shadow(0 .6em .8em rgba(0,0,0,.6))}.srx-cup svg{position:relative;width:100%;height:100%}
  .srx-cup::before{content:"";position:absolute;z-index:-1;top:-2em;left:-1.5em;right:-1.5em;height:13em;background:repeating-conic-gradient(rgba(255,214,110,.3) 0 8deg,transparent 8deg 24deg);-webkit-mask:radial-gradient(closest-side,#000,transparent);animation:srxSpin 14s linear infinite}
  .srx-cup.worlds{width:14em}.srx-cup.worlds i{width:10.5em;height:12em}.srx-cups.many .srx-cup{width:9em}.srx-cups.many .srx-cup i{width:6em;height:6.8em}.srx-cups.many .srx-cup.worlds{width:11em}.srx-cups.many .srx-cup.worlds i{width:8em;height:9em}
  svg.gold .body,svg.gold .base{fill:#f6bd2c}svg.gold .star{fill:#fff0a8}svg.plat .body,svg.plat .base{fill:#cfe0f2}svg .base{filter:brightness(.62)}svg .shine{fill:#fff;opacity:.55;animation:srxPulse 2.2s ease-in-out infinite}

  .srx-list{list-style:none;margin:0;padding:0;display:grid;gap:.5em .8em;width:min(34em,100%)}.srx-list.two{grid-template-columns:1fr 1fr;width:min(60em,100%)}
  .srx-list li{position:relative;overflow:hidden;display:flex;align-items:center;gap:.9em;padding:.34em .8em .34em .34em;background:var(--panel);border:1px solid rgba(255,255,255,.14);border-radius:.55em;font-size:1.25em;font-weight:900;text-align:left;text-transform:uppercase}
  .srx-list b{flex:none;min-width:3.2em;padding:.3em 0;text-align:center;border-radius:.35em;background:rgba(255,255,255,.14)}.srx-list li.near b{background:var(--acc2);color:#150500;text-shadow:none}
  .srx-list li.top{background:linear-gradient(90deg,#ffcc3d,#f59f0b);color:#1c0f00;text-shadow:none;box-shadow:0 0 1.2em -.3em #ffcc3d}.srx-list li.top b{background:#1c0f00;color:#ffd25a}
  .srx-list.two li:nth-child(odd){animation-name:srxFromLeft}.srx-list.two li:nth-child(even){animation-name:srxFromRight}

  .srx-vs{display:flex;align-items:center;justify-content:center;gap:2.6em}.srx-side{width:14em;display:flex;flex-direction:column;align-items:center;gap:.8em;font-weight:900;text-transform:uppercase}.srx-side span{font-size:1.4em}.srx-side .srx-crest .crest,.srx-side .srx-crest img{width:10em!important;height:10em!important}.srx-side .srx-crest .crest img{width:100%!important;height:100%!important}
  .srx-side.left{animation:srxSlamL .65s .5s cubic-bezier(.6,0,.2,1.3) both}.srx-side.right{animation:srxSlamR .65s .5s cubic-bezier(.6,0,.2,1.3) both}
  .srx-vs strong{display:flex;align-items:center;gap:.12em;font-size:9em;line-height:1;font-weight:900;white-space:nowrap}.srx-vs strong em,.srx-vs strong u{font-style:normal;text-decoration:none;animation:srxStamp .5s 1.15s cubic-bezier(.2,1.4,.4,1) both}.srx-vs strong em:first-child{color:var(--acc)}.srx-vs strong u{animation-delay:1.3s}.srx-vs strong em:last-child{animation-delay:1.45s;opacity:.8}
  .srx-stage.shake{animation:srxShake .5s}

  .srx-h2h{display:flex;gap:.3em;width:min(42em,100%);height:1.3em;transform-origin:left}.srx-h2h i{background:var(--acc);box-shadow:0 0 1em -.2em var(--acc);animation:srxGrow 1.1s 1s cubic-bezier(.3,.8,.2,1) both;transform-origin:left;transform:skewX(-20deg)}.srx-h2h i+i{background:#ff3d57;box-shadow:0 0 1em -.2em #ff3d57;transform-origin:right}

  .srx-cards{display:flex;flex-wrap:wrap;gap:1.4em;justify-content:center}.srx-card{position:relative;padding:.22em;border-radius:1em;overflow:hidden;background:rgba(255,255,255,.2);animation-name:srxFlip!important;animation-duration:.8s!important}
  .srx-card>div{position:relative;width:14em;padding:1.1em;border-radius:.85em;background:var(--panel);height:100%;box-sizing:border-box}
  .srx-card.star{transform:translateY(-.8em);box-shadow:0 0 2.4em -.4em var(--acc)}.srx-card.star::before{content:"";position:absolute;left:50%;top:50%;width:40em;height:40em;margin:-20em;background:conic-gradient(var(--acc),transparent 25%,var(--acc2) 50%,transparent 75%,var(--acc));animation:srxSpin 3.5s linear infinite}.srx-card.star>div{background:#12060c}
  .srx-card h3{margin:0 0 .6em;font-size:1.7em;font-weight:900;text-transform:uppercase}.srx-card dl{margin:0;display:flex;flex-direction:column;gap:.55em;text-align:left}.srx-card dl>div{display:grid;grid-template-columns:1fr auto;align-items:end}
  .srx-card dt{font-size:.72em;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--acc)}.srx-card dd{margin:0;font-size:1.55em;font-weight:900;line-height:1}.srx-card dl i{grid-column:1/-1;height:.32em;margin-top:.2em;border-radius:9px;background:linear-gradient(90deg,var(--acc2),var(--acc));width:calc(var(--w) * 100%);transform-origin:left;animation:srxGrow 1.2s 1s cubic-bezier(.3,.8,.2,1) both}

  .srx-money{display:flex;flex-direction:column;align-items:center}.srx-money b{font-size:10em;line-height:1;font-weight:900;font-variant-numeric:tabular-nums;color:#ffd25a;text-shadow:0 .04em 0 #a85a00,0 0 .5em rgba(255,200,60,.55)}.srx-money span{font-size:1.2em;font-weight:900;letter-spacing:.4em;text-transform:uppercase}.srx-money.pop b{animation:srxPop .6s cubic-bezier(.2,1.8,.4,1)}

  .srx-poster{position:relative;overflow:hidden;width:min(62em,100%);display:flex;flex-direction:column;align-items:center;gap:.8em;padding:1.6em 1em;background:var(--panel);border:.2em solid var(--acc);border-radius:1.2em;box-shadow:0 0 3em -.6em var(--acc)}.srx-poster .srx-emblem{width:7.6em;height:7.6em}.srx-poster .srx-crest .crest,.srx-poster .srx-crest img{width:6em!important;height:6em!important}.srx-poster .srx-crest .crest img{width:100%!important;height:100%!important}
  .srx-mini{display:flex;flex-wrap:wrap;gap:.6em;justify-content:center}.srx-mini i{width:2.6em;height:3em}.srx-mini svg{width:100%;height:100%}

  .srx-flash{z-index:3;background:#fff;opacity:0}.srx-flash.on{animation:srxFlash .55s ease-out}
  .srx-wipe{z-index:4;overflow:hidden}.srx-wipe i{position:absolute;top:-10%;bottom:-10%;left:-70%;width:60%;transform:skewX(-16deg);background:var(--acc2);animation:srxWipe .78s cubic-bezier(.7,0,.3,1) both}.srx-wipe i:nth-child(2){background:var(--acc);animation-delay:.07s}.srx-wipe i:nth-child(3){background:#fff;width:8%;animation-delay:.14s}

  .srx-slide .a{animation:var(--in) .65s cubic-bezier(.2,.9,.25,1.15) both;animation-delay:calc(var(--i,0) * .1s + .4s)}
  @keyframes srxFade{from{opacity:0}}@keyframes srxFill{to{width:100%}}@keyframes srxSpin{to{transform:rotate(360deg)}}@keyframes srxSway{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}
  @keyframes srxDrift{from{transform:translateX(100vw)}to{transform:translateX(-100%)}}@keyframes srxStripes{to{transform:translateX(9.7vw)}}@keyframes srxFloor{from{transform:perspective(500px) rotateX(64deg) translateY(-60px)}to{transform:perspective(500px) rotateX(64deg) translateY(0)}}@keyframes srxPulse{50%{opacity:.25;transform:scale(1.05)}}@keyframes srxTicker{to{transform:translateX(-50%)}}
  @keyframes srxSide{from{opacity:0;transform:translateX(-5em) skewX(14deg)}}@keyframes srxZoom{from{opacity:0;transform:scale(1.8)}}@keyframes srxRise{from{opacity:0;transform:translateY(3em) scale(.8)}}
  @keyframes srxLetter{from{opacity:0;transform:translateY(.9em) rotateX(-95deg) scale(1.6)}}@keyframes srxLine{from{width:0}}@keyframes srxRipple{from{transform:scale(.55);opacity:.9}to{transform:scale(1.9);opacity:0}}@keyframes srxFloat{50%{transform:translateY(-.55em)}}
  @keyframes srxShine{0%{transform:translateX(-160%) skewX(-18deg)}40%,100%{transform:translateX(330%) skewX(-18deg)}}@keyframes srxPop{40%{transform:scale(1.28);color:var(--acc)}}@keyframes srxArc{from{stroke-dasharray:0 100}}
  @keyframes srxDraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes srxReveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}@keyframes srxDot{from{opacity:0;transform:scale(.2)}}
  @keyframes srxDropIn{0%{opacity:0;transform:translateY(-22em) rotate(-14deg)}60%{opacity:1;transform:translateY(.9em) rotate(4deg) scale(1.08,.9)}80%{transform:translateY(-.6em)}}
  @keyframes srxComet{0%,100%{opacity:0}3%,88%{opacity:1}}@keyframes srxFromLeft{from{opacity:0;transform:translateX(-16em)}}@keyframes srxFromRight{from{opacity:0;transform:translateX(16em)}}@keyframes srxFlip{from{opacity:0;transform:perspective(60em) rotateY(100deg) translateY(4em)}}
  @keyframes srxSlamL{from{opacity:0;transform:translateX(-60vw) rotate(-18deg)}}@keyframes srxSlamR{from{opacity:0;transform:translateX(60vw) rotate(18deg)}}@keyframes srxStamp{from{opacity:0;transform:scale(3.4)}}
  @keyframes srxShake{15%{transform:translate(-.7em,.3em)}30%{transform:translate(.6em,-.35em)}45%{transform:translate(-.45em,-.2em)}60%{transform:translate(.3em,.2em)}80%{transform:translate(-.15em,0)}}
  @keyframes srxGrow{from{transform:scaleX(0)}}@keyframes srxFlash{0%{opacity:.5}100%{opacity:0}}@keyframes srxWipe{from{translate:0 0}to{translate:200vw 0}}
  /* nine more looks: each its own backdrop, way of coming in (--in) and wipe between slides */
  .srx-arena{--bg:linear-gradient(#050a14,#0b1a33 55%,#0f3320 78%,#04130a);--acc:var(--club,#ffe27a);--acc2:#3d8bff;--ray:rgba(200,225,255,.2);--panel:rgba(3,10,22,.76);--in:srxFall}
  .srx-arena .srx-rays{display:none}.srx-arena .srx-beam{width:30vw;animation-duration:3.6s}.srx-arena .srx-beam.r{animation-duration:4.4s}
  .srx-arena .srx-bg::before{content:"";position:absolute;left:0;right:0;top:0;height:16%;background:radial-gradient(circle,#fff 0,rgba(210,230,255,.7) 12%,transparent 34%) 0 0/9vw 100%;animation:srxLamps 2.2s steps(2) infinite;opacity:.55}
  .srx-arena .srx-bg::after{content:"";position:absolute;left:-20%;right:-20%;bottom:-10%;height:42%;background:repeating-linear-gradient(90deg,rgba(255,255,255,.06) 0 6vw,transparent 6vw 12vw);border-top:3px solid rgba(255,255,255,.35);transform:perspective(40em) rotateX(55deg);transform-origin:bottom}
  .srx-arena .srx-wipe i{left:-100%;width:100%;transform:none;top:0;bottom:auto;height:34%;animation-name:srxAcross}.srx-arena .srx-wipe i:nth-child(2){top:33%}.srx-arena .srx-wipe i:nth-child(3){top:66%;width:100%}

  .srx-aurora{--bg:linear-gradient(#020817,#06202f 60%,#0a1c24);--acc:var(--club,#6dffc0);--acc2:#8a6bff;--ray:transparent;--panel:rgba(2,18,28,.66);--in:srxBlur}
  .srx-aurora .srx-rays,.srx-aurora .srx-beam{display:none}
  .srx-aurora .srx-bg::before,.srx-aurora .srx-bg::after{content:"";position:absolute;left:-30%;right:-30%;top:-10%;height:70%;border-radius:50%;filter:blur(3vw);opacity:.5;background:repeating-linear-gradient(100deg,transparent 0 4vw,var(--acc) 7vw,transparent 11vw 15vw,var(--acc2) 19vw,transparent 24vw);-webkit-mask:radial-gradient(closest-side,#000,transparent);animation:srxWave 9s ease-in-out infinite alternate;will-change:transform}
  .srx-aurora .srx-bg::after{top:8%;opacity:.3;animation-duration:13s;animation-direction:alternate-reverse}
  .srx-aurora .srx-wipe i{left:50%;top:50%;bottom:auto;width:20vmax;height:20vmax;margin:-10vmax;border-radius:50%;transform:none;animation-name:srxIris;animation-duration:.9s}

  .srx-inferno{--bg:linear-gradient(#0b0200,#230700 55%,#5c1300);--acc:var(--club,#ffc233);--acc2:#ff3d00;--ray:rgba(255,110,20,.18);--panel:rgba(22,4,0,.74);--in:srxBounce}
  .srx-inferno .srx-beam{display:none}.srx-inferno .srx-rays{top:108%;animation-duration:25s}
  .srx-inferno .srx-bg::before,.srx-inferno .srx-bg::after{content:"";position:absolute;left:-10%;right:-10%;bottom:-6%;height:38%;background:radial-gradient(50% 100% at 50% 100%,#ffb02e,#ff3d00 45%,transparent 75%) 0 100%/24vw 100% repeat-x;animation:srxFlame 1.3s ease-in-out infinite alternate;transform-origin:bottom;opacity:.6}
  .srx-inferno .srx-bg::after{left:-22%;height:26%;animation-duration:.9s;animation-direction:alternate-reverse}
  .srx-inferno .srx-wipe i{left:0;width:100%;top:100%;bottom:auto;height:70%;transform:none;background:linear-gradient(transparent,var(--acc2) 30%,#ffb02e);animation-name:srxUp}.srx-inferno .srx-wipe i:nth-child(2){background:linear-gradient(transparent,#8a1500,transparent)}.srx-inferno .srx-wipe i:nth-child(3){height:12%;width:100%;background:#fff3c4}

  .srx-blueprint{--bg:radial-gradient(120% 100% at 50% 40%,#0b3d66,#04172c 70%,#020b17);--acc:var(--club,#39ffb0);--acc2:#2f9bff;--ray:transparent;--panel:rgba(3,20,40,.78);--in:srxUnfold}
  .srx-blueprint .srx-rays,.srx-blueprint .srx-beam{display:none}
  .srx-blueprint .srx-bg::before{content:"";position:absolute;inset:0;background:linear-gradient(rgba(140,205,255,.16) 1px,transparent 1px) 0 0/100% 3em,linear-gradient(90deg,rgba(140,205,255,.16) 1px,transparent 1px) 0 0/3em 100%}
  .srx-blueprint .srx-bg::after{content:"";position:absolute;left:50%;top:50%;width:110vmin;height:110vmin;margin:-55vmin;border-radius:50%;background:conic-gradient(rgba(57,255,176,.32),transparent 22%),repeating-radial-gradient(circle,transparent 0 10vmin,rgba(140,205,255,.2) 10vmin calc(10vmin + 2px));animation:srxSpin 5s linear infinite}
  .srx-blueprint .srx-num,.srx-blueprint .srx-poster{border-style:dashed;border-radius:.2em}
  .srx-blueprint .srx-wipe i{left:0;width:100%;top:-3%;bottom:auto;height:.6em;transform:none;background:var(--acc);box-shadow:0 0 3em .6em var(--acc);animation-name:srxScan;animation-duration:.9s}

  .srx-arcade{--bg:linear-gradient(#12063a,#1d0a52 60%,#0a0320);--acc:var(--club,#ffe14d);--acc2:#ff4d6d;--ray:transparent;--panel:rgba(8,2,32,.82);--in:srxPixel}
  .srx-arcade .srx-rays,.srx-arcade .srx-beam{display:none}
  .srx-arcade .srx-bg::before{content:"";position:absolute;left:-4em;right:-4em;bottom:0;height:30%;background:conic-gradient(#3b1a8f 25%,#26105f 0 50%,#3b1a8f 0 75%,#26105f 0) 0 0/4em 4em;animation:srxTiles .8s steps(4) infinite;-webkit-mask:linear-gradient(transparent,#000)}
  .srx-arcade .srx-bg::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(transparent 0 3px,rgba(0,0,0,.3) 3px 6px)}
  .srx-arcade .srx-num,.srx-arcade .srx-list li,.srx-arcade .srx-list b,.srx-arcade .srx-plate,.srx-arcade .srx-poster,.srx-arcade .srx-card,.srx-arcade .srx-card>div{border-radius:0;clip-path:none}.srx-arcade .srx-num{border:.2em solid #fff;box-shadow:.4em .4em 0 var(--acc2)}
  .srx-arcade .srx-t,.srx-arcade .srx-hero{letter-spacing:.06em;text-shadow:.07em .07em 0 var(--acc2),.14em .14em 0 #26105f}.srx-arcade .srx-ch{animation:srxPixel .4s both;animation-delay:calc(.4s + var(--c) * .05s)}
  .srx-arcade .srx-wipe i{animation-timing-function:steps(8)}

  .srx-gilded{--bg:radial-gradient(100% 90% at 50% 30%,#232019,#0b0a08 65%,#040403);--acc:#e8bd55;--acc2:#8f6a1d;--ray:rgba(232,189,85,.1);--panel:rgba(10,9,6,.82);--in:srxCurtain}
  .srx-gilded .srx-beam{display:none}.srx-gilded .srx-rays{animation-duration:140s}
  .srx-gilded .srx-bg::before,.srx-gilded .srx-bg::after{content:"";position:absolute;left:50%;top:50%;width:84vmin;height:84vmin;margin:-42vmin;border:2px solid rgba(232,189,85,.4);box-shadow:0 0 0 2.4vmin transparent,0 0 0 calc(2.4vmin + 1px) rgba(232,189,85,.22);animation:srxSpin 48s linear infinite}
  .srx-gilded .srx-bg::after{width:104vmin;height:104vmin;margin:-52vmin;animation-duration:70s;animation-direction:reverse}
  .srx-gilded .srx-num{border:1px solid var(--acc);border-radius:0;outline:1px solid rgba(232,189,85,.35);outline-offset:.35em}.srx-gilded .srx-t,.srx-gilded .srx-hero{color:#fbe9b7;letter-spacing:.05em}
  .srx-gilded .srx-wipe i{top:0;bottom:0;left:0;width:50%;transform:none;transform-origin:0 50%;background:linear-gradient(90deg,#3a2c0c,#e8bd55);animation:srxDoor .75s cubic-bezier(.7,0,.3,1) both}.srx-gilded .srx-wipe i:nth-child(2){left:50%;transform-origin:100% 50%;background:linear-gradient(270deg,#3a2c0c,#e8bd55);animation-delay:0s}.srx-gilded .srx-wipe i:nth-child(3){display:none}

  .srx-ocean{--bg:linear-gradient(#0a6f85,#053a5c 45%,#02132b 80%,#010813);--acc:var(--club,#5ff2e6);--acc2:#2f7dff;--ray:rgba(190,250,255,.14);--panel:rgba(2,26,44,.68);--in:srxSwim}
  .srx-ocean .srx-rays{top:-12%;animation-duration:90s}.srx-ocean .srx-beam{width:12vw;animation-duration:11s}
  .srx-ocean .srx-bg::before,.srx-ocean .srx-bg::after{content:"";position:absolute;left:-20vw;right:-20vw;bottom:-3em;height:11em;background:radial-gradient(50% 100% at 50% 100%,rgba(95,242,230,.28) 96%,transparent) 0 100%/20vw 70% repeat-x;animation:srxSwell 6s linear infinite}
  .srx-ocean .srx-bg::after{bottom:-5em;opacity:.7;animation-duration:3.8s;animation-direction:reverse}
  .srx-ocean .srx-num{border-radius:1.6em .4em}
  .srx-ocean .srx-wipe i{left:-10%;width:120%;top:100%;bottom:auto;height:80%;border-radius:50% 50% 0 0/30% 30% 0 0;transform:none;animation-name:srxUp;animation-duration:.95s;opacity:.9}.srx-ocean .srx-wipe i:nth-child(3){width:120%;height:30%}

  .srx-comic{--bg:linear-gradient(135deg,#31106b,#5a1583 55%,#240b52);--acc:#ffe600;--acc2:#ff3b6b;--ray:rgba(255,230,0,.2);--panel:rgba(18,6,42,.86);--in:srxPunch}
  .srx-comic .srx-beam{display:none}.srx-comic .srx-rays{animation-duration:22s}
  .srx-comic .srx-bg::before{content:"";position:absolute;inset:0;background:radial-gradient(circle,rgba(0,0,0,.45) 28%,transparent 31%) 0 0/1.3em 1.3em;-webkit-mask:radial-gradient(farthest-side,transparent 35%,#000);animation:srxPulse 2.4s ease-in-out infinite}
  .srx-comic .srx-t,.srx-comic .srx-hero{-webkit-text-stroke:.045em #14002e;paint-order:stroke fill;text-shadow:.08em .08em 0 var(--acc2);transform:rotate(-2deg)}
  .srx-comic .srx-num{border:.22em solid #14002e;border-radius:.3em;box-shadow:.5em .5em 0 #14002e;transform:rotate(-1.5deg)}.srx-comic .srx-num:nth-child(even){transform:rotate(1.5deg)}
  .srx-comic .srx-wipe i{left:50%;top:50%;bottom:auto;width:20vmax;height:20vmax;margin:-10vmax;border-radius:50%;transform:none;border:1.4vmax solid #14002e;animation-name:srxBurst}

  .srx-galaxy{--bg:radial-gradient(90% 80% at 70% 25%,#2d1466,#0b0626 55%,#02010a);--acc:var(--club,#b79cff);--acc2:#ff6fd8;--ray:rgba(150,120,255,.1);--panel:rgba(8,4,30,.7);--in:srxSpiral}
  .srx-galaxy .srx-beam{display:none}.srx-galaxy .srx-rays{animation-duration:200s}
  .srx-galaxy .srx-bg::before,.srx-galaxy .srx-bg::after{content:"";position:absolute;left:50%;top:50%;width:120vmax;height:44vmax;margin:-22vmax -60vmax;border-radius:50%;border:2px solid rgba(183,156,255,.35);border-top-color:#fff;box-shadow:0 0 3em -1em var(--acc2),inset 0 0 3em -1em var(--acc);animation:srxOrbit 18s linear infinite}
  .srx-galaxy .srx-bg::after{width:80vmax;height:80vmax;margin:-40vmax;border-color:rgba(255,111,216,.16);border-left-color:var(--acc2);animation:srxSpin 11s linear infinite}
  .srx-galaxy .srx-num{border-radius:50% / 22%}
  .srx-galaxy .srx-wipe i{left:50%;top:50%;bottom:auto;width:30vmax;height:30vmax;margin:-15vmax;border-radius:50%;transform:none;background:conic-gradient(var(--acc2),transparent 30%,var(--acc) 55%,transparent 80%,var(--acc2));animation-name:srxVortex;animation-duration:.9s}.srx-galaxy .srx-wipe i:nth-child(3){width:30vmax}

  @keyframes srxFall{from{opacity:0;transform:translateY(-7em)}}@keyframes srxBlur{from{opacity:0;filter:blur(.9em);transform:scale(1.12)}}@keyframes srxBounce{0%{opacity:0;transform:translateY(8em)}60%{opacity:1;transform:translateY(-.9em) scale(1.04,.96)}80%{transform:translateY(.3em)}}
  @keyframes srxUnfold{0%{opacity:0;transform:scale(1,.02)}55%{opacity:1;transform:scale(1.06,.05)}}@keyframes srxPixel{0%{opacity:0;transform:scale(.2)}25%{opacity:1;transform:scale(1.5)}50%{opacity:0;transform:scale(.8)}75%{opacity:1;transform:scale(1.15)}}@keyframes srxCurtain{from{clip-path:inset(0 50% 0 50%);filter:brightness(2.6)}to{clip-path:inset(-20% -20% -20% -20%)}}
  @keyframes srxSwim{from{opacity:0;transform:translate(-4em,4em) rotate(8deg)}}@keyframes srxPunch{0%{opacity:0;transform:scale(.1) rotate(-25deg)}70%{opacity:1;transform:scale(1.14) rotate(4deg)}}@keyframes srxSpiral{from{opacity:0;transform:rotate(-200deg) scale(.1)}}
  @keyframes srxLamps{50%{opacity:.32}}@keyframes srxWave{from{transform:translateX(-12%) skewX(-14deg) scaleY(.8)}to{transform:translateX(12%) skewX(14deg) scaleY(1.2)}}@keyframes srxFlame{to{transform:scaleY(1.4) translateX(3vw)}}@keyframes srxTiles{to{transform:translateX(4em)}}@keyframes srxSwell{to{transform:translateX(20vw)}}@keyframes srxOrbit{from{transform:rotate(-12deg)}to{transform:rotate(348deg)}}
  @keyframes srxAcross{from{translate:0 0}to{translate:210vw 0}}@keyframes srxIris{0%{scale:0;opacity:.95}60%{opacity:.8}100%{scale:12;opacity:0}}@keyframes srxUp{from{translate:0 0}to{translate:0 -200vh}}@keyframes srxScan{from{translate:0 0}to{translate:0 108vh}}@keyframes srxDoor{0%{scale:0 1}45%,55%{scale:1 1}100%{scale:0 1}}@keyframes srxBurst{0%{scale:0;opacity:1}65%{opacity:1}100%{scale:11;opacity:0}}@keyframes srxVortex{0%{scale:0;rotate:0deg;opacity:1}70%{opacity:.9}100%{scale:9;rotate:420deg;opacity:0}}
  .srx.still,.srx.still *,.srx.still *::before,.srx.still *::after{animation:none!important}.srx.still .srx-seg.now i{width:100%}.srx.still .srx-chart .line{stroke-dasharray:none}.srx.still .srx-chart .comet,.srx.still .srx-ghost,.srx.still .srx-wipe,.srx.still .srx-emblem>i,.srx.still .srx-num::after{display:none}.srx.still .srx-ticker>div{flex-wrap:wrap}
  .srx-open{display:inline-block;margin:0 6px 6px 0}`;

  // ---------- particles: one canvas, running only while the recap is open and animated ----------
  function particles(canvas) {
    const g = canvas.getContext && canvas.getContext('2d');
    if (!g) return { burst() {}, stop() {}, set() {} };
    let list = [], frame = 0, last = 0, due = 0, look = { style: 'champion', colors: ['#fff'], coins: false, party: false };
    const sprites = new Map(), r = (a, b) => a + Math.random() * (b - a), any = (a) => a[(Math.random() * a.length) | 0];
    const glow = (color) => { // a soft dot, drawn once per colour
      let s = sprites.get(color);
      if (!s) { s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d'), f = x.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(0.22, color); f.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = f; x.fillRect(0, 0, 64, 64); sprites.set(color, s); }
      return s;
    };
    const add = (p) => { if (list.length < 420) list.push(Object.assign({ vx: 0, vy: 0, g: 0, a: r(0, 6.3), va: 0, age: 0, life: 9, size: 8, color: any(look.colors) }, p)); };
    function ambient(w, hgt) {
      const u = hgt / 720;
      if (look.style === 'champion') { for (let i = 0; i < (look.party ? 3 : 1); i++) add({ kind: 'paper', x: r(0, w), y: -20, vx: r(-30, 30) * u, vy: r(80, 190) * u, va: r(-7, 7), size: r(7, 15) * u, life: 11 }); add({ kind: 'glow', x: r(0, w), y: hgt + 10, vx: r(-14, 14), vy: r(-120, -45) * u, size: r(7, 22) * u, life: r(3, 6) }); }
      if (look.style === 'broadcast') { add({ kind: 'streak', x: -300, y: r(0, hgt), vx: r(900, 2100) * u, size: r(90, 320) * u, life: 2.6 }); add({ kind: 'glow', x: r(0, w), y: r(0, hgt), vx: r(30, 90) * u, size: r(4, 12) * u, life: r(2, 4) }); }
      if (look.style === 'neon') { for (let i = 0; i < 3; i++) { const a = r(0, 6.3), v = r(60, 220) * u; add({ kind: 'warp', x: w / 2 + Math.cos(a) * 60, y: hgt * 0.46 + Math.sin(a) * 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: r(1.5, 3.5) * u, life: 4 }); } add({ kind: 'glow', x: r(0, w), y: hgt + 10, vy: r(-90, -35) * u, size: r(8, 26) * u, life: r(3, 6) }); }
      const own = (MOTION[look.style] || {}).tick; if (own) own(add, r, w, hgt, u);
      if (look.coins) for (let i = 0; i < 2; i++) add({ kind: 'coin', x: r(0, w), y: -30, vy: r(200, 420) * u, g: 160 * u, va: r(4, 11), size: r(9, 20) * u, life: 5 });
    }
    function tick(now) {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - (last || now)) / 1000), k = Math.min(1.5, window.devicePixelRatio || 1), w = canvas.clientWidth, hgt = canvas.clientHeight;
      last = now;
      if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(hgt * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(hgt * k); }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, hgt);
      due += dt; while (due > 0.06) { due -= 0.06; ambient(w, hgt); }
      list = list.filter((p) => { p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; return p.age < p.life && p.y < hgt + 60 && p.x < w + 400; });
      for (const p of list) {
        const fade = Math.min(1, p.age * 4, (p.life - p.age) * 1.6);
        g.globalAlpha = Math.max(0, fade); g.globalCompositeOperation = p.kind === 'paper' || p.kind === 'coin' ? 'source-over' : 'lighter';
        if (p.kind === 'glow' || p.kind === 'spark') { const s = p.kind === 'spark' ? p.size * (1 - p.age / p.life) * 1.6 : p.size; g.globalAlpha *= p.kind === 'glow' ? 0.55 : 1; g.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2); }
        else if (p.kind === 'paper') { g.save(); g.translate(p.x + Math.sin(p.a) * 9, p.y); g.rotate(p.a * 0.6); g.scale(1, Math.abs(Math.cos(p.a)) * 0.85 + 0.15); g.fillStyle = p.color; g.fillRect(-p.size / 2, -p.size * 0.8, p.size, p.size * 1.6); g.restore(); }
        else if (p.kind === 'coin') { g.save(); g.translate(p.x, p.y); g.scale(Math.abs(Math.cos(p.a)) + 0.08, 1); g.beginPath(); g.arc(0, 0, p.size, 0, 6.3); g.fillStyle = '#ffc533'; g.fill(); g.lineWidth = p.size * 0.18; g.strokeStyle = '#fff0b0'; g.stroke(); g.fillStyle = '#9a5f00'; g.fillRect(-p.size * 0.12, -p.size * 0.5, p.size * 0.24, p.size); g.restore(); }
        else if (p.kind === 'square') { g.globalAlpha *= 0.75; g.fillStyle = p.color; g.fillRect(p.x, Math.round(p.y / 12) * 12, p.size, p.size); }
        else if (p.kind === 'bubble') { g.globalAlpha *= 0.7; g.strokeStyle = p.color; g.lineWidth = 1.6; g.beginPath(); g.arc(p.x + Math.sin(p.age * 3 + p.a) * 7, p.y, p.size, 0, 6.3); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x + Math.sin(p.age * 3 + p.a) * 7 - p.size * 0.35, p.y - p.size * 0.35, p.size * 0.18, 0, 6.3); g.fill(); }
        else if (p.kind === 'cross') { g.strokeStyle = p.color; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x - p.size, p.y); g.lineTo(p.x + p.size, p.y); g.moveTo(p.x, p.y - p.size); g.lineTo(p.x, p.y + p.size); g.stroke(); }
        else if (p.kind === 'twinkle' || p.kind === 'star') { const q = p.kind === 'star' ? 0.45 : 0.16, n = p.kind === 'star' ? 10 : 8, s2 = p.size * Math.sin(Math.PI * Math.min(1, p.age / p.life)); g.fillStyle = p.color; g.beginPath(); for (let i = 0; i < n; i++) { const a = p.a * (p.kind === 'star' ? 1 : 0) + (i * 2 * Math.PI) / n, d = i % 2 ? s2 * q : s2; g[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); } g.closePath(); g.fill(); }
        else { const tail = p.kind === 'streak' ? p.size : Math.min(70, p.age * 46), m = Math.hypot(p.vx, p.vy) || 1, f = g.createLinearGradient(p.x, p.y, p.x - (p.vx / m) * tail, p.y - (p.vy / m) * tail); f.addColorStop(0, p.color); f.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = f; g.globalAlpha *= p.kind === 'streak' ? 0.45 : 0.9; g.lineWidth = p.kind === 'streak' ? 2.5 : p.size; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (p.vx / m) * tail, p.y - (p.vy / m) * tail); g.stroke(); }
      }
      g.globalAlpha = 1;
    }
    frame = requestAnimationFrame(tick);
    return {
      set(next) { look = Object.assign({ coins: false, party: false }, next); },
      burst(x, y, n, power) { for (let i = 0; i < n; i++) { const a = r(0, 6.3), v = r(60, power || 420); add({ kind: i % 4 ? 'spark' : 'paper', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, g: 380, va: r(-12, 12), size: i % 4 ? r(6, 15) : r(6, 11), life: r(0.7, 1.7) }); } },
      stop() { cancelAnimationFrame(frame); list = []; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); }
    };
  }

  // ---------- the player on screen ----------
  const KEY = 'btier-recap-still';
  let el = null, state = null, timer = 0, fx = null, cues = [];
  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  // first club colour of that brightness (0-1): white or near black make poor accents
  const shade = (colors, from, to) => (colors || []).find((x) => { const m = /^#?([0-9a-f]{6})$/i.exec(x || ''); if (!m) return false; const n = parseInt(m[1], 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l >= from && l <= to; });
  const later = (ms, fn) => cues.push(setTimeout(() => { if (el) fn(); }, ms));
  const hush = () => { cues.forEach(clearTimeout); cues = []; };
  const spark = (node, n, power) => { if (!fx || !node || !node.isConnected) return; const b = node.getBoundingClientRect(); fx.burst(b.left + b.width / 2, b.top + b.height / 2, n, power); };

  function countUp(node, i) {
    const to = Number(node.dataset.n), as = (v) => (node.dataset.money ? money(v) : v + (node.dataset.suffix || ''));
    if (state.still || !to) return;
    node.textContent = as(0);
    later(650 + i * 90, () => {
      const t0 = Date.now(), tick = () => {
        if (!node.isConnected) return;
        const k = Math.min(1, (Date.now() - t0) / 1400); node.textContent = as(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) return later(30, tick);
        const box = node.closest('.srx-num,.srx-money');
        if (box) { box.classList.add('pop'); spark(node, 16, 260); }
      };
      tick();
    });
  }
  function letters(node) { // headings arrive letter by letter; the words stay whole when the line breaks
    const text = node.textContent; let c = 0;
    node.setAttribute('aria-label', text); node.classList.remove('a');
    node.innerHTML = text.split(' ').map((word) => '<span class="srx-word" aria-hidden="true">' + Array.from(word).map((ch) => '<span class="srx-ch" style="--c:' + c++ + '">' + h(ch) + '</span>').join('') + '</span>').join(' ');
  }
  // what each slide does besides coming in
  function perform(id) {
    const all = (s) => Array.from(el.querySelectorAll(s)), one = (s) => el.querySelector(s);
    const boom = () => { const f = one('.srx-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };
    const fireworks = (n, from) => { for (let i = 0; i < n; i++) later(from + i * 420, () => fx.burst(el.clientWidth * (0.12 + Math.random() * 0.76), el.clientHeight * (0.14 + Math.random() * 0.4), 46, 460)); };
    if (id === 'intro') { later(500, () => spark(one('.srx-emblem'), 50)); later(1500, () => spark(one('.srx-plate'), 40)); if (state.data.titles.length) fireworks(4, 1800); }
    if (id === 'trophies') all('.srx-cup').forEach((c, i) => later(900 + (i + 2) * 100, () => spark(c, 34, 330)));
    if (id === 'results') all('.srx-list li.top').forEach((li) => later(900 + Number(li.style.getPropertyValue('--i')) * 100, () => spark(li.querySelector('b'), 18, 240)));
    if (id === 'biggest') later(1100, () => { boom(); spark(one('.srx-vs strong'), 90, 620); const s = one('.srx-stage'); s.classList.add('shake'); });
    if (id === 'rival') later(1100, () => spark(one('.srx-h2h'), 36, 320));
    if (id === 'squad') later(1200, () => spark(one('.srx-card.star'), 44, 340));
    if (id === 'world' && state.data.world && state.data.world.id === state.data.team.id) fireworks(6, 700);
    if (id === 'summary') { later(700, boom); fireworks(state.data.titles.length ? 9 : 3, 800); }
  }

  function schedule() { // state.left: what is left of this slide, so Pause and Play keep step with the progress bar
    clearTimeout(timer); state.since = Date.now();
    if (state.playing && state.at < state.slides.length - 1) timer = setTimeout(() => go(state.at + 1), state.left);
  }
  function draw() {
    const { slides: list, at, data } = state, slide = list[at], end = at === list.length - 1, $ = (s) => el.querySelector(s);
    const held = el.contains(document.activeElement) && document.activeElement.dataset.srx; // a used button keeps the focus
    hush();
    el.className = 'srx srx-' + state.style + (state.still ? ' still' : '') + (state.playing ? '' : ' paused');
    el.style.cssText = [['--club', 0.5, 0.9], ['--deep', 0.18, 0.5]].map(([name, from, to]) => { const c = shade(data.team.colors, from, to); return c ? name + ':' + c : ''; }).filter(Boolean).join(';');
    const b = (act, label, off, cls) => '<button type="button" class="srx-b' + (cls ? ' ' + cls : '') + '" data-srx="' + act + '"' + (off ? ' disabled' : '') + '>' + h(T(label)) + '</button>';
    $('.srx-top').innerHTML = list.map((s, i) => '<button type="button" class="srx-seg' + (i < at ? ' done' : i === at ? ' now' : '') + '" data-srx="to" data-i="' + i + '" aria-label="' + h(T('Slide {n}', { n: i + 1 })) + '"><i></i></button>').join('');
    $('.srx-tools').innerHTML = b('play', state.playing ? 'Pause' : 'Play', end) + b('still', state.still ? 'Animations: off' : 'Animations: on') + b('close', 'Close');
    $('.srx-ghost').textContent = slide.ghost;
    const stage = $('.srx-stage');
    stage.classList.remove('shake'); stage.scrollTop = 0;
    stage.innerHTML = '<div class="srx-slide" data-slide="' + slide.id + '">' + slide.body + '</div>';
    $('.srx-nav').innerHTML = b('back', 'Back', !at) + (end ? b('again', 'Watch again') + b('close', 'Done', false, 'main') : b('next', 'Next', false, 'main'));
    el.querySelectorAll('.srx-slide .a').forEach((n, i) => n.style.setProperty('--i', i));

    if (fx && state.still) { fx.stop(); fx = null; }
    if (!state.still) {
      if (!fx) fx = particles($('.srx-fx'));
      const colors = MOTION[state.style].colors;
      fx.set({ style: state.style, colors: colors.concat(shade(data.team.colors, 0.35, 0.9) || []), coins: slide.id === 'earned' && data.prize > 0, party: data.titles.length > 0 && (slide.id === 'trophies' || slide.id === 'summary') });
      stage.querySelectorAll('.srx-t,.srx-hero').forEach(letters);
      const path = stage.querySelector('animateMotion'); if (path && path.beginElement) later(600, () => path.beginElement());
      $('.srx-wipe').innerHTML = '<i></i><i></i><i></i>';
      perform(slide.id);
    } else $('.srx-wipe').innerHTML = '';
    const box = stage.firstChild, room = stage.clientHeight; // a full slide is shrunk to fit rather than scrolled (measured with the headings split)
    if (room && box.offsetHeight > room) box.style.zoom = String(Math.max(0.6, (room / box.offsetHeight) * 0.98));
    stage.querySelectorAll('[data-n]').forEach(countUp);
    ((held && el.querySelector('.srx-b[data-srx="' + held + '"]:not([disabled])')) || el).focus();
  }
  function go(i) { state.at = Math.max(0, Math.min(state.slides.length - 1, i)); state.left = SECONDS * 1000; draw(); schedule(); }
  function pause(button) { // no redraw: the slide stays as it is
    if (state.playing) state.left = Math.max(300, state.left - (Date.now() - state.since));
    state.playing = !state.playing;
    el.classList.toggle('paused', !state.playing); button.textContent = T(state.playing ? 'Pause' : 'Play');
    schedule();
  }
  function act(what, node) {
    if (what === 'close') return close();
    if (what === 'next') return go(state.at + 1);
    if (what === 'back') return go(state.at - 1);
    if (what === 'to') return go(Number(node.dataset.i));
    if (what === 'again') { state.playing = true; return go(0); }
    if (what === 'play') return pause(node);
    if (what === 'still') { state.still = !state.still; try { localStorage.setItem(KEY, state.still ? '1' : '0'); } catch (e) { /* not kept */ } }
    state.left = SECONDS * 1000; draw(); schedule();
  }
  function keys(e) {
    if (!el) return;
    e.stopPropagation(); // the game's own shortcuts stay quiet while the recap is up
    if (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && e.target !== el)) return; // buttons work as usual
    const what = e.key === 'Escape' ? 'close' : e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' ? 'next' : e.key === 'ArrowLeft' ? 'back' : null;
    if (what) { e.preventDefault(); act(what); }
  }
  function close() {
    clearTimeout(timer); hush();
    if (fx) { fx.stop(); fx = null; }
    if (!el) return;
    el.remove(); el = null; window.removeEventListener('keydown', keys, true);
    const back = state.from; if (back && back.isConnected) back.focus();
  }
  function show(rec, career) {
    close();
    const data = build(rec, career);
    if (!document.getElementById('srx-css')) { const s = document.createElement('style'); s.id = 'srx-css'; s.textContent = CSS; document.head.appendChild(s); }
    state = { data, slides: slides(data), at: 0, playing: true, still: stored(), style: styleFor(data), from: document.activeElement };
    el = document.createElement('div');
    el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Season {n} recap', { n: data.season }));
    const line = facts(data);
    el.innerHTML = '<div class="srx-bg" aria-hidden="true"><div class="srx-rays"></div><div class="srx-beam l"></div><div class="srx-beam r"></div><div class="srx-ghost"></div></div><canvas class="srx-fx" aria-hidden="true"></canvas>' +
      '<div class="srx-top"></div><div class="srx-tools"></div><div class="srx-stage"></div><div class="srx-nav"></div><div class="srx-ticker" aria-hidden="true"><div>' + line + line + '</div></div><div class="srx-flash" aria-hidden="true"></div><div class="srx-wipe" aria-hidden="true"></div>';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const button = e.target.closest('[data-srx]');
      if (button) return act(button.dataset.srx, button);
      const stage = e.target.closest('.srx-stage');
      if (stage) go(state.at + (e.clientX < stage.getBoundingClientRect().width / 4 ? -1 : 1));
    });
    document.body.appendChild(el);
    window.addEventListener('keydown', keys, true);
    go(0);
  }
  let loading = false;
  async function open(season) {
    if (loading) return;
    loading = true;
    try {
      const r = await window.hub.getSeasonHistory(season);
      if (!r || !r.ok || !r.record) throw new Error((r && r.error) || 'no record');
      show(r.record, C());
    } catch (e) {
      console.error(e);
      if (typeof showModal === 'function') showModal('<div class="modal" style="max-width:420px"><div class="modal-h">' + h(T('Season recap')) + '</div><div class="modal-b"><p>' + h(T('This season could not be loaded.')) + '</p><div class="btnrow"><button class="btn" data-action="close-modal">OK</button></div></div></div>');
    } finally { loading = false; }
  }

  window.__recap = { build, slides, headline, styleFor, show, open, close, particles };

  // ---------- where it is offered ----------
  const button = (season, cls) => '<button type="button" class="' + cls + ' srx-open" data-recap="' + Number(season) + '">&#9654; ' + h(T('Season {n} recap', { n: season })) + '</button>';
  if (typeof nextMatchCardHtml === 'function') {
    const card = nextMatchCardHtml;
    nextMatchCardHtml = function () { // eslint-disable-line no-global-assign
      const out = card.apply(this, arguments);
      return S && S.seasonComplete ? out.replace(/<button[^>]*data-action="next-season"/, (next) => button(C().season, 'btn') + next) : out;
    };
  }
  if (typeof seasonHistoryHtml === 'function') {
    const view = seasonHistoryHtml;
    seasonHistoryHtml = function () { // eslint-disable-line no-global-assign
      const out = view.apply(this, arguments);
      const season = typeof historyRecord !== 'undefined' && historyRecord && !historyLoading ? historyRecord.season : null;
      return season && (season < C().season || S.seasonComplete) ? '<div class="srx-bar">' + button(season, 'btn') + '</div>' + out : out;
    };
  }
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-recap]');
    if (b) { e.preventDefault(); e.stopPropagation(); open(Number(b.dataset.recap)); }
  }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
