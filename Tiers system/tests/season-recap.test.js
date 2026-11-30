'use strict';
// Season Recap: the numbers it shows agree with the game's own season record, and every slide of a real season renders.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const history = require(path.join(APP, 'engine', 'season-history.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
let ended = false;
for (let i = 0; i < 700 && !ended; i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  ended = r.stopped === 'season-end';
}
assert(ended, 'the season finished');
const record = JSON.parse(JSON.stringify(history.capture(st, engine.computeTable(st))));
const career = JSON.parse(JSON.stringify(st));

const page = { window: {}, console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'season-recap-ui.js'), 'utf8'), page);
const R = page.window.__recap;
const d = R.build(record, career), me = record.userTeamId;

const mine = record.fixtures.filter((f) => f.played && f.scrimId == null && f.showId == null && (f.homeId === me || f.awayId === me));
assert(mine.length > 20, 'a season of matches');
assert.strictEqual(d.series.played, mine.length);
assert.strictEqual(d.series.won, mine.filter((f) => (f.homeId === me ? f.homeWins > f.awayWins : f.awayWins > f.homeWins)).length);
assert.strictEqual(d.goals.for, mine.reduce((a, f) => a + (f.homeId === me ? f.homeGoals : f.awayGoals), 0));
assert(d.biggest && d.biggest.w > d.biggest.l, 'a biggest win');
assert(d.rival && d.rival.played === d.rival.won + d.rival.lost);
const firsts = record.events.filter((e) => (e.standings || []).some((s) => s.teamId === me && s.placement === 1)).map((e) => e.name);
for (const name of firsts) assert(d.titles.some((t) => t.name === name), 'title ' + name);
assert(!d.results.some((r) => /Swiss/.test(r.name)), 'a Swiss exit is a row of its Open, not a second result');
const better = record.teams.filter((t) => t.region === d.team.region && (record.ranking[t.id] || 0) > (record.ranking[me] || 0)).length;
assert.strictEqual(d.journey[d.journey.length - 1].rank, better + 1, 'the climb ends at the official ranking');
assert.strictEqual(d.squad.length >= 3, true);

const slides = R.slides(d), html = slides.map((s) => s.body).join('');
assert.strictEqual(slides[0].id + ' ' + slides[slides.length - 1].id, 'intro summary');
for (const id of ['numbers', 'journey', 'results', 'biggest', 'squad', 'earned']) assert(slides.some((s) => s.id === id), 'slide ' + id);
assert(!/undefined|NaN|\[object/.test(html), 'no holes in the text');
assert(typeof R.headline(d) === 'string' && R.headline(d).length > 5);

// the look: title seasons get their own, the others change from season to season
const bare = (season, titles) => ({ season, titles: titles || [], journey: [] });
const looks = (seed, from, to) => Array.from({ length: to - from + 1 }, (_, i) => R.styleFor(Object.assign(bare(from + i), { seed })));
for (const seed of [0, 1, 12345, 987654321]) {
  const run = looks(seed, 1, 48);
  for (let i = 0; i < 48; i += 12) assert.strictEqual(new Set(run.slice(i, i + 12)).size, 12, 'all twelve before any returns (seed ' + seed + ')');
  assert(run.every((x, i) => !i || x !== run[i - 1]), 'never the same twice in a row');
  assert.strictEqual(looks(seed, 1, 48).join(), run.join(), 'a season keeps its look');
}
assert(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => looks(s * 7919, 1, 12).join())).size > 6, 'careers differ');
assert.strictEqual(R.styleFor(Object.assign(bare(2, [{ kind: 'worlds' }]), { seed: 5 })), R.styleFor(Object.assign(bare(2), { seed: 5 })), 'titles do not force a look');

// a club with nothing to show still gets a recap, and names cannot inject markup
const empty = R.build({ season: 2, userTeamId: 1, teams: [{ id: 1, name: '<img src=x onerror=1>', region: 'eu' }] }, {});
const text = R.slides(empty).map((s) => s.body).join('');
assert.strictEqual(R.slides(empty).map((s) => s.id).join(), 'intro,summary'); // arrays from the page are of another realm
assert(!text.includes('<img src=x') && !/undefined|NaN/.test(text));
console.log('season recap ok (' + slides.length + ' slides, ' + d.titles.length + ' titles)');
