'use strict';
// Runs the custom tournaments of a career's world (definitions: ct-format.js). State: state.customTournaments = { v, defs, events }.
// They live apart from state.events, so the official season, its points tables and qualification code never see them; matches are
// ordinary fixtures (ctId). A stage is played round by round: your match is a fixture you play, every other match is simulated when due.
// Slots use the game's own format, so engine/events.js helpers (resolveRef, buildGsl, slotDepth) work on them.
const F = require('./ct-format');
const { mvpFromFixtures } = require('./ux-awards');

const { BYE, records, ranked } = F;
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const addYears = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCFullYear(t.getUTCFullYear() + n); return t.toISOString().slice(0, 10); };
const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);

// ---------- stage building (pure, `ev` = the game's engine/events.js) ----------
const snake = (ids, g) => { const out = Array.from({ length: g }, () => []); ids.forEach((id, i) => { const row = Math.floor(i / g), c = i % g; out[row % 2 ? g - 1 - c : c].push(id); }); return out; };
const seedOrder = (size) => { let o = [0]; while (o.length < size) o = o.flatMap((x) => [x, o.length * 2 - 1 - x]); return o; };

function bracket(ev, cfg, n) {
  const size = F.bracketSize(n), k = Math.log2(size), double = cfg.type === 'double', A = cfg.advance;
  const rounds = !double ? k - Math.log2(A) : A === 1 ? k : Math.log2((2 * size) / A); // winners-side rounds
  const slots = [];
  let r = 0, no = 0;
  const round = (pairs, stage, side) => { const made = pairs.map(([a, b]) => { const s = { id: 'm' + (++no), r, stage, side, bestOf: cfg.bestOf, a, b }; slots.push(s); return s.id; }); r++; return made; };
  const pairUp = (ids, ref) => Array.from({ length: ids.length / 2 }, (_, i) => [ref(ids[2 * i]), ref(ids[2 * i + 1])]);
  const name = (matches, side) => (!double && A === 1 && matches === 1 ? 'final' : !double && A === 1 && matches === 2 ? 'semi' : !double && A === 1 && matches === 4 ? 'quarter' : side);
  const o = seedOrder(size);
  let up = round(Array.from({ length: size / 2 }, (_, i) => [ev.seed(o[2 * i]), ev.seed(o[2 * i + 1])]), name(size / 2, 'upper'), 'upper');
  if (!double) {
    for (let i = 1; i < rounds; i++) up = round(pairUp(up, ev.winnerOf), name(up.length / 2, 'upper'), 'upper');
  } else {
    let low = round(pairUp(up, ev.loserOf), 'lower', 'lower');
    for (let i = 2; i <= rounds; i++) {
      up = round(pairUp(up, ev.winnerOf), 'upper', 'upper');
      low = round(low.map((id, j) => [ev.winnerOf(id), ev.loserOf(up[up.length - 1 - j])]), 'lower', 'lower');
      if (i < rounds) low = round(pairUp(low, ev.winnerOf), 'lower', 'lower');
    }
    if (A === 1) round([[ev.winnerOf(up[0]), ev.winnerOf(low[0])]], 'final', 'upper');
  }
  if (A === 1) slots[slots.length - 1].bestOf = cfg.finalBestOf || cfg.bestOf;
  return slots;
}

// every pair of a group once (circle method): one round = one match for every club
function roundRobin(group, gi, bestOf) {
  const ids = group.length % 2 ? group.concat(null) : group.slice(), n = ids.length, out = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = ids[i], b = ids[n - 1 - i];
      if (a != null && b != null) out.push({ id: 'g' + gi + '-' + r + '-' + i, r, group: gi, stage: 'group', bestOf, teamA: a, teamB: b });
    }
    ids.splice(1, 0, ids.pop());
  }
  return out;
}

function buildStage(ev, cfg, seeds) {
  const st = { type: cfg.type, seeds: seeds.slice(), round: 0, slots: [] };
  if (cfg.type === 'single' || cfg.type === 'double') st.slots = bracket(ev, cfg, seeds.length);
  if (cfg.type === 'groups') { st.groups = snake(seeds, cfg.groups); st.slots = st.groups.flatMap((g, i) => roundRobin(g, i, cfg.bestOf)); }
  if (cfg.type === 'gsl') {
    st.groups = snake(seeds, seeds.length / cfg.groupSize);
    st.slots = st.groups.flatMap((g, i) => {
      const own = (cfg.groupSize === 8 ? ev.buildGsl8 : ev.buildGsl)('G' + i, cfg.bestOf);
      for (const s of own) { s.group = i; s.r = ev.slotDepth(own, s.id); for (const side of ['a', 'b']) if (s[side].seed != null) s[side === 'a' ? 'teamA' : 'teamB'] = g[s[side].seed]; }
      return own;
    });
  }
  if (cfg.type === 'swiss') st.wins = cfg.wins;
  return st;
}

