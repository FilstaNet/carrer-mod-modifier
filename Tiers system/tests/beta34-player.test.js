'use strict';
// beta.34 Player Career: it plays the unmodified game, a new one included (no tournaments of ours). Also the calendar,
// Academy and Tier B duel rules of that update.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const file = path.join(APP, 'engine', 'league.js');
const ev = require(path.join(APP, 'engine', 'events.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const plain = require(file);
delete require.cache[require.resolve(file)];
const engine = require('../src/engine/btier-state').wrapEngine(require(file), { events: ev, u64: true, social: false, log: (m) => assert(!/failed/.test(m), m) });
const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const config = (E, extra) => ({ teamName: 'Team Vitality', real: JSON.parse(JSON.stringify(real)), startDate: E.careerStartFor(2027), calendar: 'rlcs', economy: 'real', ...extra });

// ---------- a Player Career saved on the unmodified game keeps playing it (without the Y features, which add to it) ----------
const play = (E, st, rand, days) => {
  for (let i = 0; i < days; i++) {
    const r = E.advance(st, rand, 'day');
    if (r.stopped === 'matchday') { const f = E.fixtureById(st, r.fixtureId); if (f && !f.played) { E.simulateFixture(st, f, rand); E.nextUserSeries(st, rand, f.id); } }
    if (r.stopped === 'season-end') E.startNextSeason(st, rand);
  }
  return st;
};
// the ceremonies and the Season Almanac run in this career too (user's choice, 2026-11-29 / 30); what they keep is their own, the game's part stays untouched
const CEREMONY = ['uxAwards', 'uxCabinet', 'uxStand', 'uxGala', 'uxAlmanac'];
const playerCfg = (E, extra) => config(E, { mode: 'player', playerName: 'Probe', playerRating: 70, ...extra });
const saved = JSON.stringify(plain.generateLeague(playerCfg(plain), mkRand(7)));
const run = (E) => JSON.parse(JSON.stringify(play(E, JSON.parse(saved), mkRand(9), 120), (k, v) => (['createdAt', 'savedAt', 'playerTalk', 'playerTick', 'talkPct', ...CEREMONY].includes(k) ? undefined : v)));
assert.deepStrictEqual(run(engine), run(plain));

// ---------- a new Player Career is the game's too ----------
const fresh = (E) => JSON.parse(JSON.stringify(play(E, E.generateLeague(playerCfg(E), mkRand(7)), mkRand(9), 120), (k, v) => (['createdAt', 'savedAt', 'playerTalk', 'playerTick', 'talkPct', ...CEREMONY].includes(k) ? undefined : v)));
assert.deepStrictEqual(fresh(engine), fresh(plain));
// ...and the new-career list carries the game's clubs with the game's figures for it
const list = engine.clubPreview(real);
for (const r of plain.clubPreview(real)) {
  const mod = list.find((x) => x.id === r.id).clubs.filter((c) => c.game);
  assert.deepStrictEqual(mod.map((c) => c.name).sort(), r.clubs.map((c) => c.name).sort(), r.id);
  assert.strictEqual(mod.find((c) => c.name === r.clubs[0].name).game.budget, r.clubs[0].budget);
}

// ---------- Extended Player Career: the 64-club pool, chosen on the new-career screen ----------
const opened = engine.openToPlayer(() => { throw new Error('the game handler must not be asked'); });
assert(opened(null, { kind: 'uxc:{"a":"newmode","ext":1}' }).ok);
const big = engine.generateLeague(playerCfg(engine), mkRand(7));
assert(big.u64 && big.mode === 'player' && big.teams.filter((t) => t.region === engine.teamById(big, big.userTeamId).region).length >= 64);
assert(opened(null, { kind: 'uxc:{"a":"newmode","ext":0}' }).ok && !engine.generateLeague(playerCfg(engine), mkRand(7)).u64);

// ---------- manager careers: no Tier B duel Opens ----------
const m = engine.generateLeague(config(engine), mkRand(7));
assert(m.duels.events.length && m.duels.events.every((e) => !/_b$/.test(e.regionId || '')));
const old = require(file); // already wrapped; a two-tier career comes from a wrapper without the unified pool
assert(old === engine);
delete require.cache[require.resolve(file)];
const two = require('../src/engine/btier-state').wrapEngine(require(file), { events: ev });
const bName = two.clubPreview(real).find((r) => r.id === 'eu_b').clubs[0].name;
for (const [teamName, kept] of [['Team Vitality', []], [bName, ['eu_b']]]) {
  const st = two.generateLeague({ ...config(two), teamName }, mkRand(7));
  assert.deepStrictEqual([...new Set(st.duels.events.map((e) => e.regionId).filter((id) => /_b$/.test(id || '')))], kept, teamName);
}

// ---------- calendar and Academy ----------
const home = engine.teamById(m, m.userTeamId).region, open = m.duels.events.find((e) => e.regionId === home);
const cal = engine.placeBet(m, 'uxc:' + JSON.stringify({ a: 'windows', len: 1, count: 1 }), 0, 0, 0);
assert(cal.busy.some((b) => b[0] === open.startDate && b[1] === open.endDate), 'the 1v1 / 2v2 Open blocks its days');
const academy = require('../src/engine/academy');
const grown = (fade) => {
  const p = { id: 1, rating: 80, potential: 80 }, st = { players: [p], academy: { session: { active: true, days: 10, slots: [1, 1], rewarded: false } } };
  academy.finish(st, null, 5, fade);
  return p.ratingExact;
};
assert(grown() <= 81, 'older game: stops at potential + 1');
assert(grown(() => 1) > 81, 'beta.34: no hard stop, the fade slows it instead');
assert.strictEqual(grown(() => 0), 80);

// ---------- the page: a player career on the game gets the game's screens and clubs ----------
const page = vm.createContext({ console });
vm.runInContext(`var window=globalThis; let S={career:{},player:null}, preMode='manager', preClub=3;
var preRegions=[{clubs:[{name:'a',u64Rank:1,budget:1,game:{budget:9}},{name:'b',u64Rank:41,orgless:true}]}];
function preRegionNow(){return preRegions[0]} function topbarHtml(){return 'game'} function statsViewHtml(){return 'game'}
window.__gameFns={topbarHtml, statsViewHtml, preRegionNow}; topbarHtml=function(){return 'mod'}; statsViewHtml=function(){return 'mod'};`, page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'player-vanilla-ui.js'), 'utf8'), page);
const at = (code) => vm.runInContext(code, page);
assert.strictEqual(at('topbarHtml()'), 'mod');
at('S.player={}'); assert.strictEqual(at('topbarHtml()'), 'game'); assert.strictEqual(at('statsViewHtml()'), 'mod', 'Matches stays');
at('S.career.u64={}'); assert.strictEqual(at('topbarHtml()'), 'mod', 'an older unified player save keeps the mod');
at('S.career={tierB:{}}'); assert.strictEqual(at('topbarHtml()'), 'mod', 'an older modded player save keeps the mod');
at('S={}; preMode="player"'); assert.strictEqual(at('topbarHtml()'), 'game');
assert.deepStrictEqual(JSON.parse(at('JSON.stringify(preRegionNow().clubs.map(c=>[c.name,c.budget,c.u64Rank]))')), [['a', 9, 0]]);
assert.strictEqual(at('preClub'), 0);
at('preMode="manager"'); assert.strictEqual(at('preRegionNow().clubs.length'), 2);
console.log('beta.34 player career ok');
