'use strict';
// Career story (player careers): its figures against the game's own record of a simulated season, and the tab itself.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted', 'engine');
const E = require(path.join(APP, 'league.js'));
const history = require(path.join(APP, 'season-history.js'));
const real = require(path.join(APP, '..', 'data', 'rlcs-2027.json'));
const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

const rand = mkRand(7);
const st = E.generateLeague({ teamName: 'Team Vitality', real, startDate: E.careerStartFor(2027), calendar: 'rlcs', economy: 'real', mode: 'player', playerName: 'Probe', playerRating: 90 }, rand);
for (let i = 0; i < 900 && st.season < 2; i++) {
  const r = E.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { const f = E.fixtureById(st, r.fixtureId); if (f && !f.played) { E.simulateFixture(st, f, rand); E.nextUserSeries(st, rand, f.id); } }
  if (r.stopped === 'season-end') E.startNextSeason(st, rand);
}
assert.strictEqual(st.season, 2);

const page = vm.createContext({});
vm.runInContext(`var window=globalThis; let S=null; const BIG_LISTS={honours:{title:'Matches'}}, WINDOW_GROUPS={matches:[['honours','Honours']]};
const tl=(s,v)=>String(s).replace(/\\{(\\w+)\\}/g,(m,k)=>v&&k in v?v[k]:m), esc=(s)=>String(s), C=()=>S.career, ordinal=(n)=>n+'th', playerById=()=>({rating:71}); let drawn=0; function render(){drawn++}`, page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'player-story-ui.js'), 'utf8'), page);
const at = (code) => vm.runInContext(code, page);

const records = [history.get(st, 2, E.computeTable(st)), history.get(st, 1)];
const d = page.__playerStory.storyOf(records, st.userPlayerId);
const one = d.seasons[0], game = st.standing.record.find((r) => r.season === 1);
assert.strictEqual(one.season, 1, 'oldest first');
// the game's own record leaves 1v1 / 2v2 series out, the story counts them too
for (const k of ['goals', 'assists', 'mvps', 'won']) assert(one[k] >= game[k], k + ': ' + one[k] + ' < ' + game[k]);
assert(one.series >= game.played && one.titles.length >= game.titles, 'series and titles');
assert(one.clubs.includes('Team Vitality') && d.clubs[0].name === one.clubs[0]);
assert.strictEqual(d.total.goals, d.seasons.reduce((a, s) => a + s.goals, 0));
assert(d.best.series.goals > 0 && d.best.season.goals === Math.max(...d.seasons.map((s) => s.goals)) && d.best.streak > 0 && d.score > 0);
assert.strictEqual(page.__playerStory.storyOf([], 1).score, 0, 'an empty career');

// season by season: the mod keeps every review the game builds, and the columns use it
const modFile = require.resolve(path.join(APP, 'league.js'));
delete require.cache[modFile];
const M = require('../src/engine/btier-state').wrapEngine(require(modFile), { social: false });
const old = JSON.parse(JSON.stringify(st)); delete old.storyReviews;
assert.strictEqual(old.seasonReview.season, 1);
for (let i = 0; i < 900 && old.season < 3; i++) {
  const r = M.advance(old, rand, 'day');
  if (r.stopped === 'matchday') { const f = M.fixtureById(old, r.fixtureId); if (f && !f.played) { M.simulateFixture(old, f, rand); M.nextUserSeries(old, rand, f.id); } }
  if (r.stopped === 'season-end') M.startNextSeason(old, rand);
}
assert.deepStrictEqual(old.storyReviews.map((r) => r.season), [1, 2]);
const cols = page.__playerStory.progressOf(d.seasons, [st.seasonReview], { season: 2, rating: 71, trust: 50 });
assert.deepStrictEqual(cols.map((c) => [c.season, c.live]), [[1, false], [2, true]]);
assert.strictEqual(cols[0].goals, st.seasonReview.goals);
assert.deepStrictEqual(cols[0].rating, st.seasonReview.rating);
assert.strictEqual(cols[1].rating.to, 71);
assert.strictEqual(page.__playerStory.progressOf(d.seasons, [], { season: 2 })[0].rating, null, 'no review kept');
page.__review = st.seasonReview;

// the tab: player careers only, and it fills in once the history arrives
assert.strictEqual(at('WINDOW_GROUPS.matches.length'), 1);
at('S={player:null}'); assert.strictEqual(at('WINDOW_GROUPS.matches.length'), 1, 'manager career');
page.__records = records;
at(`S={player:{},saveId:'a',career:{season:2,userPlayerId:${st.userPlayerId},seasonHistory:[{season:1}],currentDate:'x',fixtures:[],seasonReview:__review}};
window.hub={getSeasonHistory:async(n)=>({ok:true,record:__records.find((r)=>r.season===n)})}; var setTimeout=(f)=>{window.__job=f()}`);
assert.strictEqual(at('WINDOW_GROUPS.matches.length'), 2);
assert(at('BIG_LISTS.story.render()').includes('Loading'));
setImmediate(() => {
  const html = at('BIG_LISTS.story.render()');
  assert(html.includes('Hall of Fame score') && html.includes('Team Vitality') && html.includes('Season 1') && html.includes('Season by season') && html.includes('Weekly drills'), html.slice(0, 200));
  assert.strictEqual(at('drawn'), 1);
  console.log('player story ok', JSON.stringify({ score: d.score, total: d.total }));
});
process.on('exit', () => assert(at('drawn') === 1, 'page never loaded'));
