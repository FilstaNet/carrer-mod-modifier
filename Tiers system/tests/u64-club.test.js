'use strict';
// Orgless clubs, the sponsor signing and the unified board.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const C = require('../src/engine/u64-club');
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 11; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const eu = engine.clubPreview(real).find((r) => r.id === 'eu');
const gen = (rank) => engine.generateLeague({ teamName: eu.clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const me = (s) => engine.teamById(s, s.userTeamId);
const squad = (s) => me(s).playerIds.map((id) => engine.playerById(s, id));
const day = (s) => { const r = engine.advance(s, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(s, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); } } return r; };

// ---------- numbers ----------
assert.deepStrictEqual([1, 12, 13, 32, 33, 64].map(C.levelOfRank), ['top', 'top', 'mid', 'mid', 'entry', 'entry']);
assert.deepStrictEqual([3, 2, 1, 0].map((m) => C.pressureFor(m, 2)), [-2, -1, 1.5, 2.5]);
assert.deepStrictEqual([41, 64].map((r) => C.grantFor(r, 100000)), [100000, 150000]);

// ---------- an Orgless career ----------
const s = gen(64);
assert(me(s).orgless && me(s).u64Start === me(s).budget && me(s).u64Grant > 0);
const bill = () => squad(s).reduce((a, p) => a + p.wage, 0);
assert(bill() > 0 && me(s).wageBudget >= bill() + C.WAGE_ROOM && me(s).wageBudget < 5000 && !s.staff.length, 'real wages from a small budget, no staff: ' + bill() + ' / ' + me(s).wageBudget);
assert(!s.inbox.some((m) => m.type === 'board'), 'no board');
assert(s.inbox.some((m) => m.title === 'You are on your own'));
assert.strictEqual(engine.boardSummary(s).u64.orgless, true);
const target = s.players.find((p) => { const t = engine.teamById(s, p.teamId); return t && t.region === 'eu' && t.id !== s.userTeamId; });
for (const [name, r] of [['buyFacility', engine.buyFacility(s, 1)], ['hire a scout', engine.placeBet(s, 'uxc:' + JSON.stringify({ a: 'staffhire', cid: 1 }), 0, 0, 0)], ['host', engine.placeBet(s, 'uxc:' + JSON.stringify({ a: 'host' }), 0, 0, 0)]]) {
  assert(r && r.ok === false && /no organisation/.test(r.error), name + ' refused: ' + JSON.stringify(r));
}
assert(!/no organisation/.test(engine.makeOffer(s, target.id, 1, 1).error || ''), 'bids reach the game');
// signing a free agent with a full squad: asked with a wage inside the budget, he joins and is paid
{
  const c = JSON.parse(JSON.stringify(s));
  const room = engine.wageRoom(c);
  const free = c.players.filter((p) => p.teamId < 0 && !p.retired && p.home === 'eu').sort((x, y) => x.rating - y.rating).slice(0, 40);
  let signed = null, last = null;
  for (const p of free) {
    const ask = engine.contractInfo(c, 'free', p.id, rand);
    assert(!/no organisation/.test(ask.error || ''), 'talks open');
    if (ask.error) { last = ask; continue; }
    last = engine.attemptContract(c, 'free', p.id, room, 1, rand);
    assert(!/no organisation/.test((last && last.error) || ''), 'not refused as Orgless');
    for (let i = 0; i < 10 && !me(c).playerIds.includes(p.id); i++) day(c);
    if (me(c).playerIds.includes(p.id)) { signed = p.id; break; }
  }
  assert(signed != null, 'a free agent joins a full Orgless squad; last answer ' + JSON.stringify(last));
  const p = engine.playerById(c, signed);
  assert(p.wage > 0 && engine.wageRoom(c) >= 0, 'he is paid, inside the budget: ' + p.wage);
  console.log('signed a free agent for', p.wage, 'a week, room was', room);
  // a listed player can be sold; an unlisted one gets no bids
  engine.setTransferListed(c, signed, true);
  assert(engine.playerById(c, signed).transferListed, 'listed');
}
// a career made under the old rule (no wages, placeholder budget) is repaired on the next day
{
  const c = JSON.parse(JSON.stringify(s)), t2 = me(c);
  const was = t2.playerIds.map((id) => engine.playerById(c, id).wage);
  delete t2.u64Covered; const money = t2.budget;
  t2.u64WageBudget = 500; t2.wageBudget = 1e7;
  for (const id of t2.playerIds) { const p = engine.playerById(c, id); p.u64Wage = p.wage || undefined; p.wage = 0; }
  engine.u64Club.enforce(c);
  assert.deepStrictEqual(t2.playerIds.map((id) => engine.playerById(c, id).wage), was);
  assert(t2.wageBudget < 5000 && t2.u64WageBudget == null);
  engine.u64Club.enforce(c);
  assert.strictEqual(t2.budget, money + require('../src/engine/u64-pool').SEASON_WAGES, 'an older career gets the wage money once');
}
const squad0 = me(s).lineup.slice().sort().join();
// a season: the budget only moves by what comes in, nobody is sacked, no wages, nobody leaves
const careful = JSON.parse(JSON.stringify(s));
let ended = false, signedDuring = false;
for (let i = 0; i < 700 && !ended; i++) {
  ended = day(careful).stopped === 'season-end';
  if (!me(careful).orgless) { signedDuring = true; break; }
  assert(!careful.sacked && !careful.boardPressure, 'no board while Orgless');
}
if (!signedDuring) {
  assert((careful.ledger || []).some((x) => x.kind === 'wages' && x.amount < 0), 'wages are charged');
  assert(me(careful).budget >= 0, 'the season ends without debt: ' + me(careful).budget);
  console.log('Orgless money: start', me(s).budget, '| after the season', me(careful).budget);
  const start = me(careful).u64Start;
  me(careful).budget += 999999;
  engine.startNextSeason(careful, rand);
  if (me(careful).orgless) {
    assert.strictEqual(me(careful).budget, start, 'a fresh budget, nothing carried over');
    assert(squad0.split(',').every((id) => me(careful).playerIds.includes(Number(id))), 'the starting three renew');
    assert(me(careful).wageBudget < 5000 && !careful.staff.length);
  }
}
console.log('Orgless season: signed during it', signedDuring);

// ---------- two Top 32 finishes in one season: AI clubs sign, the user waits for offers ----------
{
  const c = JSON.parse(JSON.stringify(s));
  const open = c.events.filter((e) => e.kind === 'open');
  const t = me(c), ai = c.teams.find((x) => x.orgless && x.region === 'na' && x.id !== t.id);
  const swiss = (o, region) => c.uxMajors.events.find((e) => e.swiss && !e.playin && e.openId === o.id && e.region === region);
  const finishOpen = (o, ids) => { for (const [id, region] of ids) { const e = swiss(o, region); e.stage = 'done'; e.field = [id]; e.counted = false; } o.stage = 'done'; engine.u64Club.countTop32(c); };
  const budget = t.budget, grant = t.u64Grant, wages = squad(c).map((p) => p.wage);
  finishOpen(open[0], [[t.id, 'eu'], [ai.id, 'na']]);
  assert(t.orgless && ai.orgless && t.u64Top32.n === 1, 'one is not enough');
  open[1].season = c.season;
  finishOpen(open[1], [[t.id, 'eu'], [ai.id, 'na']]);
  assert(t.orgless && !ai.orgless && ai.signed.split === 1, 'the AI club signs, the user does not yet');
  assert(c.u64.offers && c.u64.offers.list.length, 'offers right after the second Top 32');
  c.u64.offers = null;
  engine.u64Club.sign(c, t, 1);
  assert.strictEqual(t.budget, budget + grant);
  assert.deepStrictEqual(squad(c).map((p) => p.wage), wages, 'wages unchanged');
  assert(c.inbox.some((m) => /organisation signs/.test(m.title)));
  assert.strictEqual(engine.u64Club.level(c), 'entry');
  assert.strictEqual(engine.boardSummary(c).events.filter((e) => e.split === 1).length, 0, 'targets only from the next split');
  assert.strictEqual(engine.boardSummary(c).events.length, 3);
  const r = engine.makeOffer(c, target.id, 1, 1);
  assert(!/no organisation/.test(r.error || ''), 'transfers stay open');
  assert(!/no organisation/.test((engine.buyFacility(c, 1) || {}).error || ''), 'facilities open');
  // counter resets each season
  const other = c.teams.find((x) => x.orgless && x.region === 'sam');
  other.u64Top32 = { season: c.season - 1, n: 1 };
  finishOpen(open[2], [[other.id, 'sam']]);
  assert(other.orgless && other.u64Top32.n === 1, 'last season does not count');
}

// ---------- sponsor offers at the new season ----------
{
  const ids = (n, best) => C.offersFor({ n, best }, 100000).map((o) => o.id).join();
  assert.deepStrictEqual([ids(1, 5), ids(2, 30), ids(3, 20), ids(2, 16), ids(3, 8)], ['', 'local', 'local,regional', 'local,national', 'local,regional,national,elite']);
  const c = JSON.parse(JSON.stringify(s));
  engine.u64Club.makeOffers(c, { n: 3, best: 12 });
  assert(c.u64.offers.list.length === 3 && c.inbox.some((m) => /Sponsor offers for .*: 3/.test(m.title)), 'offers and a mail');
  assert(me(c).orgless, 'nothing signed by itself');
  const act = (st, a) => engine.placeBet(st, 'u64:' + JSON.stringify(a), 0, 0, 0);
  const no = JSON.parse(JSON.stringify(c));
  assert(act(no, { a: 'decline' }).ok && !no.u64.offers && me(no).orgless);
  assert.strictEqual(act(c, { a: 'accept', id: 'elite' }).ok, false, 'not offered');
  const budget = me(c).budget, o = c.u64.offers.list.find((x) => x.id === 'national');
  assert(act(c, { a: 'accept', id: 'national' }).ok);
  assert(!me(c).orgless && !c.u64.offers && me(c).budget === budget + o.grant);
  assert(engine.u64Club.level(c) === 'high' && engine.boardSummary(c).events.length === 6 && engine.boardDetail(c).domestic.target === 16, 'its target, from split 1');
  for (const e of c.events.filter((x) => x.kind === 'open' && x.split === 1)) { e.stage = 'done'; e.swOut = true; e.standings = [{ teamId: c.userTeamId, placement: 10 }]; }
  for (const e of c.uxMajors.events) if (e.kind === 'challenger') e.stage = 'done';
  const had = me(c).budget;
  engine.u64Club.judge(c);
  assert.strictEqual(me(c).budget, had + o.bonus, 'split bonus');
}

// ---------- the Winter Cup ----------
{
  const w = s.uxMajors.events.filter((e) => e.winter);
  assert(w.length === 7 && w.every((e) => e.startDate.endsWith("-12-05")), "one per region in December: " + JSON.stringify([w.map((e) => e.startDate), s.currentDate, s.events[0].startDate, s.uxMajors.winter]));
  const c = gen(20);
  for (let i = 0; i < 90 && !c.uxMajors.events.some((e) => e.winter && e.region === 'eu' && e.stage === 'done'); i++) day(c);
  const cup = c.uxMajors.events.find((e) => e.winter && e.region === 'eu');
  assert(cup.stage === 'done' && !cup.skipped && cup.field.length === 32 && cup.field.includes(c.userTeamId), 'played: ' + cup.stage);
  const first = cup.standings.find((x) => x.placement === 1);
  assert(first.prize === 2 * engine.uxSwiss.exitPrize(c, 'eu') && cup.standings.every((x) => !x.points), 'money only: ' + first.prize);
  console.log('winter cup: winner prize', first.prize);
}

// ---------- the board of an organisation ----------
{
  const b = gen(25);
  assert(!me(b).orgless);
  assert.strictEqual(engine.boardSummary(b).u64.level, 'mid');
  assert.strictEqual(b.boardExpect.domestic, 0, 'the game judges no Open itself');
  const first = engine.boardDetail(b);
  assert(first.domestic.judged && first.domestic.target === 32 && first.domestic.splits.length === 2 && first.domestic.status === 'on' && first.levels.domestic === 4, 'the tile shows the target: ' + JSON.stringify(first.domestic).slice(0, 200));
  assert(b.inbox.some((m) => /Top 32 in the Open/.test(m.body) && /Welcome/.test(m.title + m.body)), 'the welcome mail states the real target');
  assert(!b.inbox.some((m) => /top-\d+ finish/.test(m.body)));
  const verdicts = () => b.inbox.filter((m) => m.type === 'board' && /split \d/.test(m.title));
  for (let i = 0; i < 400 && !Object.keys(b.u64.board.judged).length; i++) { day(b); if (b.sacked) break; }
  assert.strictEqual(Object.keys(b.u64.board.judged).length, 1, 'split 1 judged once');
  const rows = engine.boardSummary(b).events.filter((e) => e.split === 1);
  const met = rows.filter((e) => e.met).length;
  const tile = engine.boardDetail(b).domestic.splits.find((x) => x.split === 1);
  assert(tile.met === met && tile.status === (met >= 2 ? 'met' : 'missed') && tile.rows.every((r) => r.done && typeof r.met === 'boolean'), 'split 1 on the tile');
  assert.strictEqual(b.boardPressure, Math.max(0, C.pressureFor(met, 2)), 'pressure from ' + met + ' of 3');
  assert.strictEqual(verdicts().length, 1);
  day(b);
  assert.strictEqual(verdicts().length, 1, 'no second verdict');
  console.log('mid club split 1: met', met, 'of 3, pressure', b.boardPressure);
  b.boardPressure = 5; b.u64.board.judged = {};
  for (const o of b.events.filter((e) => e.kind === 'open' && e.split === 1)) for (const row of o.standings) if (row.teamId === b.userTeamId) row.placement = 64;
  engine.u64Club.judge(b);
  assert(b.sacked && /terminated/.test(b.sackedReason), 'repeated failure ends the job');
}
assert.deepStrictEqual(logs.filter((m) => /failed/.test(m)).slice(0, 3), []);
console.log('u64-club: ok');
