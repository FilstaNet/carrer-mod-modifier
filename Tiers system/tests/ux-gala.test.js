'use strict';
// Awards Night: planned after Worlds, the long skip stops on it, nominees are real, rewards are paid once, nothing is lost if skipped.
const assert = require('assert');
const path = require('path');

const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const gala = engine.uxGala;
assert(gala, 'installed');
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
let st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const night = () => gala.current(st);
const worlds = () => st.events.find((e) => e.kind === 'worlds');
assert(night() && night().status === 'planned', 'on the calendar from the start');
assert(night().date > worlds().endDate && engine.uxClub.busy(st).iv.some(([a, , k]) => a === night().date && k === 'tiny'), 'after Worlds, and its day is taken');

// play the season with the long skip only: it has to stop on the evening
const skip = () => { const r = engine.advance(st, rand, 'next'); if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } } st.sacked = false; st.boardPressure = 0; return r; };
let r = {};
for (let i = 0; i < 600 && night().status === 'planned' && r.stopped !== 'season-end'; i++) r = skip();
assert.strictEqual(night().status, 'open', 'the night opened');
assert.strictEqual(st.currentDate, night().date, 'the skip stopped on the evening');
assert.strictEqual(r.stopped, 'day');
assert(st.inbox.some((m) => m.title === 'Awards Night is tonight'));

const awards = night().awards, ids = awards.map((a) => a.id);
for (const id of ['wall', 'playmaker', 'scorer', 'team', 'club', 'poty']) assert(ids.includes(id), 'award ' + id);
assert.strictEqual(ids[ids.length - 1], 'poty', 'Player of the Year closes the night');
for (const a of awards) {
  assert(a.nominees.length >= 1 && a.nominees.length <= 3, a.id);
  if (a.kind !== 'team') assert(a.nominees[a.winner], a.id + ' has a winner');
  for (const n of a.nominees) { assert(engine.teamById(st, n.teamId), 'a real club'); assert(n.value && !/undefined|NaN/.test(n.value), a.id + ': ' + n.value); }
}
// the jury: three clubs per award, no club with more than two single awards, nobody with two player awards, the same every time
const spread = (list) => {
  const clubs = new Map(), players = [];
  for (const a of list) {
    assert.strictEqual(new Set(a.nominees.map((n) => n.teamId)).size, a.nominees.length, a.id + ': nominees from different clubs');
    if (a.kind === 'team') continue;
    const w = a.nominees[a.winner]; clubs.set(w.teamId, (clubs.get(w.teamId) || 0) + 1); if (w.playerId != null) players.push(w.playerId);
  }
  assert(Math.max(...clubs.values()) <= 2, 'no club takes more than two');
  assert.strictEqual(new Set(players).size, players.length, 'one player award each');
  assert(clubs.size >= 4, 'at least four winning clubs, got ' + clubs.size);
  return clubs.size;
};
spread(awards);
assert.strictEqual(JSON.stringify(gala.nominees(st)), JSON.stringify(gala.nominees(JSON.parse(JSON.stringify(st)))), 'the same save, the same winners');
const star = engine.uxAwards.ranking(st, true)[0].p.id;
let missed = 0;
for (let career = 0; career < 24; career++) { // the same season judged by other juries: the favourite does not always win
  const list = gala.nominees(Object.assign({}, st, { userTeamId: career }));
  spread(list);
  const p = list.find((a) => a.id === 'poty');
  assert(p.nominees.some((n) => n.playerId === star), 'the best player of the season is nominated');
  if (p.nominees[p.winner].playerId !== star) missed++;
}
assert(missed > 0 && missed < 18, 'the best player often wins, not always (missed ' + missed + ' of 24)');
const poty = awards.find((a) => a.id === 'poty');

// finish: bad choices are ignored, rewards come once
const snapshot = JSON.stringify(st);
const me = () => engine.teamById(st, st.userTeamId);
const budget = me().budget;
const out = engine.placeBet(st, 'uxg:' + JSON.stringify({ arrival: 'suits', speech: 'nonsense' }));
assert(out.ok && out.result.arrival === 'suits' && out.result.speech === null);
const mineMoney = out.result.wins.reduce((a, w) => a + gala.PRIZES[w.id].money, 0);
assert.strictEqual(out.result.money, mineMoney);
assert.strictEqual(me().budget - budget, mineMoney, 'the club is paid what it won');
assert(out.result.wins.length > 0, 'the top club of the career wins something');
assert.strictEqual(engine.placeBet(st, 'uxg:{}').ok, false, 'only once');
assert.strictEqual(engine.uxAwards.ens(st).poty.filter((x) => x.season === st.season).length, 1);

// a speech for a win needs a win
st = JSON.parse(snapshot);
assert.strictEqual(engine.placeBet(st, 'uxg:' + JSON.stringify({ speech: 'promise' })).result.speech, null);
st = JSON.parse(snapshot);
assert.strictEqual(engine.placeBet(st, 'uxg:' + JSON.stringify({ speech: 'team' })).result.speech, 'team');

// skipped: the season change settles it, one Player of the Year, and the next night is planned
st = JSON.parse(snapshot);
const season = st.season;
engine.startNextSeason(st, rand);
const old = st.uxGala.nights.find((n) => n.season === season);
assert(old.status === 'done' && old.result.arrival === null, 'settled without the player');
assert.strictEqual(engine.uxAwards.ens(st).poty.filter((x) => x.season === season).length, 1);
assert(night() && night().season === season + 1 && night().status === 'planned' && night().date > st.currentDate, 'next year is planned');

// the Normal Player Career stays the plain game
const plain = { mode: 'player', teams: [], players: [], events: [{ kind: 'worlds', endDate: '2027-09-20' }], season: 1, currentDate: '2027-01-01' };
gala.plan(plain);
try { engine.startNextSeason(plain, rand); } catch (e) { /* the stand-in is not a whole career */ }
console.log('awards night ok (' + awards.length + ' awards, ' + out.result.wins.length + ' for the user)');
