'use strict';
// Custom tournaments: the definition stored in a World-editor world (world.tournaments), its validation, and keeping it through the game's
// own checkWorld / applyWorld (so the game's world export and import carry it). No requires: the editor page can load this file too.
//
// { id: 't1', name, teams: 2..64, repeat: bool,
//   Who plays, in this order (a club is taken once); places still free go to the strongest clubs the limits allow:
//   mine: bool                                the user's club always plays
//   defending: n                              the top n of this tournament's last edition (yearly tournaments)
//   qualify: [{ from: 't2', places }]         top places of an earlier tournament of this world
//   circuit: null | { from: ['t2'], places }  best on circuit points summed over earlier tournaments
//   official: [{ event: open|major|worlds, region: ''|'eu', places }]  winners of official events of the past year
//   ranking: [{ region: ''|'eu', places }]    most official season points
//   regions: [{ id: 'eu', count }]            strongest clubs of a region
//   wildcards: n                              drawn at random
//   limits: { skipTop: n, orgless: any|only|none }   for the ranking, region, wildcard and free places
//   stages: [{ type, bestOf, finalBestOf, start, end, advance, groups (groups), groupSize 4|8 (gsl), wins (swiss) }]
//   rewards: [{ upTo, prize, points, cpoints, followers, morale, rating }]   per club, by final placement
//   awards: [{ type, name, stat, prize, followers, morale, rating }] }
// followers / morale / rating are an amount: 300, { pct: 5 } (of what they have now) or { v: 300, spread: 200 } (random 100..500).
const TYPES = ['single', 'double', 'groups', 'gsl', 'swiss'];
const MAX = { tournaments: 30, stages: 8, rewards: 16, rules: 12, awards: 12, teams: 64, groupTeams: 20, days: 60, name: 40 };
const CAPS = { prize: 1e9, points: 5000, cpoints: 1000, followers: 1e7, morale: 50, rating: 3 };
const PCT = { followers: 100, morale: 100, rating: 10 }; // highest percentage of each
const AWARDS = { mvp: 'Tournament MVP', finalsMvp: 'Finals MVP', scorer: 'Top scorer', assists: 'Most assists', saves: 'Most saves', young: 'Best young player', underdog: 'Underdog club', custom: 'Your own award' };
const STATS = { goals: 'Goals', assists: 'Assists', saves: 'Saves', shots: 'Shots', involvement: 'Goals and assists', score: 'Match score', mvps: 'Match MVPs' };
const OFFICIAL = { open: 'Opens', major: 'Majors', worlds: 'World Championship' };
// circuit points by place for a tournament that sets none of its own: clubs that went out together get the same
const CIRCUIT = [[1, 25], [2, 18], [4, 12], [8, 6], [16, 2], [64, 1]];
const circuitPoints = (place) => CIRCUIT.find((b) => place <= b[0])[1];
// what a place of this tournament is worth: its own numbers as soon as one place sets any
const pointsByPlace = (rewards, place) => (rewards.some((r) => r.cpoints) ? (rewards.slice().sort((a, b) => a.upTo - b.upTo).find((r) => place <= r.upTo) || {}).cpoints || 0 : circuitPoints(place));
// "Europe and North America most, then MENA, then the rest"
const REGION_WEIGHT = { eu: 6, na: 6, mena: 4, sam: 2, oce: 1.5, apac: 1.5, ssa: 1 };
const STYLES = { heavy: [100, 40, 18, 8, 4, 2, 1], balanced: [100, 60, 38, 22, 13, 8, 5], flat: [100, 80, 65, 50, 40, 32, 25] }; // per club, band by band

