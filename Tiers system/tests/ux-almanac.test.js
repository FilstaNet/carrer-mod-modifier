'use strict';
// Season Almanac: the record written at the season change, filling past seasons, transfers, the queries and the window's views.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const A = require('../src/engine/ux-almanac');

// ---------- queries on made-up seasons ----------
const ev = (k, d, id, r = 'eu', roster = [[id * 10, 'P' + id]]) => ({ k, name: k + ' ' + d, r, d, champ: { id, name: 'Club ' + id, region: 'eu' }, second: null, roster, top: [] });
const season = (n, events, goals) => ({ season: n, userRegion: 'eu', regions: { eu: 'Europe' }, events, tables: {}, scorers: { goals: [[1, 'A', 'Club 1', goals]], assists: [], saves: [], mvps: [] }, moves: [] });
const made = [season(1, [ev('open', '2027-01-01', 1), ev('open', '2027-02-01', 1), ev('major', '2027-03-01', 2, '')], 50),
  season(2, [ev('open', '2028-01-01', 1), ev('open', '2028-02-01', 2), ev('worlds', '2028-09-01', 1, '')], 60)];
assert.deepStrictEqual(A.clubs(made).map((c) => [c.id, c.n.open || 0, c.n.worlds || 0]), [[1, 3, 1], [2, 1, 0]]);
assert.strictEqual(A.people(made)[0].wins.length, 4);
assert.deepStrictEqual([A.streaks(made).eu.id, A.streaks(made).eu.n], [1, 3], 'a streak runs across seasons');
assert.strictEqual(A.lastWorldTitle(made).eu.season, 2);
assert.deepStrictEqual(A.bestSeasons(made).fresh, { 2: ['goals'] }, 'the first season sets no new record');

// ---------- one real season ----------
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const history = require(path.join(APP, 'engine', 'season-history.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 31; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const s = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[4].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
let ended = false;
for (let i = 0; i < 900 && !ended; i++) {
  const r = engine.advance(s, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(s, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); } }
  s.sacked = false; s.boardPressure = 0; ended = r.stopped === 'season-end';
}
assert(ended && s.uxAlmanac.seasons.length === 0 && (s.uxAlmanac.moves[1] || []).length > 0, 'transfers noted during the season');
const current = JSON.parse(JSON.stringify(history.capture(s, engine.computeTable(s))));
const live = A.seasonRecord(current, A.majorsOf(s, 1), s.uxAlmanac.moves[1]);
const mineWas = engine.teamById(s, s.userTeamId).name;
engine.startNextSeason(s, rand);
assert.strictEqual(s.uxAlmanac.seasons.length, 1);
const rec = s.uxAlmanac.seasons[0];
const kinds = rec.events.reduce((a, e) => ((a[e.k] = (a[e.k] || 0) + 1), a), {});
assert(kinds.worlds === 1 && kinds.major === 2 && kinds.ewc === 1 && kinds.kickoff === 1 && kinds.winter === 7 && kinds.open === 42 && kinds.challenger === 42, 'every event of every region: ' + JSON.stringify(kinds));
assert(rec.events.every((e) => e.champ.name !== '?' && e.champ.region && e.roster.length >= (e.k.endsWith('1v1') ? 1 : e.k.endsWith('2v2') ? 2 : 3)), 'champions with names and rosters');
assert(A.clubs([rec]).every((c) => !c.wins.some((w) => /v/.test(w.k.slice(-3)))), 'no side-event entrant listed as a club');
assert(Object.keys(rec.tables).length === 7 && rec.tables.eu.length === 16 && rec.scorers.goals.length === 5 && rec.moves.length > 0 && rec.moves.length <= 10);
assert(!s.uxAlmanac.moves[1], 'the noted transfers moved into the record');
assert.deepStrictEqual(live.events.length, rec.events.length, 'the season in progress is built the same way');
assert(JSON.stringify(rec).length < 80000, 'small: ' + JSON.stringify(rec).length);
console.log('almanac record', Math.round(JSON.stringify(rec).length / 1024), 'KB,', rec.events.length, 'events');
engine.advance(s, rand, 'day'); engine.advance(s, rand, 'day');
assert.strictEqual(s.uxAlmanac.seasons.length, 1, 'written once');
// an older save: filled from the game's history on the first day
{
  const c = JSON.parse(JSON.stringify(s)); delete c.uxAlmanac;
  engine.advance(c, rand, 'day');
  const f = c.uxAlmanac.seasons[0];
  assert(f.season === 1 && f.events.filter((e) => e.k === 'open').length === 42 && f.events.some((e) => e.k === 'ewc'));
}
// a renamed club keeps the name of the time
{
  const c = JSON.parse(JSON.stringify(s)); engine.teamById(c, c.userTeamId).name = 'Renamed';
  assert(!JSON.stringify(c.uxAlmanac).includes('Renamed') && JSON.stringify(c.uxAlmanac).includes(mineWas));
}

// ---------- the window ----------
const window = { __almanacRules: A, hub: { getSeasonHistory: async (n) => (n === 2 ? { ok: true, record: JSON.parse(JSON.stringify(history.capture(s, engine.computeTable(s)))) } : { ok: false }) } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-almanac-ui.js'), 'utf8'), { window, console });
(async () => {
  const d = await window.__almanac.gather(s);
  assert.deepStrictEqual(d.records.map((r) => r.season), [1, 2], 'finished season plus the one in progress');
  const st = { view: 'season', season: 1, region: 'eu', id: '' };
  const clubId = A.clubs(d.records)[0].id, playerId = A.people(d.records)[0].id;
  for (const [view, id] of [['season', ''], ['region', ''], ['clubs', ''], ['clubs', clubId], ['players', ''], ['players', playerId], ['players', 999999], ['records', '']]) {
    const html = window.__almanac.body(d, { ...st, view, id });
    assert(html.length > 100 && !/undefined|NaN|\[object/.test(html), view + ' ' + id + ': ' + (html.match(/.{60}(undefined|NaN|\[object).{20}/) || [])[0]);
  }
  assert(window.__almanac.tabs(st).includes('data-view="records"'));
  assert(/^Season 1 · finished · \d+ events finished$/.test(window.__almanac.subtitle(d, st)), window.__almanac.subtitle(d, st));
  assert(window.__almanac.body(d, { ...st, view: 'season' }).includes('alm-hero'), 'the headline event');
  assert(window.__almanac.body({ ...d, records: [] }, st).includes('Nothing to show'));
  assert.deepStrictEqual(logs.filter((m) => /failed/.test(m)).slice(0, 3), []);
  console.log('ux-almanac: ok');
})().catch((e) => { console.error(e); process.exit(1); });
