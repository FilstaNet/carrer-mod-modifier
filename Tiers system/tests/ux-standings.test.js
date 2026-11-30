'use strict';
// Live standings: the points before an event are kept (also when the Swiss exits are paid a day later), Swiss rounds can be replayed
// from their log, and the page turns both into "before" and "after" tables.
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
assert(engine.uxStandings, 'installed');
let seed = 5; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[11].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);

const page = { window: {}, console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-standings-ui.js'), 'utf8'), page);
const L = page.window.__live;
const copy = (v) => JSON.parse(JSON.stringify(v));
const mine = () => st.teams.filter((t) => t.region === st.userRegion && t.tier !== 'B' && !t.nation).map((t) => t.id);
const openDone = () => st.events.filter((e) => e.kind === 'open' && e.stage === 'done').length;

let swiss = null, first = null, settled = null;
for (let i = 0; i < 300 && !(first && settled); i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') {
    let f = engine.fixtureById(st, r.fixtureId);
    for (let k = 0; f && !f.played && k < 15; k++) {
      engine.simulateFixture(st, f, rand);
      const s = L.current(copy(st));
      if (!swiss && s && s.key.startsWith('w:') && s.frames.length > 2) swiss = { show: copy(s), state: copy(st) };
      f = engine.nextUserSeries(st, rand, f.id);
    }
  }
  st.sacked = false; st.boardPressure = 0;
  const m = st.uxStand && st.uxStand.moment;
  if (!first && m && openDone() === 1) first = { moment: copy(m), ranking: copy(st.ranking), date: st.currentDate };
  else if (first && !settled && st.currentDate > first.date) settled = { moment: copy(st.uxStand.moment), show: copy(L.current(copy(st))), state: copy(st) };
}

assert(first, 'a moment after the first Open');
assert.strictEqual(first.moment.name, st.events.find((e) => e.kind === 'open').name);
assert(mine().every((id) => first.moment.before.r[id] <= (first.ranking[id] || 0)), 'before never exceeds after');
assert(mine().some((id) => first.moment.before.r[id] < (first.ranking[id] || 0)), 'and something moved');
assert.deepStrictEqual(settled.moment, first.moment, 'points paid a day later stay in the same moment');

const show = settled.show;
assert(show.key.startsWith('s:') && show.points && show.frames.length === 2, 'season table: before and after');
assert.strictEqual(show.frames[1].rows.length, mine().length);
for (const f of show.frames) assert(f.rows.every((r, i) => !i || r.n <= f.rows[i - 1].n), 'ordered by points');
assert(show.lines.some((l) => l.label === 'Top 32'));
const diff = L.changes(show, 1, st.userTeamId);
assert(diff.mine && diff.climber && diff.climber.from > diff.climber.to, 'your row and the biggest climber');
assert.strictEqual(L.current(Object.assign({}, settled.state, { currentDate: '2027-12-01' })), null, 'the offer ends after a few days');

assert(swiss, 'a Swiss round was replayable');
const w = swiss.show, ev0 = swiss.state.uxMajors.events.find((e) => 'w:' + e.id === w.key.split(':').slice(0, 2).join(':'));
const group = ev0.sw.find((x) => x.sw.seeds.includes(st.userTeamId));
assert.strictEqual(w.frames.length, group.sw.round + 1, 'one table per finished round, plus the seeding');
assert(w.frames[0].rows.every((r) => r.text === '0-0'));
if (group.pend == null) for (const r of w.frames[w.frames.length - 1].rows) assert.strictEqual(r.text, group.sw.rec[r.id].w + '-' + group.sw.rec[r.id].l, 'the log gives the real records');
for (const e of st.uxMajors.events.filter((e) => e.swiss && e.stage === 'done' && e.region !== st.userRegion)) assert(e.sw.every((x) => !x.sw.log), 'other regions keep no round log');

// the "through" and "out of" lines fire only for your own club
const t = { points: true, lines: [{ at: 1, up: 'in', down: 'out' }], frames: [{ rows: [{ id: 1, n: 5 }, { id: 2, n: 4 }] }, { rows: [{ id: 2, n: 9 }, { id: 1, n: 5 }] }] };
assert.strictEqual(L.changes(t, 1, 2).crossed.map((x) => x.text + x.good).join(), 'intrue');
assert.strictEqual(L.changes(t, 1, 1).crossed.map((x) => x.text + x.good).join(), 'outfalse');

// a Tier B manager's table comes from the cup history (the page asks tier-ui for its order)
page.window.__btierTables = { region: () => 'eu_b', promo: () => null, table: (r, history) => (history && !history.length ? [{ t: { id: 1 }, points: 0 }, { t: { id: 2 }, points: 0 }] : [{ t: { id: 2 }, points: 15 }, { t: { id: 1 }, points: 10 }]) };
const b = { userRegion: 'eu_b', userTeamId: 2, currentDate: '2027-01-22', tierB: { season: 1, history: [{ region: 'eu_b', season: 1, endDate: '2027-01-18', name: 'B-Tier Cup 1' }] } };
assert.strictEqual(L.current(b).title, 'B-Tier Cup 1');
assert.strictEqual(L.changes(L.current(b), 1, 2).mine.to, 0);
console.log('live standings ok (' + show.frames[1].rows.length + ' clubs, ' + (w.frames.length - 1) + ' Swiss rounds)');