const BYE = -1; // an empty bracket place: the other side goes through without playing
// wins, losses and game difference of every club from the matches of a stage played so far
function records(stage) {
  const rec = {};
  for (const id of stage.seeds) rec[id] = { w: 0, l: 0, gd: 0 };
  for (const s of stage.slots) {
    if (s.winner == null || s.winner === BYE) continue;
    const loser = s.winner === s.teamA ? s.teamB : s.teamA, margin = s.gd || 0;
    rec[s.winner].w++; rec[s.winner].gd += margin;
    if (rec[loser]) { rec[loser].l++; rec[loser].gd -= margin; }
  }
  return rec;
}
// clubs by record, then seed
function ranked(stage, ids) {
  const rec = records(stage), seed = (id) => stage.seeds.indexOf(id);
  return ids.slice().sort((a, b) => rec[b].w - rec[a].w || rec[a].l - rec[b].l || rec[b].gd - rec[a].gd || seed(a) - seed(b));
}

const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return v === null || v === '' || !Number.isFinite(n) ? d : Math.max(lo, Math.min(hi, n)); };
const list = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, n) : []);
const text = (v) => (typeof v === 'string' ? v.replace(/[<>"\\`;\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX.name) : '');
const region = (v) => (typeof v === 'string' && /^[a-z]{1,12}$/.test(v) ? v : '');
const date = (v) => { if (typeof v !== 'string' || !/^20[2-6]\d-\d{2}-\d{2}$/.test(v)) return null; const t = new Date(v + 'T12:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === v ? v : null; };
const span = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000) + 1;
const isPow2 = (n) => n > 0 && (n & (n - 1)) === 0;
const bracketSize = (n) => { let s = 2; while (s < n) s *= 2; return s; };

// How many clubs can go on from a stage of `n` clubs. 1 = the stage can be the last one (it crowns the champion).
function advances(stage, n) {
  const t = stage.type;
  if (t === 'single') return n < 2 ? [] : [1, 2, 4, 8, 16, 32].filter((a) => a < n && a <= bracketSize(n) / 2);
  if (t === 'double') return n < 3 ? [] : [1, 2, 4, 8, 16, 32].filter((a) => a < n && a <= bracketSize(n) / 2);
  if (t === 'gsl') { const g = stage.groupSize === 8 ? 8 : 4; return n >= g && n % g === 0 ? [n / 2] : []; }
  if (t === 'swiss') return n < 4 ? [] : Array.from({ length: n - 2 }, (_, i) => i + 2);
  if (t === 'groups') {
    const g = stage.groups || 1, small = Math.floor(n / g);
    if (small < 2 || Math.ceil(n / g) > MAX.groupTeams) return [];
    const out = g === 1 ? [1] : [];
    for (let per = 1; per < small; per++) if (per * g > 1) out.push(per * g);
    return out;
  }
  return [];
}

// a number within 0..hi; ratings keep one decimal
const num = (k, v, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(hi, k === 'rating' ? Math.round(n * 10) / 10 : Math.round(n))) : 0; };
function amount(k, v) {
  if (!v || typeof v !== 'object') return num(k, v, CAPS[k]);
  if ('pct' in v) return { pct: Math.max(0, Math.min(PCT[k], Math.round(Number(v.pct) * 10) / 10 || 0)) };
  const base = num(k, v.v, CAPS[k]), spread = num(k, v.spread, CAPS[k]);
  return spread ? { v: base, spread } : base;
}
const BONUSES = ['followers', 'morale', 'rating'];
const bonus = (r) => { const o = { prize: num('prize', r.prize, CAPS.prize) }; for (const k of BONUSES) o[k] = amount(k, r[k]); return o; };
// what one club or player gets of an amount; `current` is what a percentage is taken of
function roll(k, spec, current, rand) {
  const x = !spec || typeof spec !== 'object' ? spec || 0 : 'pct' in spec ? ((current || 0) * spec.pct) / 100 : spec.v + (rand() * 2 - 1) * spec.spread;
  return Math.max(0, k === 'rating' ? Math.round(x * 10) / 10 : Math.round(x));
}
// prize money paid out in all: each band pays every club at its places
function payout(rewards, teams) {
  let prev = 0, sum = 0;
  for (const r of rewards.slice().sort((a, b) => a.upTo - b.upTo)) { sum += Math.max(0, Math.min(r.upTo, teams) - prev) * (r.prize || 0); prev = Math.max(prev, r.upTo); }
  return sum;
}
// Bands 1, 2, 3-4, 5-8 ... up to place `paid` that share exactly `total`; other bonuses of a band with the same last place are kept.
function autoPrizes(t, total, style, paid) {
  const weight = STYLES[style] || STYLES.balanced, last = Math.max(1, Math.min(paid, t.teams));
  const edges = [1, 2, 4, 8, 16, 32].filter((u) => u < last).concat(last);
  const sum = edges.reduce((a, u, i) => a + (u - (edges[i - 1] || 0)) * weight[i], 0);
  const rows = edges.map((upTo, i) => ({ points: 0, cpoints: 0, followers: 0, morale: 0, rating: 0, ...t.rewards.find((r) => r.upTo === upTo), upTo, prize: Math.floor((total * weight[i]) / sum / 50) * 50 }));
  rows[0].prize += total - payout(rows, t.teams);
  return rows;
}
// places shared over the regions by how strong they are (largest remainder)
function regionShare(places, ids) {
  const use = Object.keys(REGION_WEIGHT).filter((id) => ids.includes(id)), sum = use.reduce((a, id) => a + REGION_WEIGHT[id], 0);
  const rows = use.map((id) => { const q = (places * REGION_WEIGHT[id]) / sum; return { id, count: Math.floor(q), rest: q - Math.floor(q) }; });
  let left = places - rows.reduce((a, r) => a + r.count, 0);
  for (const r of rows.slice().sort((a, b) => b.rest - a.rest)) if (left-- > 0) r.count++;
  return rows.filter((r) => r.count > 0).map(({ id, count }) => ({ id, count }));
}
// circuit standings before `before`: the last finished edition (within a year) of each listed tournament
function circuitTable(events, from, before) {
  const table = new Map();
  for (const id of from) {
    const e = events.filter((x) => x.defId === id && x.status === 'done' && !x.skipped && x.endDate < before && Date.parse(before) - Date.parse(x.endDate) < 366 * 86400000).pop();
    for (const row of (e && e.standings) || []) {
      const r = table.get(row.teamId) || { teamId: row.teamId, points: 0, played: 0, best: 99, by: {} };
      r.points += row.cpoints || 0; r.by[id] = row.cpoints || 0; r.played++; r.best = Math.min(r.best, row.placement); table.set(row.teamId, r);
    }
  }
  return [...table.values()].sort((a, b) => b.points - a.points || a.best - b.best || a.teamId - b.teamId);
}
// the places the entry rules promise
const promised = (t) => (t.mine ? 1 : 0) + t.defending + t.wildcards + (t.circuit ? t.circuit.places : 0) + [...t.qualify, ...t.official, ...t.ranking].reduce((a, r) => a + r.places, 0) + t.regions.reduce((a, r) => a + r.count, 0);

function cleanOne(raw, i) {
  const t = {
    id: /^t\d{1,4}$/.test(raw.id) ? raw.id : 't' + (i + 1), name: text(raw.name), teams: int(raw.teams, 2, MAX.teams, 8), repeat: !!raw.repeat,
    mine: !!raw.mine, defending: raw.repeat ? int(raw.defending, 0, MAX.teams, 0) : 0,
    qualify: list(raw.qualify, MAX.rules).filter((q) => /^t\d{1,4}$/.test(q.from)).map((q) => ({ from: q.from, places: int(q.places, 1, MAX.teams, 1) })),
    circuit: raw.circuit && typeof raw.circuit === 'object' ? { from: [...new Set((Array.isArray(raw.circuit.from) ? raw.circuit.from : []).filter((x) => /^t\d{1,4}$/.test(x)))].slice(0, MAX.tournaments), places: int(raw.circuit.places, 1, MAX.teams, 4) } : null,
    official: list(raw.official, MAX.rules).map((r) => ({ event: OFFICIAL[r.event] ? r.event : 'major', region: region(r.region), places: int(r.places, 1, MAX.teams, 1) })),
    ranking: list(raw.ranking, MAX.rules).map((r) => ({ region: region(r.region), places: int(r.places, 1, MAX.teams, 1) })),
    regions: list(raw.regions, MAX.rules).filter((r) => region(r.id)).map((r) => ({ id: r.id, count: int(r.count, 1, MAX.teams, 1) })),
    wildcards: int(raw.wildcards, 0, MAX.teams, 0),
    limits: { skipTop: int(raw.limits && raw.limits.skipTop, 0, MAX.teams, 0), orgless: raw.limits && ['only', 'none'].includes(raw.limits.orgless) ? raw.limits.orgless : 'any' },
    stages: list(raw.stages, MAX.stages).map((s) => {
      const o = { type: TYPES.includes(s.type) ? s.type : 'single', bestOf: [1, 3, 5, 7].includes(Number(s.bestOf)) ? Number(s.bestOf) : 5, start: date(s.start), end: date(s.end), advance: int(s.advance, 1, MAX.teams, 1) };
      if (o.type === 'single' || o.type === 'double') o.finalBestOf = [1, 3, 5, 7].includes(Number(s.finalBestOf)) ? Number(s.finalBestOf) : o.bestOf;
      if (o.type === 'groups') o.groups = int(s.groups, 1, 16, 1);
      if (o.type === 'gsl') o.groupSize = Number(s.groupSize) === 8 ? 8 : 4;
      if (o.type === 'swiss') o.wins = int(s.wins, 2, 4, 3);
      return o;
    }),
    rewards: list(raw.rewards, MAX.rewards).map((r) => ({ upTo: int(r.upTo, 1, MAX.teams, 1), ...bonus(r), points: num('points', r.points, CAPS.points), cpoints: num('cpoints', r.cpoints, CAPS.cpoints) })).sort((a, b) => a.upTo - b.upTo),
    awards: []
  };
  // worlds saved before the award list had two fixed ones
  const old = ['mvp', 'finalsMvp'].filter((k) => raw[k] && typeof raw[k] === 'object').map((k) => ({ ...raw[k], type: k }));
  const seen = new Set();
  for (const a of list(Array.isArray(raw.awards) ? raw.awards : old, MAX.awards)) {
    if (!AWARDS[a.type] || (a.type !== 'custom' && seen.has(a.type))) continue;
    seen.add(a.type);
    t.awards.push({ type: a.type, ...(a.type === 'custom' ? { name: text(a.name), stat: STATS[a.stat] ? a.stat : 'goals' } : {}), ...bonus(a) });
  }
  return t;
}

function problems(t, all) {
  const out = [], say = (m) => out.push((t.name || t.id) + ': ' + m);
  if (!t.name) say('give the tournament a name.');
  if (!t.stages.length) say('add at least one stage.');
  let n = t.teams, prevEnd = null;
  for (let i = 0; i < t.stages.length; i++) {
    const s = t.stages[i], no = 'stage ' + (i + 1), last = i === t.stages.length - 1;
    if (!s.start || !s.end || s.end < s.start) say(no + ' needs a start date and an end date on or after it.');
    else {
      if (span(s.start, s.end) > MAX.days) say(no + ' is longer than ' + MAX.days + ' days.');
      if (prevEnd && s.start < prevEnd) say(no + ' starts before the stage before it ends.');
      prevEnd = s.end;
    }
    const ok = advances(s, n);
    if (!ok.length) { say(no + ' (' + s.type + ') cannot be played with ' + n + ' clubs.'); break; }
    if (last && !ok.includes(1)) say('the last stage must crown a champion: use elimination or a single group.');
    else if (!last && (s.advance < 2 || !ok.includes(s.advance))) say(no + ' can send ' + ok.filter((a) => a > 1).join(', ') + ' clubs on, not ' + s.advance + '.');
    if (last && s.advance !== 1 && ok.includes(1)) s.advance = 1;
    n = s.advance;
  }
  if (t.circuit && !t.circuit.from.length) say('tick the tournaments that count for the circuit.');
  const sources = t.qualify.map((q) => ({ id: q.from, places: q.places, what: 'qualifier' })).concat(t.circuit ? t.circuit.from.map((id) => ({ id, places: 0, what: 'circuit stop' })) : []);
  for (const q of sources) {
    const from = all.find((x) => x.id === q.id);
    const fromEnd = from && from.stages.length ? from.stages[from.stages.length - 1].end : null, start = t.stages.length ? t.stages[0].start : null;
    if (!from || from === t) say('a ' + q.what + ' points to a tournament that is not there.');
    else if (!fromEnd || !start || fromEnd >= start) say('the ' + q.what + ' "' + (from.name || from.id) + '" must end before this tournament starts.');
    else if (q.places > from.teams) say('"' + (from.name || from.id) + '" has only ' + from.teams + ' clubs.');
  }
  if (t.awards.some((a) => a.type === 'custom' && !a.name)) say('give your own award a name.');
  return out;
}

// anything -> { tournaments (cleaned, kept even when incomplete so it can be fixed), errors, valid (the ones that can be played) }
function cleanTournaments(raw) {
  const seen = new Set(), tournaments = [];
  list(raw, MAX.tournaments).forEach((r, i) => {
    const t = cleanOne(r, i);
    while (seen.has(t.id)) t.id = 't' + (Number(t.id.slice(1)) % 9999 + 1);
    seen.add(t.id); tournaments.push(t);
  });
  const errors = [], valid = [];
  for (const t of tournaments) { const p = problems(t, tournaments); if (p.length) errors.push(...p); else valid.push(t); }
  return { tournaments, errors, valid };
}

// The game's checkWorld rebuilds a world field by field and would drop ours; applyWorld hands the playable ones to the new career.
function wrapWorld(worldRules, opts = {}) {
  const log = opts.log || (() => {});
  if (!worldRules || worldRules.__ctWorld || typeof worldRules.checkWorld !== 'function' || typeof worldRules.applyWorld !== 'function') return worldRules;
  const check = worldRules.checkWorld, apply = worldRules.applyWorld;
  worldRules.checkWorld = function checkWorldWithTournaments(world) {
    const out = check.apply(this, arguments);
    try {
      const c = cleanTournaments(world && world.tournaments);
      if (c.tournaments.length) { out.world.tournaments = c.tournaments; out.errors = out.errors.concat(c.errors); }
    } catch (e) { log('custom tournaments: check failed: ' + e.stack); }
    return out;
  };
  worldRules.applyWorld = function applyWorldWithTournaments(real, world) {
    const out = apply.apply(this, arguments);
    try {
      const c = cleanTournaments(world && world.tournaments);
      if (c.valid.length) out.customTournaments = c.valid;
    } catch (e) { log('custom tournaments: apply failed: ' + e.stack); }
    return out;
  };
  // the editor's world list says what a world holds
  const summary = worldRules.summary;
  if (typeof summary === 'function') worldRules.summary = function summaryWithTournaments(world) {
    const out = summary.apply(this, arguments), n = world && Array.isArray(world.tournaments) ? world.tournaments.length : 0;
    return n ? { ...out, tournaments: n } : out;
  };
  worldRules.__ctWorld = true;
  return worldRules;
}

module.exports = { TYPES, MAX, CAPS, PCT, AWARDS, STATS, OFFICIAL, BYE, circuitPoints, pointsByPlace, circuitTable, roll, payout, autoPrizes, regionShare, promised, records, ranked, advances, bracketSize, isPow2, cleanTournaments, wrapWorld };
