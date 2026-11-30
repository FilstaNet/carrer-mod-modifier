'use strict';
// Bracket path: a finished run becomes your route through the group and the playoffs, in order, with real results; nothing before it ends.
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);

const page = { window: {}, console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-bracket-path-ui.js'), 'utf8'), page);
const B = page.window.__bpath;

const runs = new Map(); let early = 0;
const look = () => {
  const p = B.current(st);
  if (p && !runs.has(p.key)) runs.set(p.key, JSON.parse(JSON.stringify(p)));
  // while your next match is still to be played, the event offers nothing
  for (const e of st.events.concat(st.uxMajors.events)) {
    if (e.swiss || e.stage === 'done' || !(e.slots || []).some((s) => s.winner == null && (s.teamA === st.userTeamId || s.teamB === st.userTeamId))) continue;
    assert.strictEqual(B.pathOf(st, e), null, 'nothing mid-run: ' + e.name); early++;
  }
};
for (let i = 0; i < 250 && runs.size < 4; i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { look(); engine.simulateFixture(st, f, rand); look(); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  look();
}
assert(runs.size >= 3, 'runs offered: ' + runs.size);
assert(early > 0, 'a mid-run moment was checked');
for (const p of runs.values()) {
  assert(p.steps.length >= 2, p.name + ': a route');
  const ids = new Set(p.boxes.map((b) => b.id));
  assert.strictEqual(ids.size, p.boxes.length);
  assert(p.boxes.every((b) => b.links.every((l) => ids.has(l)) && b.x >= 0 && b.y >= 0 && b.x + 290 <= p.width + 1 && b.y + 96 <= p.height), p.name + ': every box on the board');
  for (const a of p.boxes) assert(!p.boxes.some((b) => b !== a && b.x === a.x && Math.abs(b.y - a.y) < 96), p.name + ': no boxes on top of each other');
  for (const s of p.steps) { assert(s.round, 'named round ' + s.id); assert(s.opponent != null && s.opponent !== st.userTeamId); assert(s.won ? s.mine > s.theirs : s.mine < s.theirs, p.name + ': score matches the result'); }
  assert.strictEqual(p.boxes.filter((b) => b.mine).length, p.steps.length);
  if (p.champion) assert(p.steps[p.steps.length - 1].won && /final/i.test(p.steps[p.steps.length - 1].round));
}
assert.strictEqual(B.current(Object.assign({}, st, { currentDate: '2027-12-01' })), null, 'the offer ends after a few days');
console.log('bracket path ok (' + [...runs.values()].map((p) => p.name + ': ' + p.steps.length + ' matches, ' + p.verdict).join('; ') + ')');
