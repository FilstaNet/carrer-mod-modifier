'use strict';
// The game now loads the mod with the unified system on. Checks: an older two-tier save keeps playing as before, a World-editor edit of one of the
// unified system's clubs reaches a new career once, and the injector really turns the system on.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const STATE = path.join(__dirname, '..', 'src', 'engine', 'btier-state');
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 9; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

// an old save, made by a separate process with the system off
const file = path.join(os.tmpdir(), 'u64-oldsave-test.json');
const make = `const e=require(${JSON.stringify(STATE)}).wrapEngine(require(${JSON.stringify(path.join(APP, 'engine', 'league.js'))}),{events:require(${JSON.stringify(path.join(APP, 'engine', 'events.js'))})});
const real=require(${JSON.stringify(path.join(APP, 'data', 'rlcs-2027.json'))});let s=4;const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
const st=e.generateLeague({teamName:'Team Vitality',real,startDate:e.careerStartFor(2027),calendar:'rlcs',economy:'real'},r);for(let i=0;i<60;i++){const x=e.advance(st,r,'day');if(x.stopped==='matchday'){const f=e.fixtureById(st,x.fixtureId);if(f&&!f.played){e.simulateFixture(st,f,r);e.nextUserSeries(st,r,f.id)}}}
require('fs').writeFileSync(${JSON.stringify(file)},JSON.stringify(st));`;
const child = spawnSync(process.execPath, ['-e', make], { encoding: 'utf8', maxBuffer: 1 << 26 });
assert.strictEqual(child.status, 0, String(child.stderr).slice(-600));
const old = JSON.parse(fs.readFileSync(file, 'utf8'));
fs.unlinkSync(file);

const logs = [];
const engine = require(STATE).wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
assert(!old.u64 && old.tierB, 'a two-tier save');
const before = old.teams.filter((t) => !t.nation).length;
let ended = false;
for (let i = 0; i < 700 && !ended; i++) { const r = engine.advance(old, rand, 'day'); if (r.stopped === 'matchday') { const f = engine.fixtureById(old, r.fixtureId); if (f && !f.played) { engine.simulateFixture(old, f, rand); engine.nextUserSeries(old, rand, f.id); } } ended = r.stopped === 'season-end'; }
assert(ended, 'the old season finishes: ' + old.currentDate);
engine.startNextSeason(old, rand);
assert(!old.u64 && old.tierB && old.tierB.cups.length === 42, 'still two tiers with their cups');
assert.strictEqual(old.teams.filter((t) => !t.nation).length, before);
assert(!old.uxMajors.events.some((e) => e.playin || e.kind === 'challenger'), 'no Play-In or Challenger Cup in an old save');
assert(!old.teams.some((t) => t.orgless || t.u64Rank), 'no ranks or Orgless tags');

// World editor: rename one of the unified system's clubs and swap a player
const worldRules = require(path.join(APP, 'engine', 'world.js'));
require('../src/engine/btier-world').wrapWorld(worldRules, {});
const L = require('../src/engine/btier-loader');
const club = L.loadRaw(L.U64_FILE).regions.find((r) => r.id === 'eu').teams[0];
const refs = club.players.map((p) => 'r:' + club.name + '|' + p.name);
const w = worldRules.blankWorld('u', 2027);
w.teams[club.name] = { name: 'Edited Unified', abbrev: 'EDU', colors: ['#112233', '#445566'] };
w.players = [{ id: 'c9', name: 'Vvkqx', nation: club.players[0].nation, age: 19, rating: 63, potential: 70 }];
w.rosters[club.name] = ['c:c9', refs[1], refs[2]];
const ctx = { base: real, bases: { 2027: real }, reserved: new Set(), nations: new Set(real.regions.flatMap((r) => r.teams.flatMap((t) => t.players.map((p) => p.nation)))), fixedAbbrevs: {} };
const checked = worldRules.checkWorld(w, ctx);
assert.deepStrictEqual(checked.errors, []);
const st = engine.generateLeague({ teamName: 'Team Vitality', real: worldRules.applyWorld(real, checked.world), startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
assert(st.u64);
const everyone = [...st.teams.filter((t) => !t.nation).map((t) => t.name), ...Object.values(st.u64.reserve.orgs).flat().map((o) => o.name)];
assert.strictEqual(everyone.filter((n) => n === 'Edited Unified').length, 1, 'the edited club is there once');
assert(!everyone.includes(club.name), 'and not under its old name');
for (const r of L.REGIONS) assert.strictEqual(st.teams.filter((t) => t.region === r && !t.nation).length, 64, r);
const edited = st.teams.find((t) => t.name === 'Edited Unified');
assert(edited && edited.playerIds.some((id) => engine.playerById(st, id).name === 'Vvkqx'), 'with the new player');

// both loaders switch the system on
for (const f of ['inproc.js', 'main-hook.js']) assert(/wrapEngine\([^;]*u64: true/.test(fs.readFileSync(path.join(__dirname, '..', 'src', 'injector', f), 'utf8')), f + ' turns it on');
assert.deepStrictEqual(logs.filter((m) => /failed/.test(m)).slice(0, 3), []);
console.log('u64-switch: ok');
