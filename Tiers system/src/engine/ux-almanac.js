'use strict';
// Season Almanac (FEATURES_PLAN.md section 2): one small record of every finished season in state.uxAlmanac, with the names of
// the time, so the world's history survives renamed clubs and the dropped per-game detail of old seasons. The page
// (ui/ux-almanac-ui.js) injects this file as window.__almanacRules: it draws the season in progress and answers the queries.
//   state.uxAlmanac = { v, seasons: [record], moves: { season: [[player, from, to, fee, date]] }, seen: newest news id read }
//   record = { season, userRegion, regions: {id: short}, events: [{ k, name, r (region, '' international), d, champ, second, roster, top }],
//              tables: {region: [[id, name, points]]}, scorers: {goals|assists|saves|mvps: [[player id, name, club, value]]}, moves }
//   champ = { id, name, region }; roster = [[player id, name]] of the champions; top = [[club id, name, placing]]
const EVENTS = ['open', 'major', 'worlds', 'lcq', 'kickoff', 'ewc', 'challenger', 'finals'];
const WORLD = ['major', 'worlds', 'kickoff', 'ewc'];
const STATS = ['goals', 'assists', 'saves', 'mvps'];
const MOVES = 10;

const finished = (e) => !!e && e.championId != null && e.championId >= 0 && !e.cancelled && (e.stage == null ? e.status == null || e.status === 'done' : e.stage === 'done');

// rec: a season of the game's history (or the season in progress in the same shape); mod: events of the mod's own kept for it
function seasonRecord(rec, mod, moves) {
  const teams = new Map((rec.teams || []).map((t) => [t.id, t]));
  const players = new Map((rec.players || []).map((p) => [p.id, p]));
  const name = (id) => (teams.get(id) || {}).name || '?';
  const events = [];
  const add = (e, k, region) => {
    if (!finished(e)) return;
    const rows = (e.standings || []).filter((x) => x.placement).sort((a, b) => a.placement - b.placement);
    const champ = teams.get(e.championId) || {};
    const second = rows.find((x) => x.teamId !== e.championId);
    events.push({ k, name: e.name, r: region, d: e.endDate || e.startDate || '',
      champ: { id: e.championId, name: name(e.championId), region: champ.region || region },
      second: second ? name(second.teamId) : null,
      roster: (champ.playerIds || []).filter((id) => players.has(id)).map((id) => [id, players.get(id).name]),
      top: rows.slice(0, region ? 4 : 8).map((x) => [x.teamId, name(x.teamId), x.placement]) });
  };
  for (const e of rec.events || []) {
    if (e.mode === 1 || e.mode === 2) add(e, e.kind + e.mode + 'v' + e.mode, '');
    else if (EVENTS.includes(e.kind)) add(e, e.kind, e.international || WORLD.includes(e.kind) ? '' : rec.userRegion);
  }
  for (const [region, list] of Object.entries(rec.regionEvents || {})) for (const e of list || []) if (EVENTS.includes(e.kind)) add(e, e.kind, region);
  for (const e of mod || []) {
    if (e.defId != null) add(e, 'custom', '');
    else if (!e.swiss && (e.kind === 'kickoff' || e.kind === 'ewc')) add(e, e.kind, '');
    else if (!e.swiss && e.kind === 'challenger') add(e, e.winter ? 'winter' : 'challenger', e.region);
  }
  events.sort((a, b) => String(a.d).localeCompare(String(b.d)));
  const tables = {};
  for (const [id, pts] of Object.entries(rec.ranking || {})) {
    const t = teams.get(Number(id));
    if (t && t.region && !t.nation && pts > 0) (tables[t.region] || (tables[t.region] = [])).push([t.id, t.name, pts]);
  }
  for (const k of Object.keys(tables)) tables[k] = tables[k].sort((a, b) => b[2] - a[2] || a[0] - b[0]).slice(0, 16);
  const scorers = {};
  for (const key of STATS) {
    scorers[key] = [...players.values()].filter((p) => p.season && p.season[key] > 0).sort((a, b) => b.season[key] - a.season[key] || a.id - b.id).slice(0, 5)
      .map((p) => [p.id, p.name, p.teamId >= 0 ? name(p.teamId) : '', p.season[key]]);
  }
  return { season: rec.season, userRegion: rec.userRegion, regions: Object.fromEntries((rec.regions || []).map((r) => [r.id, r.name])), events, tables, scorers, moves: moves || [] };
}

const majorsOf = (state, season) => ((state.uxMajors && state.uxMajors.events) || []).filter((e) => e.season === season);
// custom tournaments carry no season number: the ones that ended after the season before and by the end of this one
function customOf(state, h) {
  const prev = (state.seasonHistory || []).find((x) => x.season === h.season - 1);
  return ((state.customTournaments && state.customTournaments.events) || []).filter((e) => e.endDate && e.endDate <= h.endDate && (!prev || e.endDate > prev.endDate));
}

