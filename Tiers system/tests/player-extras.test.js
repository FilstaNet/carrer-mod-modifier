'use strict';
// Player Career betting and content creators: the player's wallet pays and is paid, the club's money is untouched, no bet
// on the own club, and the game's player check lets one call pass.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true, social: false, log: (m) => assert(!/failed/.test(m), m) });
const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const rand = mkRand(7);
const st = engine.generateLeague({ teamName: 'Team Vitality', real: JSON.parse(JSON.stringify(real)), startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', mode: 'player', playerName: 'Probe', playerRating: 80 }, rand);
const club = () => engine.teamById(st, st.userTeamId);
const day = () => {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { const f = engine.fixtureById(st, r.fixtureId); if (f && !f.played) { engine.simulateFixture(st, f, rand); engine.nextUserSeries(st, rand, f.id); } }
};

// ---------- betting ----------
st.wallet = { balance: 100000 };
let card = null;
for (let i = 0; i < 200 && !card; i++) { card = engine.betBook(st).cards.find((c) => c.kind === 'match'); if (!card) day(); }
assert(card, 'a match to bet on');
const book = engine.betBook(st);
assert.strictEqual(book.budget, st.wallet.balance, 'the book shows the wallet');
assert(book.cards.every((c) => c.kind !== 'match' || (c.homeId !== st.userTeamId && c.awayId !== st.userTeamId)), 'no own match on the board');
const before = { budget: club().budget, wallet: st.wallet.balance };
const own = st.fixtures.find((f) => !f.played && (f.homeId === st.userTeamId || f.awayId === st.userTeamId));
if (own) assert(/own club/.test(engine.placeBet(st, 'match', own.id, own.homeId, book.min).error), 'own match refused');
assert(/own club/.test(engine.placeBet(st, 'mp:' + card.ref + '.1,' + (own ? own.id : card.ref) + '.1', 0, 0, book.min).error) || !own, 'own match refused in a parlay');
assert(/more than|caps/.test(engine.placeBet(st, 'match', card.ref, card.homeId, st.wallet.balance * 2).error), 'limits follow the wallet');
const r = engine.placeBet(st, 'match', card.ref, card.homeId, book.min);
assert(r.ok, r.error);
assert.strictEqual(st.wallet.balance, before.wallet - book.min);
assert.strictEqual(club().budget, before.budget, 'the club pays nothing');
assert(!(st.ledger || []).some((x) => /^bet/.test(x.kind)));
// win or lose, the payout goes to the wallet
const placed = (st.bets || []).concat(st.uxBets || []);
const at = st.wallet.balance - (st.playerTestSalary || 0);
for (let i = 0; i < 60 && placed.some((b) => !b.settled); i++) day();
engine.betBook(st);
assert(placed.every((b) => b.settled && b.paid), 'settled and collected');
assert(st.wallet.balance >= at + placed.reduce((a, b) => a + b.returned, 0), 'returns reach the wallet');
assert(!(st.ledger || []).some((x) => /^bet/.test(x.kind)));
assert(!engine.placeBet(st, 'uxc:{"a":"invite"}', 0, 0, 0).ok, 'manager commands stay closed');

// ---------- content creators ----------
const rich = 5000000;
const list = engine.creatorList();
const cheap = list.slice().sort((a, b) => a.followers - b.followers);
const wageBudget = club().wageBudget;
let signed = null;
st.wallet.balance = rich;
engine.playerById(st, st.userPlayerId).wage = 200000;
for (const c of cheap) {
  if (!engine.openDm(st, c.id).ok) continue;
  assert(/work with you/.test(engine.dmFor(st, c.id).msgs[0].text));
  for (let i = 0; i < 6 && engine.dmFor(st, c.id).stage === 'waiting'; i++) day();
  if (engine.dmFor(st, c.id).stage !== 'asking') continue;
  const x = engine.dmAccept(st, c.id);
  assert(x.ok, x.error);
  signed = c;
  break;
}
assert(signed, 'a creator signed');
assert.strictEqual(club().wageBudget, wageBudget, 'the club wage budget is as it was');
const wage = engine.signedCreators(st)[0].wage, me = engine.playerById(st, st.userPlayerId);
const w0 = st.wallet.balance, f0 = me.followers || 0;
for (let i = 0; i < 14; i++) day();
assert(st.wallet.balance <= w0 - 2 * wage + 2 * engine.drillShop(st).salary, 'paid weekly from the wallet');
assert((me.followers || 0) > f0, 'followers for the player');
st.wallet.balance = 0;
engine.playerById(st, st.userPlayerId).wage = 0;
for (let i = 0; i < 8; i++) day();
assert.strictEqual(engine.signedCreators(st).length, 0, 'leaves when unpaid');
assert(st.inbox.some((m) => / has left$/.test(m.title)));
// no pay, no room
const other = cheap.find((c) => c.id !== signed.id && engine.openDm(st, c.id).ok);
for (let i = 0; i < 6 && engine.dmFor(st, other.id).stage === 'waiting'; i++) day();
if (engine.dmFor(st, other.id).stage === 'asking') assert(!engine.dmAccept(st, other.id).ok);

// ---------- the main process check ----------
assert(engine.isPlayerCareer(st));
const handler = engine.openToPlayer(() => [engine.isPlayerCareer(st), engine.isPlayerCareer(st)]);
assert.deepStrictEqual(handler(), [false, true], 'only the first check passes');
assert(engine.isPlayerCareer(st));
console.log('player extras ok');
