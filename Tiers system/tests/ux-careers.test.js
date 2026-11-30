'use strict';
// Ceremonies in a Normal Player Career, and in a manager career across a change of club: nothing from before you arrived becomes yours.
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const load = Module._load; Module._load = function (x) { if (x === './drill-maps') return new Proxy({}, { get: () => () => [] }); return load.apply(this, arguments); };

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const rules = require('../src/engine/ux-trophies');
let seed = 7; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const page = { window: { __cabinetRules: rules }, console };
for (const f of ['ux-cabinet-ui', 'ux-standings-ui', 'ux-bracket-path-ui', 'season-recap-ui']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', f + '.js'), 'utf8'), page);
const W = page.window;
const day = (st) => {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  return r;
};

// ---------- Normal Player Career: the strongest club, so there is something to celebrate ----------
const p = engine.generateLeague({ mode: 'player', playerName: 'Probe', playerRating: 85, real, teamName: engine.clubPreview(real)[0].clubs.filter((c) => c.game)[0].name, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
assert(p.mode === 'player' && !p.u64 && !p.tierB, 'a Normal career');
let moment = null, route = null;
for (let i = 0; i < 600; i++) {
  const r = day(p);
  moment = moment || W.__live.current(p);
  route = route || W.__bpath.current(p);
  if (r.stopped === 'season-end') break;
}
assert(moment && moment.frames.length === 2 && !moment.lines.length, 'a standings update, with no cut lines in a 16-club region');
assert(route && route.steps.length >= 2, 'a bracket path');
const night = engine.uxGala.current(p);
assert(night && night.status === 'open', 'Awards Night opens');
const budgets = JSON.stringify(p.teams.map((t) => t.budget));
assert(engine.placeBet(p, 'uxg:' + JSON.stringify({ arrival: 'suits', speech: null }), 0, 0, 0).ok, 'and can be attended');
assert.strictEqual(JSON.stringify(p.teams.map((t) => t.budget)), budgets, 'no club money in a Normal career');
assert(p.uxAwards.mvp.length > 5, 'Tournament MVPs are recorded');
const items = W.__cabinet.items(p);
assert(items.filter((t) => t.k === 'mvp').every((t) => t.who && p.uxAwards.mvp.some((m) => m.playerId === p.userPlayerId && m.event === t.name)), 'only your own MVPs');
assert(items.filter((t) => t.k === 'award').every((t) => night.awards.some((a) => a.nominees.some((n) => (n.playerId != null ? n.playerId === p.userPlayerId : n.teamId === p.userTeamId) && n.name === t.who))), 'your own awards, and those of your team');

// ---------- a move: the new club's earlier titles stay theirs ----------
const m = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[20].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
let won = null;
for (let i = 0; i < 300 && !won; i++) { day(m); won = m.events.find((e) => e.kind === 'open' && e.stage === 'done' && e.championId !== m.userTeamId); }
const old = m.userTeamId, nu = won.championId;
m.uxManager.offers = [{ id: 1, teamId: nu, name: 'x', season: m.season, expires: '2099-01-01', status: 'open' }];
m.pendingMatch = null;
const moved = engine.placeBet(m, 'uxm:' + JSON.stringify({ a: 'accept', id: 1 }), 0, 0, 0);
assert(moved.ok, moved.error);
assert.strictEqual(m.userTeamId, nu);
assert.deepStrictEqual(m.uxCabinet.clubs.map((c) => c.teamId), [old, nu], 'both clubs on record');
const theirs = (list) => list.filter((t) => t.teamId === nu && t.date <= m.currentDate);
assert.strictEqual(theirs(rules.collect(m)).length, 0, 'not in the cabinet');
assert(!m.uxManager.honours.some((h) => h.teamId === nu), 'not in the manager honours');
assert.strictEqual(rules.clubAt(m, won.endDate, m.season), old);
assert.strictEqual(W.__bpath.current(m), null, 'no bracket path from before you arrived');
assert.strictEqual(W.__live.current(Object.assign({}, m, { uxMajors: { events: [] } })), null, 'no table update from before you arrived');
for (let i = 0; i < 3; i++) day(m);
assert.strictEqual(theirs(rules.collect(m)).filter((t) => t.name === won.name).length, 0, 'still not after the next days');
assert.strictEqual(Array.from(W.__cabinet.clubsOf(m, W.__cabinet.items(m)), (c) => c.id).sort().join(), [old, nu].sort().join(), 'a filter button for each club');
// the season recap of the move season starts on the day you arrived
const history = require(path.join(APP, 'engine', 'season-history.js'));
const rec = JSON.parse(JSON.stringify(history.capture(m, engine.computeTable(m))));
const recap = W.__recap.build(rec, m);
assert(recap.since && recap.series.played === rec.fixtures.filter((f) => f.played && f.scrimId == null && f.showId == null && f.date > recap.since && (f.homeId === nu || f.awayId === nu)).length, 'only matches since the move');
assert(!recap.titles.some((t) => t.name === won.name), 'and only titles since the move');
console.log('careers ok (' + items.length + ' player trophies; moved from ' + old + ' to ' + nu + ')');
