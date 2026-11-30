'use strict';
// Custom tournaments (ct-format.js, ct-engine.js): every stage type and size finishes with one full ranking; a world carries the tournaments
// through the game's real world.js; a career built from it plays them, pays out and repeats them.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const F = require('../src/engine/ct-format');
const C = require('../src/engine/ct-engine');
let seed = 11; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// ---------- 1. every stage type, size and cut, on a stand-in engine ----------
function stub() {
  const e = {
    teamById: (s, id) => s.teams[id], playerById: (s, id) => s.players[id], fixtureById: (s, id) => s.fixtures.find((f) => f.id === id),
    simulateFixture(s, f) { const need = (f.bestOf + 1) / 2, home = rand() < 0.5, other = Math.floor(rand() * need); f.homeWins = home ? need : other; f.awayWins = home ? other : need; f.played = true; f.mvpId = f.homeId * 3; },
    generateLeague() { return { currentDate: '2027-01-01', nextId: 1, userTeamId: -5, fixtures: [], inbox: [], players: Array.from({ length: 192 }, (_, i) => ({ id: i, teamId: Math.floor(i / 3), name: 'p' + i, rating: 70 })), teams: Array.from({ length: 64 }, (_, i) => ({ id: i, name: 'T' + i, region: 'eu', strength: 90 - i, budget: 0, playerIds: [i * 3, i * 3 + 1, i * 3 + 2] })) }; },
    advance(s) { s.currentDate = addDays(s.currentDate, 1); return { stopped: 'day' }; }
  };
  C.install(e, ev);
  return e;
}
const e0 = stub();
const stageOf = (type, extra) => ({ type, bestOf: 3, start: '2027-02-01', end: '2027-02-03', advance: 1, ...extra });
let combos = 0;
function play(teams, stages) {
  const def = { id: 't1', name: 'X', teams, stages, rewards: [{ upTo: 1, prize: 100 }, { upTo: teams, prize: 1 }], mvp: { prize: 5 } };
  const what = teams + ' ' + stages.map((x) => x.type + '>' + x.advance).join(' ');
  const checked = F.cleanTournaments([def]);
  assert.deepStrictEqual(checked.errors, [], what);
  const s = e0.generateLeague({ real: { customTournaments: [def] } });
  for (let d = 0; d < 80; d++) e0.advance(s, rand, 'day');
  const x = s.customTournaments.events[0];
  assert.strictEqual(x.status, 'done', what);
  assert.strictEqual(new Set(x.standings.map((r) => r.teamId)).size, teams, what + ': every club placed once');
  assert(x.standings.every((r) => r.teamId >= 0), what);
  assert.strictEqual(x.championId, x.standings[0].teamId);
  assert.strictEqual(s.teams.reduce((a, t) => a + t.budget, 0), 100 + (teams - 1) + 5, what + ': prizes and MVP paid once');
  for (let i = 0; i < x.stages.length; i++) {
    const st = x.stages[i], real = st.slots.filter((q) => q.teamA >= 0 && q.teamB >= 0);
    assert(st.slots.every((q) => q.winner != null), what + ': all matches decided');
    if (st.type === 'double' && stages[i].advance === 1) { const lost = {}; for (const q of real) { const l = q.winner === q.teamA ? q.teamB : q.teamA; lost[l] = (lost[l] || 0) + 1; } for (const id of st.seeds.slice()) if (id !== x.championId) assert(lost[id] >= 1 && lost[id] <= 2, what); assert.strictEqual(real.length >= 2 * st.seeds.length - 2 - 0, true, what + ': two losses to go out'); }
    if (st.type === 'single' && stages[i].advance === 1) assert.strictEqual(real.length, st.seeds.length - 1, what);
    if (st.type === 'groups') for (const g of st.groups) assert.strictEqual(st.slots.filter((q) => g.includes(q.teamA)).length, g.length * (g.length - 1) / 2, what);
    if (st.type === 'swiss') { const pairs = real.map((q) => [q.teamA, q.teamB].sort().join()); if (st.seeds.length >= 12) assert(new Set(pairs).size >= pairs.length - 1, what + ": no rematches"); }
  }
  combos++;
}
for (let n = 2; n <= 64; n++) for (const type of ['single', 'double', 'groups', 'gsl', 'swiss']) {
  for (const extra of type === 'groups' ? [{ groups: 1 }, { groups: 4 }] : type === 'gsl' ? [{ groupSize: 4 }, { groupSize: 8 }] : type === 'swiss' ? [{ wins: 2 }, { wins: 3 }] : [{}]) {
    const cuts = F.advances(stageOf(type, extra), n);
    for (const a of [...new Set([cuts[0], cuts[cuts.length - 1]])].filter((a) => a != null)) {
      if (a === 1) play(n, [stageOf(type, extra)]);
      else play(n, [stageOf(type, { ...extra, advance: a }), stageOf('single', { start: '2027-02-04', end: '2027-02-06' })]);
    }
  }
}
assert(combos > 600, 'combinations: ' + combos);

