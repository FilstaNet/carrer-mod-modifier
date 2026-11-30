'use strict';
// Trophy cabinet: every title your club wins stays after the season change, once; shelves, awards and "new" trophies on the page.
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const rules = require('../src/engine/ux-trophies');
assert(engine.uxTrophies, 'installed');
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const won = new Set();
for (let i = 0; i < 700; i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  for (const e of st.events.concat(st.uxMajors.events)) if (!e.swiss && e.stage === 'done' && e.championId === st.userTeamId) won.add(st.season + ':' + e.name);
  if (r.stopped === 'season-end') break;
}
assert(won.size >= 2, 'a winning season: ' + won.size);
const before = st.uxCabinet.items.map((t) => t.season + ':' + t.name).sort();
assert.deepStrictEqual(before, [...won].sort(), 'every title once');
engine.startNextSeason(st, rand);
assert.deepStrictEqual(rules.collect(st).map((t) => t.season + ':' + t.name).sort(), before, 'still there after the season change');
assert(st.uxCabinet.items.every((t) => t.k && t.date && t.teamId === st.userTeamId));
assert.strictEqual(rules.kindOf({ mode: 2, kind: 'finals' }), 'worlds2v2');
assert.strictEqual(rules.kindOf({ kind: 'challenger', winter: true }), 'winter');
assert.strictEqual(rules.kindOf({ kind: 'swiss', swiss: true }), null);

const page = { window: { __cabinetRules: rules }, console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-cabinet-ui.js'), 'utf8'), page);
const B = page.window.__cabinet;
const career = Object.assign({}, st, { uxGala: { nights: [{ season: 1, date: '2027-10-01', status: 'done', awards: [{ id: 'poty', kind: 'player', winner: 1, nominees: [{ name: 'A', mine: false }, { name: 'B', mine: true, teamId: st.userTeamId }] }, { id: 'club', kind: 'club', winner: 0, nominees: [{ name: 'Other', mine: false }] }] }] } });
const list = B.items(career);
assert.strictEqual(list.filter((t) => t.k === 'award').map((t) => t.who).join(), 'B', 'only your awards');
const shelves = B.shelves(list);
assert.strictEqual(shelves.flat().reduce((n, bay) => n + bay.items.length, 0), list.length, 'every trophy has a place');
const last = list.filter((t) => t.k !== 'award').pop(), now = { currentDate: last.date, userRegion: st.userRegion };
const fresh = B.fresh(now, list, []);
assert(fresh.some((t) => t.key === last.key), 'just won: new');
assert.strictEqual(B.fresh({ currentDate: '2030-01-01' }, list, []).length, 0, 'old wins are not announced');
assert(!B.fresh(now, list, [[st.userRegion, last.teamId, last.key, last.date].join('|')]).some((t) => t.key === last.key), 'watched once');
for (const k of shelves.flat().map((b) => b.k).concat('open1v1', 'open2v2', 'worlds1v1', 'worlds2v2')) assert(/^<svg[\s\S]*<\/svg>$/.test(B.svg(k)) && !/undefined|NaN/.test(B.svg(k)), 'art for ' + k);
console.log('trophy cabinet ok (' + won.size + ' titles kept)');