// Next Swiss round: clubs with the same record meet (best v worst), without rematches while there is another way; an odd club out gets a free win.
function swissRound(st, bestOf) {
  const rec = records(st), played = new Set(st.slots.map((s) => [s.teamA, s.teamB].sort().join()));
  const free = new Set(st.slots.filter((s) => s.teamB === BYE).map((s) => s.teamA));
  const byes = (id) => (free.has(id) ? 1 : 0);
  const live = st.seeds.filter((id) => rec[id].w < st.wins && rec[id].l < st.wins)
    .sort((a, b) => rec[b].w - rec[a].w || rec[a].l - rec[b].l || st.seeds.indexOf(a) - st.seeds.indexOf(b));
  if (!live.length) return false;
  const pairs = [];
  if (live.length % 2) {
    let i = live.length - 1;
    while (i > 0 && byes(live[i])) i--;
    pairs.push([live.splice(i, 1)[0], BYE]);
  }
  const same = (a, b) => rec[a].w === rec[b].w && rec[a].l === rec[b].l;
  let steps = 0;
  const go = (rest, strict) => {
    if (!rest.length) return [];
    const a = rest[0], others = rest.slice(1);
    for (const b of others.filter((x) => same(a, x)).reverse().concat(others.filter((x) => !same(a, x)))) {
      if (strict && (played.has([a, b].sort().join()) || ++steps > 5000)) continue; // the cap: a search with no answer must not hang the game
      const tail = go(others.filter((x) => x !== b), strict);
      if (tail) return [[a, b], ...tail];
    }
    return null;
  };
  pairs.unshift(...(go(live, true) || go(live, false) || []));
  const r = st.round;
  pairs.forEach(([a, b], i) => st.slots.push({ id: 's' + r + '-' + i, r, stage: 'group', bestOf, teamA: a, teamB: b }));
  return true;
}

// every club of the stage, best first; the first `advance` go on
function stageOrder(ev, st) {
  const seed = (id) => st.seeds.indexOf(id);
  if (st.type === 'swiss') return ranked(st, st.seeds);
  if (st.type === 'groups') {
    const tables = st.groups.map((g) => ranked(st, g)), out = [];
    for (let place = 0; out.length < st.seeds.length; place++) out.push(...ranked(st, tables.map((t) => t[place]).filter((x) => x != null)));
    return out;
  }
  // brackets: the clubs still standing (won their last match), then the others by how late they went out
  const last = {};
  for (const s of st.slots) for (const id of [s.teamA, s.teamB]) if (id != null && id !== BYE && s.winner != null) if (!last[id] || s.r >= last[id].r) last[id] = s;
  const alive = (id) => !last[id] || last[id].winner === id;
  if (st.type === 'gsl') {
    const q = st.groups.map((_, i) => ev.groupQualifiers(st.slots.filter((s) => s.group === i), 'G' + i));
    const through = q[0].flatMap((_, place) => q.map((x) => x[place]));
    return through.concat(st.seeds.filter((id) => !through.includes(id)).sort((a, b) => last[b].r - last[a].r || seed(a) - seed(b)));
  }
  const lower = (id) => (last[id] && last[id].side === 'lower' ? 1 : 0);
  return st.seeds.slice().sort((a, b) => (alive(b) - alive(a)) || (alive(a) ? lower(a) - lower(b) : last[b].r - last[a].r) || seed(a) - seed(b));
}

const roundsOf = (st) => (st.type === 'swiss' ? 2 * st.wins - 1 : 1 + Math.max(0, ...st.slots.map((s) => s.r)));

