'use strict';
// World editor in a 64-club career: a world may take a mod club's name, and a world from an older game version may list too many players.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const worldRules = require(path.join(APP, 'engine', 'world.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true });
require('../src/engine/btier-world').wrapWorld(worldRules, {});
const L = require('../src/engine/btier-loader');

const ctx = { base: real, bases: { 2027: real }, reserved: new Set(), nations: new Set(), fixedAbbrevs: engine.REAL_ABBREV };
const mod = (file) => L.flatten(L.loadRaw(file)).find((t) => t.homeRegion === 'eu');
const mods = [mod(L.EXTRA_FILE), mod(L.DEFAULT_FILE), mod(L.U64_FILE)];
const game = real.regions[0].teams.filter((t) => t.players.length === 3).slice(0, 4);
const rename = (name) => ({ name, abbrev: '', colors: ['#112233', '#445566'] });
const refs = (t) => t.players.map((p) => 'r:' + t.name + '|' + p.name);

const w = worldRules.blankWorld('t', 2027);
mods.forEach((m, i) => { w.teams[game[i].name] = rename(m.name.toUpperCase()); });
w.players = [{ id: 'c1', name: 'Zzyzx', age: 19, rating: 66 }];
w.rosters[game[3].name] = ['c:c1', ...refs(game[3])]; // four players for three places

const ck = worldRules.checkWorld(w, ctx);
assert.deepStrictEqual(ck.errors, []);
assert.deepStrictEqual(ck.world.rosters[game[3].name], ['c:c1', ...refs(game[3]).slice(0, 2)], 'the last player is left out');
assert.strictEqual(w.rosters[game[3].name].length, 4, 'the world handed in is not changed');

const applied = worldRules.applyWorld(real, ck.world);
let s = 7; const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const st = engine.generateLeague({ teamName: mods[0].name.toUpperCase(), real: applied, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
mods.forEach((m, i) => {
  const hits = st.teams.filter((t) => t.name.toLowerCase() === m.name.toLowerCase());
  assert.strictEqual(hits.length, 1, m.name + ' exists once');
  const names = hits[0].playerIds.map((id) => engine.playerById(st, id).name);
  assert.ok(game[i].players.every((p) => names.includes(p.name)), m.name + ' is the world\'s club');
});
assert.strictEqual(st.teams.filter((t) => t.region === 'eu' && !t.nation).length, 64);

// still an error: the mod club itself was edited, or two of the game's clubs share a name
const edited = worldRules.blankWorld('t', 2027);
edited.teams[game[0].name] = rename(mods[0].name);
edited.teams[mods[0].name] = rename(mods[0].name);
assert.ok(worldRules.checkWorld(edited, ctx).errors.length, 'an edited mod club does not give way');
const twice = worldRules.blankWorld('t', 2027);
twice.teams[game[0].name] = rename(game[1].name);
assert.ok(worldRules.checkWorld(twice, ctx).errors.length, 'the game\'s own clubs do not give way');

// a squad the game already accepts (one ref it ignores) is not trimmed
const stale = worldRules.blankWorld('t', 2027);
stale.players = w.players;
stale.rosters[game[3].name] = ['r:Gone|Nobody', 'c:c1', ...refs(game[3]).slice(0, 2)];
const sk = worldRules.checkWorld(stale, ctx);
assert.deepStrictEqual(sk.errors, []);
assert.deepStrictEqual(sk.world.rosters[game[3].name], ['c:c1', ...refs(game[3]).slice(0, 2)]);

// an edited reserve club (renamed, or only its squad changed) takes the place of an unedited mod club; free agents are not needed
const [renamed, squad] = L.flatten(L.loadRaw(L.U64_FILE)).filter((t) => t.homeRegion === 'eu').slice(-2);
const { poolReal } = require('../src/engine/u64-pool');
const { withExtraA } = require('../src/engine/btier-state');
const plain = poolReal(withExtraA(real));
assert.ok([renamed, squad].every((t) => plain.reserve.some((x) => x.name === t.name)), 'sanity: both start in the reserve');
const rw = worldRules.blankWorld('t', 2027);
rw.teams[renamed.name] = rename('Promoted Club');
rw.players = w.players;
rw.rosters[squad.name] = ['c:c1', ...refs(squad).slice(1)];
const rk = worldRules.checkWorld(rw, ctx);
assert.deepStrictEqual(rk.errors, []);
const ra = worldRules.applyWorld(real, rk.world);
const pool = poolReal(ra);
assert.strictEqual(pool.mods.length, plain.mods.length);
assert.strictEqual(pool.reserve.length, plain.reserve.length);
const out = plain.mods.filter((t) => !pool.mods.some((x) => x.name === t.name));
assert.ok(out.length === 2 && out.every((t) => t.homeRegion === 'eu' && pool.reserve.some((x) => x.name === t.name)), 'two unedited clubs moved to the reserve');
const rs = engine.generateLeague({ teamName: 'Promoted Club', real: ra, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
assert.strictEqual(rs.teams.filter((t) => t.region === 'eu' && !t.nation).length, 64);
assert.ok(rs.teams.some((t) => t.name === 'Promoted Club'));
const sq = rs.teams.find((t) => t.name === squad.name);
assert.ok(sq && sq.playerIds.some((id) => engine.playerById(rs, id).name === 'Zzyzx'), 'the squad edit reaches the career');
assert.ok(engine.clubPreview(ra).find((r) => r.id === 'eu').clubs.some((c) => c.name === 'Promoted Club'), 'and the new-career list');
console.log('u64-world ok');