// ---------- 2. validation of anything a file may hold ----------
const bad = F.cleanTournaments([{ name: '<img src=x>', teams: 999, stages: [{ type: 'nope', start: '2027-02-30', end: 'x' }], rewards: [{ upTo: -3, prize: 1e30 }] }, null, { name: 'B', teams: 8, qualify: [{ from: 't9', places: 2 }], stages: [stageOf('gsl', { groupSize: 4 })] }]);
assert.strictEqual(bad.valid.length, 0);
assert(!/[<>]/.test(bad.tournaments[0].name) && bad.tournaments[0].teams === 64 && bad.tournaments[0].rewards[0].prize === 1e9 && bad.tournaments[0].stages[0].start === null);
assert(bad.errors.some((m) => /champion/.test(m)) && bad.errors.some((m) => /qualifier/.test(m)));
assert.deepStrictEqual(F.cleanTournaments('junk'), { tournaments: [], errors: [], valid: [] });

// ---------- 3. the world file and a real career ----------
const worldRules = require(path.join(APP, 'engine', 'world.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
require('../src/engine/btier-world').wrapWorld(worldRules, {});
F.wrapWorld(worldRules, {});
const ctx = { base: real, bases: { 2027: real }, reserved: new Set(), nations: new Set(real.regions.flatMap((r) => r.teams.flatMap((t) => t.players.map((p) => p.nation)))), fixedAbbrevs: {} };
const st = (type, start, end, extra) => ({ type, bestOf: 3, start, end, advance: 1, ...extra });
const tournaments = [
  { id: 't1', name: 'Spring Open', teams: 16, repeat: true, regions: [{ id: 'eu', count: 16 }], stages: [st('groups', '2026-12-08', '2026-12-10', { groups: 4, advance: 8 }), st('double', '2026-12-11', '2026-12-13', { finalBestOf: 5 })],
    rewards: [{ upTo: 1, prize: 50000, followers: 1000, morale: 5, points: 40, rating: 1 }, { upTo: 4, prize: 10000, points: 10 }], mvp: { prize: 2000, followers: 500, rating: 1 }, finalsMvp: { prize: 1000 } },
  { id: 't2', name: 'Invite Cup', teams: 12, qualify: [{ from: 't1', places: 2 }], stages: [st('swiss', '2027-03-02', '2027-03-04', { wins: 2, advance: 4 }), st('single', '2027-03-05', '2027-03-05')], rewards: [{ upTo: 1, prize: 1000 }] }
];
const world = { ...worldRules.blankWorld('T', 2027), tournaments };
const checked = worldRules.checkWorld(world, ctx);
assert.deepStrictEqual(checked.errors, []);
assert.strictEqual(checked.world.tournaments.length, 2);
// export -> import is JSON through checkWorld again
assert.deepStrictEqual(worldRules.checkWorld(JSON.parse(JSON.stringify(checked.world)), ctx).world.tournaments, checked.world.tournaments);
assert(!('tournaments' in worldRules.checkWorld(worldRules.blankWorld('plain', 2027), ctx).world), 'a world without tournaments is unchanged');
const applied = worldRules.applyWorld(real, checked.world);
assert.strictEqual(applied.customTournaments.length, 2);

const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true, log: (m) => logs.push(String(m)) });
let s = engine.generateLeague({ teamName: 'Team Vitality', real: applied, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
assert.strictEqual(s.customTournaments.events.length, 2);
const me = s.userTeamId;
let mineSeen = 0, reloaded = false, ended = false;
for (let i = 0; i < 700 && !ended; i++) {
  const r = engine.advance(s, rand, i % 7 ? 'day' : 'next');
  if (r.stopped === 'matchday') {
    let f = engine.fixtureById(s, r.fixtureId);
    for (let k = 0; k < 20 && f && !f.played; k++) {
      if (f.ctId != null && !mineSeen++) for (const view of ['boardSummary', 'boardDetail', 'computeTable', 'betBook', 'intlView', 'duelsView', 'facilityBoard', 'userLineup', 'groupTables']) engine[view](s); // what the game's screens ask for, with one of our matches due
      engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id);
    }
  }
  if (!reloaded && s.customTournaments.events.some((x) => x.status === 'live')) { s = JSON.parse(JSON.stringify(s)); reloaded = true; } // save and load mid-tournament
  ended = r.stopped === 'season-end';
}
assert(ended, 'the season finishes: ' + s.currentDate);
const [spring, invite] = ['t1', 't2'].map((id) => s.customTournaments.events.find((x) => x.defId === id));
assert(reloaded && spring.status === 'done' && !spring.skipped && invite.status === 'done' && !invite.skipped, 'both played');
assert(spring.field.includes(me) && mineSeen > 0, 'your own matches were put up (' + mineSeen + ')');
assert(spring.standings[0].prize === 50000 && spring.standings[0].points === 40 && spring.awards.map((a) => a.type).join() === 'mvp,finalsMvp', 'a world saved with the two fixed awards still gives them');
assert(s.ranking[spring.championId] >= 40);
assert(spring.standings.slice(0, 2).every((x) => invite.field.includes(x.teamId)), 'the top two qualified');
assert(!s.events.some((x) => /Spring Open|Invite Cup/.test(x.name)), 'the official calendar is untouched');
engine.startNextSeason(s, rand);
const again = s.customTournaments.events.find((x) => x.defId === 't1' && x.status !== 'done');
assert(again && again.startDate === '2027-12-08', 'repeats a year later');
assert.strictEqual(s.customTournaments.events.filter((x) => x.defId === 't2').length, 1, 'a one-off stays a one-off');
for (let i = 0; i < 100 && again.status !== 'done'; i++) { const r = engine.advance(s, rand, 'day'); if (r.stopped === 'matchday') { const f = engine.fixtureById(s, r.fixtureId); if (f && !f.played) { engine.simulateFixture(s, f, rand); engine.nextUserSeries(s, rand, f.id); } } }
assert.strictEqual(s.customTournaments.events.find((x) => x.defId === 't1' && x.k === 1).status, 'done', 'the second edition is played');

// ---------- 4. circuits, secured places, limits, random amounts, awards ----------
{
  const money = (upTo, prize, extra) => ({ upTo, prize, ...extra });
  const stop = (id, start, end) => ({ id, name: id, teams: 8, repeat: true, mine: true, limits: { skipTop: 4 }, stages: [st('single', start, end)], rewards: [money(8, 100, { followers: { v: 300, spread: 200 }, morale: { pct: 10 }, rating: { v: 1, spread: 0.5 } })] });
  const finals = { id: 't3', name: 'Finals', teams: 8, repeat: true, defending: 1, circuit: { from: ['t1', 't2'], places: 4 }, official: [{ event: 'open', region: '', places: 2 }], wildcards: 1, stages: [st('single', '2027-03-06', '2027-03-07')], rewards: [money(1, 5000)],
    awards: ['mvp', 'finalsMvp', 'scorer', 'assists', 'saves', 'young', 'underdog'].map((type) => ({ type, prize: 1 })).concat({ type: 'custom', name: 'Sharpshooter', stat: 'shots', prize: 1, followers: { pct: 1 } }) };
  const defs = [stop('t1', '2026-12-08', '2026-12-09'), stop('t2', '2026-12-15', '2026-12-16'), finals];
  assert.deepStrictEqual(F.cleanTournaments(defs).errors, []);
  assert(F.cleanTournaments([defs[0], defs[1], { ...finals, circuit: { from: [], places: 4 } }]).errors.length === 1, 'an empty circuit is said');
  assert(!F.cleanTournaments([defs[0], defs[1], { ...finals, wildcards: 8 }]).errors.length, 'more places than clubs is allowed: the rules are used from the top');
  assert([1, 2, 3, 4, 5, 9, 17].map((p) => F.pointsByPlace([], p)).join() === '25,18,12,12,6,2,1' && F.pointsByPlace([{ upTo: 2, cpoints: 7 }, { upTo: 8, cpoints: 0 }], 2) === 7 && F.pointsByPlace([{ upTo: 2, cpoints: 7 }], 3) === 0);
  assert(F.cleanTournaments([{ ...finals, repeat: false }]).tournaments[0].defending === 0);
  // the random amounts stay in range and vary
  const rolls = Array.from({ length: 400 }, () => F.roll('followers', { v: 300, spread: 200 }, 0, rand));
  assert(Math.min(...rolls) >= 100 && Math.max(...rolls) <= 500 && new Set(rolls).size > 50);
  assert(F.roll('followers', { pct: 5 }, 1000, rand) === 50 && F.roll('rating', { v: 1, spread: 0 }, 80, rand) === 1 && F.roll('morale', { v: 0, spread: 50 }, 0, () => 0) === 0);
  for (const total of [1000, 99999, 1234567]) for (const style of ['heavy', 'balanced', 'flat']) for (const [teams, paid] of [[2, 2], [8, 3], [16, 8], [64, 64]]) {
    const rows = F.autoPrizes({ teams, rewards: [] }, total, style, paid);
    assert(F.payout(rows, teams) === total && rows.every((r, i) => r.prize >= 0 && (!i || r.prize <= rows[i - 1].prize)), 'auto prizes ' + [total, style, teams, paid]);
  }
  assert.strictEqual(F.regionShare(16, ['eu', 'na', 'sam', 'oce', 'mena', 'apac', 'ssa']).map((r) => r.id + r.count).join(), 'eu4,na4,mena3,sam2,oce1,apac1,ssa1');
  const q = engine.generateLeague({ teamName: 'Team Vitality', real: worldRules.applyWorld(real, worldRules.checkWorld({ ...worldRules.blankWorld('c', 2027), tournaments: defs }, ctx).world), startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
  const before = new Map(q.players.map((p) => [p.id, p.rating]));
  const of = (id, k = 0) => q.customTournaments.events.find((x) => x.defId === id && x.k === k);
  for (let i = 0; i < 200 && of('t3').status !== 'done'; i++) {
    const r = engine.advance(q, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(q, r.fixtureId); for (let n = 0; f && !f.played && n < 20; n++) { engine.simulateFixture(q, f, rand); f = engine.nextUserSeries(q, rand, f.id); } }
    q.sacked = false;
  }
  const [a, b, c] = ['t1', 't2', 't3'].map((id) => of(id));
  assert(c.status === 'done' && !c.skipped, 'the finals are played');
  assert(a.field.includes(q.userTeamId) && b.field.includes(q.userTeamId), 'your club always plays');
  const strong = q.teams.filter((t) => !t.nation && t.region).map((t) => ({ id: t.id, v: engine.teamStrength(q, engine.autoLineup(q, t)) })).sort((x, y) => y.v - x.v).slice(0, 3).map((x) => x.id);
  assert(a.field.filter((id) => id !== q.userTeamId && strong.includes(id)).length === 0, 'the strongest are left out');
  const table = F.circuitTable(q.customTournaments.events, ['t1', 't2'], c.startDate);
  assert(table[0].points >= table[3].points && table.slice(0, 4).every((x) => c.field.includes(x.teamId)), 'the circuit leaders qualify');
  assert(table.every((x) => x.points === (x.by.t1 || 0) + (x.by.t2 || 0)) && table.some((x) => x.by.t1 && x.by.t2), 'points add up over the stops');
  const opens = (q.customTournaments.official || []).filter((w) => w.kind === 'open' && w.date < c.startDate);
  assert(opens.length && c.field.includes(opens.sort((x, y) => y.date.localeCompare(x.date))[0].teamId), 'an Open winner qualifies');
  const types = c.awards.map((x) => x.type);
  for (const k of ['mvp', 'finalsMvp', 'scorer', 'young', 'custom']) assert(types.includes(k) || k === 'young', 'award ' + k + ' given: ' + types);
  assert(c.awards.find((x) => x.type === 'custom').label === 'Sharpshooter' && c.awards.filter((x) => x.type === 'young').every((x) => engine.playerById(q, x.playerId).age <= 20));
  assert(q.players.some((p) => p.rating > before.get(p.id)) && q.players.every((p) => p.rating <= 99 && p.morale <= 100 && Number.isFinite(p.followers || 0)));
  for (let i = 0; i < 420 && !(of('t3', 1) && of('t3', 1).status === 'done'); i++) {
    const r = engine.advance(q, rand, 'day');
    if (r.stopped === 'season-end') engine.startNextSeason(q, rand);
    if (r.stopped === 'matchday') { let f = engine.fixtureById(q, r.fixtureId); for (let n = 0; f && !f.played && n < 20; n++) { engine.simulateFixture(q, f, rand); f = engine.nextUserSeries(q, rand, f.id); } }
    q.sacked = false; q.freeAgency = null;
  }
  assert(of('t3', 1).status === 'done' && of('t3', 1).field.includes(c.championId), 'the defending champion has a secured place');
}

// a Normal player career from the same world plays them too
const p = engine.generateLeague({ mode: 'player', teamName: 'Team Vitality', real: applied, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', player: { name: 'Tester', nation: 'GB', age: 18 } }, rand);
assert(p.customTournaments && p.customTournaments.events.length === 2, 'player career has them');
assert.deepStrictEqual(logs.filter((m) => /custom tournaments.*failed/.test(m)).slice(0, 3), []);
console.log('ct-tournaments ok (' + combos + ' stage combinations)');