// The official events of a career's first season per roster year, for the World editor's calendar: a throw-away league per year.
function officialCalendar(engine, real, years) {
  const out = {};
  for (const year of years) {
    let seed = 1; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const s = engine.generateLeague({ teamName: real.regions[0].teams[0].name, real, startDate: engine.careerStartFor(year), calendar: 'rlcs', economy: 'real' }, rnd);
    const events = new Map(); // seven regions play most of the mod's events on the same days: one line each
    for (const e of [...(s.events || []), ...((s.uxMajors || {}).events || []), ...((s.tierB || {}).cups || []), ...((s.duels || {}).events || [])]) {
      if (!e.startDate || !e.endDate) continue;
      const name = String(e.name).replace(/^(EU|NA|SAM|OCE|MENA|APAC|SSA) /, '');
      events.set(name + e.startDate, [e.startDate, e.endDate, name]);
    }
    out[year] = { start: s.currentDate, events: [...events.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
  }
  return out;
}

function install(engine, ev, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.customTournaments || !ev) return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('custom tournaments: ' + what + ' failed: ' + e.stack); return undefined; } };
  const team = (s, id) => engine.teamById(s, id);
  const player = (s, id) => engine.playerById(s, id);
  const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : '$' + n);
  const open = (s) => !!(s && s.customTournaments && s.customTournaments.events.some((e) => e.status !== 'done'));
  const mine = (s, a, b) => a === s.userTeamId || b === s.userTeamId;

  // ---------- planning ----------
  // the k-th yearly edition of a definition as an event (k = 0: the dates in the world)
  function plan(s, def, k) {
    const u = s.customTournaments;
    const stages = def.stages.map((x) => ({ ...x, start: addYears(x.start, k), end: addYears(x.end, k) }));
    u.events.push({ id: s.nextId++, defId: def.id, k, name: def.name, startDate: stages[0].start, endDate: stages[stages.length - 1].end, status: 'pending', plan: stages, at: 0, stages: [], field: [], standings: [], championId: null, awards: [] });
  }
  function start(s, defs) {
    const c = F.cleanTournaments(defs);
    if (!c.valid.length) return;
    s.customTournaments = { v: 1, defs: c.valid, events: [] };
    const soonest = addDays(s.currentDate, 2);
    for (const def of c.valid) {
      let k = 0;
      while (def.repeat && k < 60 && addYears(def.stages[0].start, k) < soonest) k++;
      if (addYears(def.stages[0].start, k) >= soonest) plan(s, def, k);
    }
  }

  // ---------- the field ----------
  const strength = (s, t) => { try { return engine.teamStrength(s, engine.autoLineup(s, t)); } catch (e) { return t.strength || 0; } };
  const eligible = (s) => s.teams.filter((t) => !t.nation && !t.national && !t.duelSide && t.region && (t.playerIds || []).length >= 3);
  const points = (s, t) => ((/_b$/.test(t.region) && s.tierB && s.tierB.ranking ? s.tierB.ranking[t.region] : s.ranking) || {})[t.id] || 0;
  // winners of official events, kept as they finish (the game replaces its own events every season)
  function logOfficial(s) {
    const u = s.customTournaments, log = u.official || (u.official = []);
    for (const list of [s.events || [], ...Object.values(s.regionEvents || {})]) for (const x of list) {
      if (x.stage !== 'done' || !F.OFFICIAL[x.kind] || !x.endDate) continue;
      const id = x.championId != null ? x.championId : ((x.standings || [])[0] || {}).teamId;
      const key = x.kind + ':' + (x.regionId || '') + ':' + x.endDate;
      if (id != null && !log.some((r) => r.key === key)) log.push({ key, kind: x.kind, teamId: id, date: x.endDate });
    }
    u.official = log.filter((r) => days(r.date, s.currentDate) < 400);
  }
  function draw(s, e, def, rand) {
    const u = s.customTournaments;
    // a tournament that feeds this one, still being played and ending before it starts, is waited for
    const feeds = def.qualify.map((q) => q.from).concat(def.circuit ? def.circuit.from : []);
    if (feeds.some((id) => u.events.some((x) => x.defId === id && x.status !== 'done' && x.endDate < e.startDate))) return;
    const ranked = eligible(s).map((t) => ({ t, p: points(s, t), v: strength(s, t) })).sort((a, b) => b.p - a.p || b.v - a.v || a.t.id - b.t.id);
    // strongest by rating here: a region's best clubs, whatever they have played so far
    const best = ranked.slice().sort((a, b) => b.v - a.v || b.p - a.p || a.t.id - b.t.id);
    const base = (t) => t.region.replace(/_b$/, ''), inRegion = (id) => (x) => !id || base(x.t) === id;
    const field = new Set(), byId = new Map(ranked.map((x) => [x.t.id, x]));
    const take = (ids, n) => { for (const id of ids) { if (n <= 0 || field.size >= def.teams) break; if (byId.has(id) && !field.has(id)) { field.add(id); n--; } } };
    // earned places first: they are not subject to the limits
    if (def.mine) take([s.userTeamId], 1);
    const before = (id) => u.events.filter((x) => x.defId === id && x.status === 'done' && !x.skipped && x.endDate < e.startDate && days(x.endDate, e.startDate) < 367).pop();
    const last = def.defending ? before(def.id) : null;
    if (last) take(last.standings.map((x) => x.teamId), def.defending);
    for (const q of def.qualify) { const from = before(q.from); if (from) take(from.standings.map((x) => x.teamId), q.places); }
    if (def.circuit) take(F.circuitTable(u.events, def.circuit.from, e.startDate).map((x) => x.teamId), def.circuit.places);
    for (const r of def.official) {
      take((u.official || []).filter((w) => w.kind === r.event && w.date < e.startDate && days(w.date, e.startDate) < 367 && byId.has(w.teamId) && inRegion(r.region)(byId.get(w.teamId)))
        .sort((a, b) => b.date.localeCompare(a.date)).map((w) => w.teamId), r.places);
    }
    // the others can be limited
    const top = new Set(best.slice(0, def.limits.skipTop).map((x) => x.t.id));
    const allowed = (x) => !top.has(x.t.id) && (def.limits.orgless === 'any' || !!x.t.orgless === (def.limits.orgless === 'only'));
    const ids = (list, region) => list.filter((x) => allowed(x) && inRegion(region)(x)).map((x) => x.t.id);
    for (const r of def.ranking) take(ids(ranked, r.region), r.places);
    for (const r of def.regions) take(ids(best, r.id), r.count);
    if (def.wildcards) {
      const draw = ids(best).filter((id) => !field.has(id));
      for (let i = draw.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [draw[i], draw[j]] = [draw[j], draw[i]]; }
      take(draw, def.wildcards);
    }
    take(ids(best), def.teams);
    if (field.size < def.teams) {
      e.status = 'done'; e.skipped = true;
      note(s, e.name + ' is called off', 'Not enough clubs fit its entry rules.');
      if (def.repeat) plan(s, def, e.k + 1);
      return;
    }
    e.field = ranked.map((x) => x.t.id).filter((id) => field.has(id));
    e.stages = [buildStage(ev, e.plan[0], e.field)];
    e.status = 'live';
    if (field.has(s.userTeamId)) note(s, e.name + ': you are in', 'Your club plays the ' + e.name + ' from ' + e.startDate + ' to ' + e.endDate + '.');
  }

  // ---------- matches ----------
  const note = (s, title, body) => { if (s.inbox) s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'news', link: 'inbox', title, body }); };
  function createFixture(s, e, slot, date) {
    const fx = { id: s.nextId++, eventId: e.id, ctId: e.id, ctStage: e.at, slotId: slot.id, stage: slot.stage, round: 0, homeId: slot.teamA, awayId: slot.teamB, date, played: false, overtime: false, userPlayed: false,
      bestOf: slot.bestOf, games: [], homeWins: 0, awayWins: 0, homeGoals: 0, awayGoals: 0, scorerIds: [], assistIds: [], mvpId: -1 };
    slot.fixtureId = fx.id; s.fixtures.push(fx);
    return fx;
  }
  function harvest(slot, fx) {
    if (!fx || !fx.played) return;
    slot.winner = fx.homeWins > fx.awayWins ? fx.homeId : fx.awayId;
    slot.gd = Math.abs(fx.homeWins - fx.awayWins);
    slot.score = [fx.homeWins, fx.awayWins]; // home = teamA; the screens keep it after the game drops the match
  }

  // plays as far as today allows
  function run(s, e, rand) {
    for (let guard = 0; guard < 200 && e.status === 'live'; guard++) {
      const cfg = e.plan[e.at], st = e.stages[e.at];
      let slots = st.slots.filter((x) => x.r === st.round);
      if (!slots.length) {
        if (st.type === 'swiss' && swissRound(st, cfg.bestOf)) slots = st.slots.filter((x) => x.r === st.round);
        else {
          st.order = stageOrder(ev, st);
          if (e.at === e.plan.length - 1) finish(s, e, rand);
          else { e.at++; e.stages.push(buildStage(ev, e.plan[e.at], st.order.slice(0, cfg.advance))); }
          continue;
        }
      }
      const planned = addDays(cfg.start, Math.min(days(cfg.start, cfg.end), Math.floor((st.round * (days(cfg.start, cfg.end) + 1)) / roundsOf(st))));
      if (planned > addDays(s.currentDate, 1)) return; // a round is put up the day before it is played
      for (const slot of slots) {
        if (slot.winner != null) continue;
        if (slot.teamA == null) slot.teamA = ev.resolveRef(st.slots, slot.a, st.seeds.concat(Array(64).fill(BYE)).slice(0, 64));
        if (slot.teamB == null) slot.teamB = ev.resolveRef(st.slots, slot.b, st.seeds.concat(Array(64).fill(BYE)).slice(0, 64));
        if (slot.teamA === BYE || slot.teamB === BYE) { slot.winner = slot.teamA === BYE ? slot.teamB : slot.teamA; continue; }
        let fx = slot.fixtureId != null ? engine.fixtureById(s, slot.fixtureId) : null;
        if (!fx) { // not put up yet, or the game dropped it at a season change
          const user = mine(s, slot.teamA, slot.teamB);
          if (!user && planned > s.currentDate) continue;
          fx = createFixture(s, e, slot, planned < s.currentDate ? s.currentDate : planned);
          if (!user) engine.simulateFixture(s, fx, rand);
        } else if (!fx.played && !mine(s, fx.homeId, fx.awayId) && fx.date <= s.currentDate) engine.simulateFixture(s, fx, rand);
        harvest(slot, fx);
      }
      if (slots.some((x) => x.winner == null)) return;
      st.round++;
    }
  }

  // ---------- the end: prizes, bonuses, awards ----------
  // morale and a lasting rating gain for one player; every player gets their own roll of a random amount
  function boost(s, p, b, rand) {
    const morale = F.roll('morale', b.morale, p.morale == null ? 70 : p.morale, rand), now = p.ratingExact == null ? p.rating : p.ratingExact, gain = F.roll('rating', b.rating, now, rand);
    if (morale) p.morale = Math.min(100, (p.morale == null ? 70 : p.morale) + morale);
    if (gain) { const next = Math.min(Math.max(99, now), Math.round((now + gain) * 100) / 100); p.ratingExact = next; p.rating = Math.floor(next + 1e-9); }
  }
  // season points count for the season's ranking and for the split the next official event belongs to (Major race)
  function bankPoints(s, e, t, n) {
    if (/_b$/.test(t.region) && s.tierB && s.tierB.ranking) { const r = s.tierB.ranking[t.region] || (s.tierB.ranking[t.region] = {}); r[t.id] = (r[t.id] || 0) + n; return; }
    s.ranking = s.ranking || {}; s.ranking[t.id] = (s.ranking[t.id] || 0) + n;
    const next = (s.events || []).filter((x) => x.split != null && x.endDate >= e.endDate).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))[0];
    if (next) { s.splitRanking = s.splitRanking || {}; const r = s.splitRanking[next.split] || (s.splitRanking[next.split] = {}); r[t.id] = (r[t.id] || 0) + n; }
  }
  // what every player did in these matches
  function statsOf(fixtures) {
    const all = new Map();
    const row = (id, teamId) => { let r = all.get(id); if (!r) all.set(id, (r = { id, teamId, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, mvps: 0 })); return r; };
    for (const f of fixtures) {
      for (const g of f.games || []) for (const [lines, teamId] of [[g.homeLines, f.homeId], [g.awayLines, f.awayId]]) for (const l of lines || []) {
        const r = row(l.id, teamId); r.goals += l.goals || 0; r.assists += l.assists || 0; r.saves += l.saves || 0; r.shots += l.shots || 0; r.score += l.points || 0;
      }
      if (f.mvpId >= 0 && all.has(f.mvpId)) all.get(f.mvpId).mvps++;
    }
    for (const r of all.values()) r.involvement = r.goals + r.assists;
    return [...all.values()];
  }
  // the winner of one award: { playerId, teamId, value } for a player, { teamId, value } for a club
  function pickAward(s, e, a, fixtures) {
    const place = new Map(e.standings.map((x) => [x.teamId, x.placement]));
    const top = (rows, value) => rows.map((r) => ({ r, v: value(r) })).filter((x) => x.v > 0)
      .sort((x, y) => y.v - x.v || place.get(x.r.teamId) - place.get(y.r.teamId) || x.r.id - y.r.id)[0];
    if (a.type === 'underdog') { // the club that finished furthest above its seed
      const best = e.standings.map((x) => ({ teamId: x.teamId, seed: e.field.indexOf(x.teamId) + 1, gain: e.field.indexOf(x.teamId) + 1 - x.placement }))
        .filter((x) => x.gain > 0).sort((x, y) => y.gain - x.gain || y.seed - x.seed)[0];
      return best ? { teamId: best.teamId, value: best.gain } : null;
    }
    if (a.type === 'mvp' || a.type === 'finalsMvp') {
      let from = fixtures;
      if (a.type === 'finalsMvp') {
        const st = e.stages[e.stages.length - 1], final = st.type === 'groups' ? null : st.slots[st.slots.length - 1];
        from = final ? fixtures.filter((f) => f.id === final.fixtureId) : [];
      }
      const best = mvpFromFixtures((id) => player(s, id), e, from);
      return best ? { playerId: best.playerId, teamId: best.teamId } : null;
    }
    const young = a.type === 'young';
    const stat = { scorer: 'goals', assists: 'assists', saves: 'saves', custom: a.stat }[a.type];
    const rows = young ? statsOf(fixtures).filter((r) => { const p = player(s, r.id); return p && p.age <= 19; }) : statsOf(fixtures);
    const best = top(rows, young ? (r) => r.score / 100 + r.goals + 0.6 * r.assists + 0.5 * r.saves : (r) => r[stat]);
    return best ? { playerId: best.r.id, teamId: best.r.teamId, value: young ? null : best.v } : null;
  }
  function give(s, e, a, fixtures, rand) {
    const label = a.type === 'custom' ? a.name : F.AWARDS[a.type];
    const won = pickAward(s, e, a, fixtures), t = won && team(s, won.teamId), p = won && won.playerId != null ? player(s, won.playerId) : null;
    if (!t || (won.playerId != null && !p)) return;
    const wallet = p && p.id === s.userPlayerId && s.mode === 'player';
    if (a.prize) {
      if (wallet) { s.wallet = s.wallet && Number.isFinite(s.wallet.balance) ? s.wallet : { balance: 0 }; s.wallet.balance += a.prize; }
      else { t.budget += a.prize; if (t.id === s.userTeamId) ledger(s, a.prize, e.name + ' ' + label + ' reward'); }
    }
    const to = p || t;
    to.followers = (to.followers || 0) + F.roll('followers', a.followers, to.followers, rand);
    for (const q of p ? [p] : (t.playerIds || []).map((id) => player(s, id)).filter(Boolean)) boost(s, q, a, rand);
    e.awards.push({ type: a.type, label, playerId: p ? p.id : null, teamId: t.id, name: p ? p.name : t.name, value: won.value == null ? null : won.value });
    if (t.id === s.userTeamId) note(s, (p ? p.name : t.name) + ': ' + label + ' of the ' + e.name, (p ? p.name + ' of your club takes' : 'Your club takes') + ' the ' + label + ' award' + (a.prize ? ' and ' + money(a.prize) : '') + '.');
  }
  const ledger = (s, amount, why) => { try { engine.pushLedger(s, 'prize', amount, why); } catch (x) { /* optional */ } };

  function finish(s, e, rand) {
    const def = s.customTournaments.defs.find((x) => x.id === e.defId);
    const order = [];
    for (let i = e.stages.length - 1; i >= 0; i--) for (const id of e.stages[i].order) if (!order.includes(id)) order.push(id);
    e.standings = order.map((teamId, i) => ({ teamId, placement: i + 1, prize: 0, points: 0, cpoints: F.pointsByPlace(def.rewards, i + 1) }));
    e.championId = order[0];
    e.status = 'done';
    e.awards = [];
    const fixtures = s.fixtures.filter((f) => f.ctId === e.id && f.played);
    for (const row of e.standings) {
      const b = def.rewards.find((x) => row.placement <= x.upTo), t = team(s, row.teamId);
      if (!b || !t) continue;
      row.prize = b.prize; row.points = b.points;
      t.budget += b.prize;
      if (b.prize && t.id === s.userTeamId) ledger(s, b.prize, e.name + ' prize money');
      t.followers = (t.followers || 0) + F.roll('followers', b.followers, t.followers, rand);
      if (b.points) bankPoints(s, e, t, b.points);
      if (b.morale || b.rating) for (const id of t.playerIds || []) { const p = player(s, id); if (p) boost(s, p, b, rand); }
    }
    for (const a of def.awards) give(s, e, a, fixtures, rand);
    for (const f of s.fixtures) if (f.ctId === e.id && !mine(s, f.homeId, f.awayId)) { f.games = []; f.scorerIds = []; f.assistIds = []; f.compact = true; }
    const champ = team(s, e.championId), me = e.standings.find((x) => x.teamId === s.userTeamId);
    if (champ) {
      const head = champ.name + ' win the ' + e.name;
      safe('news', () => { if (typeof engine.pushNews === 'function') engine.pushNews(s, () => 0.5, { category: 'result', teamId: champ.id, data: { kind: 'title', points: 0 }, headline: head, body: champ.name + ' take the ' + e.name + '.' }); });
      note(s, head, champ.name + ' take the ' + e.name + (me ? '. Your club finished #' + me.placement + (me.prize ? ' (' + money(me.prize) + ')' : '') + '.' : '.'));
    }
    if (def.repeat) plan(s, def, e.k + 1);
  }

  function step(s, rand) {
    const u = s && s.customTournaments;
    if (!u) return;
    if (u.defs.some((d) => !d.awards)) u.defs = F.cleanTournaments(u.defs).tournaments; // a career from before the award list
    safe('official winners', () => logOfficial(s));
    for (const e of u.events.slice()) {
      if (e.status === 'pending' && addDays(e.startDate, -2) <= s.currentDate) draw(s, e, u.defs.find((x) => x.id === e.defId), rand || Math.random);
      if (e.status === 'live') run(s, e, rand || Math.random);
    }
    // finished editions stay as history, without their matches; only the last 3 of each tournament
    for (const e of u.events) if (e.status === 'done') e.stages = e.k >= Math.max(...u.events.filter((x) => x.defId === e.defId).map((x) => x.k)) - 1 ? e.stages : [];
    u.events = u.events.filter((e) => e.status !== 'done' || u.events.filter((x) => x.defId === e.defId && x.k > e.k).length < 4);
  }

  // ---------- hooks ----------
  const gen = engine.generateLeague;
  engine.generateLeague = function generateLeagueWithCustom(config) {
    const s = gen.apply(this, arguments);
    safe('start', () => { if (config && config.real && config.real.customTournaments) start(s, config.real.customTournaments); });
    return s;
  };
  const advance = engine.advance;
  if (typeof advance === 'function') engine.advance = function advanceWithCustom(s, rand, mode) {
    if (!open(s)) return advance.apply(this, arguments);
    safe('step', () => step(s, rand));
    // the game's "next" can pass many days in one call; our rounds have to be looked at every day
    let r = { stopped: 'day' };
    for (let i = 0; i < (mode === 'next' ? 200 : 1) && r.stopped === 'day'; i++) {
      r = advance.call(this, s, rand, 'day');
      safe('step', () => step(s, rand));
    }
    return r;
  };
  // after your match the next series of the same tournament is handed over at once (today's or tomorrow's)
  const next = engine.nextUserSeries;
  if (typeof next === 'function') engine.nextUserSeries = function nextUserSeriesWithCustom(s, rand, fixtureId) {
    const fx = s && s.customTournaments && s.fixtures ? engine.fixtureById(s, fixtureId) : null;
    if (!fx || fx.ctId == null) return next.apply(this, arguments);
    const found = safe('next series', () => {
      for (let i = 0; i < 3; i++) {
        step(s, rand);
        const f = s.fixtures.find((x) => !x.played && x.ctId === fx.ctId && mine(s, x.homeId, x.awayId) && x.date <= addDays(s.currentDate, 1));
        if (!f) return null;
        if (f.date <= s.currentDate) return f;
        const r = engine.advance(s, rand, 'day');
        if (r.stopped === 'matchday') { const m = engine.fixtureById(s, r.fixtureId); return m && m.ctId === fx.ctId ? m : null; }
        if (r.stopped !== 'day') return null;
      }
      return null;
    });
    return found || null;
  };

  const api = { step, start };
  engine.customTournaments = api;
  log('custom tournaments installed');
  return api;
}

module.exports = { install, officialCalendar, buildStage, swissRound, stageOrder, BYE };