// ---------- queries (records: oldest season first) ----------
const byName = (a, b) => String(a.name).localeCompare(String(b.name));
const COUNTS = ['worlds', 'major', 'ewc', 'open'];
const rank = (a, b) => { for (const k of COUNTS) if ((b.n[k] || 0) !== (a.n[k] || 0)) return (b.n[k] || 0) - (a.n[k] || 0); return b.wins.length - a.wins.length || byName(a, b); };
function winners(records, who) {
  const found = new Map();
  for (const rec of records) for (const e of rec.events) for (const [id, name, region] of who(e)) {
    const x = found.get(id) || { id, name, region, n: {}, wins: [] };
    x.name = name; x.region = region; // the newest name wins
    x.n[e.k] = (x.n[e.k] || 0) + 1;
    x.wins.push({ season: rec.season, k: e.k, event: e.name, r: e.r, club: e.champ.name });
    found.set(id, x);
  }
  return [...found.values()].sort(rank);
}
const SIDE = /\dv\d$/; // 1v1 / 2v2 side events are won by their players, not by a club
const clubs = (records) => winners(records, (e) => (SIDE.test(e.k) ? [] : [[e.champ.id, e.champ.name, e.champ.region]]));
const people = (records) => winners(records, (e) => e.roster.map(([id, name]) => [id, name, e.champ.region]));

// longest run of Opens in a row won by the same club, per region
function streaks(records) {
  const opens = {};
  for (const rec of records) for (const e of rec.events) if (e.k === 'open') (opens[e.r] || (opens[e.r] = [])).push(e);
  const out = {};
  for (const [region, list] of Object.entries(opens)) {
    let run = 0, last = null;
    for (const e of list.sort((a, b) => String(a.d).localeCompare(String(b.d)))) {
      run = last === e.champ.id ? run + 1 : 1; last = e.champ.id;
      if (!out[region] || run > out[region].n) out[region] = { id: e.champ.id, name: e.champ.name, n: run };
    }
  }
  return out;
}
// per region: the last of its clubs to win a Major or Worlds
function lastWorldTitle(records) {
  const out = {};
  for (const rec of records) for (const e of rec.events) if (e.k === 'major' || e.k === 'worlds') out[e.champ.region] = { id: e.champ.id, name: e.champ.name, event: e.name, season: rec.season };
  return out;
}
// the best single season per statistic; fresh(season) = the records that season set against all earlier ones
function bestSeasons(records) {
  const best = {}, fresh = {};
  for (const rec of records) for (const key of STATS) {
    const top = (rec.scorers[key] || [])[0];
    if (!top || (best[key] && top[3] <= best[key].value)) continue;
    if (best[key]) (fresh[rec.season] || (fresh[rec.season] = [])).push(key);
    best[key] = { season: rec.season, id: top[0], name: top[1], club: top[2], value: top[3] };
  }
  return { best, fresh };
}

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxAlmanac || typeof engine.advance !== 'function') return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('ux-almanac: ' + what + ' failed: ' + e.stack); return undefined; } };
  const data = (s) => s.uxAlmanac || (s.uxAlmanac = { v: 1, seasons: [], moves: {}, seen: 0 });
  // the game keeps only the newest 90 news items, so the season's biggest transfers are noted as they happen
  function note(s) {
    const a = data(s);
    let newest = a.seen;
    for (const n of s.news || []) {
      if (!(n.id > a.seen)) continue;
      newest = Math.max(newest, n.id);
      const fee = n.category === 'transfer' && n.data && n.data.fee;
      const p = fee > 0 && engine.playerById(s, n.playerId);
      if (!p) continue;
      const club = (id) => (engine.teamById(s, id) || {}).name || '';
      const list = a.moves[s.season] || (a.moves[s.season] = []);
      list.push([p.name, club(n.fromTeamId), club(n.teamId), fee, n.date]);
      list.sort((x, y) => y[3] - x[3]).splice(MOVES);
    }
    a.seen = newest;
  }
  function write(s, h, mod) {
    const a = data(s);
    if (a.seasons.some((x) => x.season === h.season)) return;
    a.seasons.push(seasonRecord(h, mod, a.moves[h.season]));
    a.seasons.sort((x, y) => x.season - y.season);
    delete a.moves[h.season];
  }
  // seasons already played when the Almanac arrives are filled from what the save still holds
  function fill(s) {
    const have = new Set(data(s).seasons.map((x) => x.season));
    for (const h of s.seasonHistory || []) if (h.season < s.season && !have.has(h.season)) write(s, h, majorsOf(s, h.season).concat(customOf(s, h)));
  }
  const advance = engine.advance;
  engine.advance = function advanceWithAlmanac(s) {
    const r = advance.apply(this, arguments);
    if (s) { safe('transfers', () => note(s)); safe('past seasons', () => fill(s)); }
    return r;
  };
  const next = engine.startNextSeason;
  if (typeof next === 'function') engine.startNextSeason = function startNextSeasonWithAlmanac(s) {
    const season = s && s.season;
    // the mod's events are read before the rollover may drop them; the game archives the season during it
    const majors = s ? safe('events', () => { note(s); return majorsOf(s, season); }) : null;
    const r = next.apply(this, arguments);
    if (majors && s.season !== season) safe('season record', () => {
      const h = (s.seasonHistory || []).find((x) => x.season === season);
      if (h) write(s, h, majors.concat(customOf(s, h)));
      fill(s);
    });
    return r;
  };
  engine.uxAlmanac = { fill, note };
  log('ux-almanac installed');
  return engine.uxAlmanac;
}

module.exports = { install, seasonRecord, majorsOf, clubs, people, streaks, lastWorldTitle, bestSeasons, STATS };
