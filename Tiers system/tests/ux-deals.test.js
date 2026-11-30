'use strict';
// Sponsor contracts: proposals, signing, payments, bonus and hard clauses, scandal, season end and who gets none.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const D = require('../src/engine/ux-deals');
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 41; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const eu = engine.clubPreview(real).find((r) => r.id === 'eu');
const gen = (rank, extra) => engine.generateLeague({ teamName: eu.clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', ...extra }, rand);
const me = (s) => engine.teamById(s, s.userTeamId);
const copy = (x) => JSON.parse(JSON.stringify(x));
const day = (s) => { const r = engine.advance(s, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(s, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); } } s.sacked = false; s.boardPressure = 0; return r; };
const act = (s, a) => engine.placeBet(s, 'uxd:' + JSON.stringify(a), 0, 0, 0);

// ---------- the terms ----------
for (const lv of Object.keys(D.MULT)) for (const t of D.terms(lv, 1000)) {
  const share = t.clauses.reduce((a, c) => a + (c.share || 0), 0);
  assert(Math.abs(share - 1) < 1e-9, lv + ' ' + t.id + ': bonuses add up to the base');
  assert(t.clauses.some((c) => c.hard) && t.clauses.every((c) => c.text && (c.hard ? !c.share : c.share > 0)));
}
assert(D.terms('top', 1000)[2].clauses.some((c) => c.t === 'major') && !D.terms('entry', 1000)[2].clauses.some((c) => c.t === 'major'));

// ---------- proposals ----------
const top = gen(3);
const o = top.uxDeals.offers;
assert(o && o.list.length === 3 && o.level === 'top' && o.expires < top.events.filter((e) => e.kind === 'open')[0].startDate, 'three proposals at career start');
assert.deepStrictEqual(o.list.map((x) => x.base), [16000, 24000, 32000], 'top level: 40K x 8 x 5 / 7.5 / 10%');
assert.deepStrictEqual(gen(25).uxDeals.offers.list.map((x) => x.base), [4000, 6000, 8000], 'mid level');
assert(new Set(o.list.map((x) => x.name)).size === 3 && top.inbox.some((m) => m.title === 'Sponsor proposals: 3'));
assert(!gen(60).uxDeals, 'Orgless: none');
assert.deepStrictEqual(gen(3, { economy: 'game' }).uxDeals.offers.list.map((x) => x.base), [560000, 840000, 1120000], 'the other economy: 35 times');
assert(!gen(3, { mode: 'player', playerName: 'P', playerRating: 70, extended: true }).uxDeals, 'player career: none');
{
  const c = gen(3); c.uxDeals.season = 0; c.social.ux = c.social.ux || {}; c.social.ux.fx = { rep: -2.5, log: [], mor: {} };
  engine.uxDeals.propose(c);
  assert.deepStrictEqual(c.uxDeals.offers.list.map((x) => x.id), ['safe', 'balanced'], 'a poor reputation: fewer proposals');
  c.uxDeals.season = 0; c.social.ux.fx.rep = -6; engine.uxDeals.propose(c);
  assert(!c.uxDeals.offers);
  c.uxDeals.season = 0; c.uxDeals.off = true; c.social.ux.fx.rep = 0; engine.uxDeals.propose(c);
  assert(!c.uxDeals.offers, 'switched off');
  const late = gen(3); delete late.uxDeals; late.currentDate = late.events[2].startDate; engine.uxDeals.propose(late);
  assert(!late.uxDeals.offers && late.uxDeals.season === late.season, 'mid-season: next season');
}

// ---------- signing ----------
const signed = (id, s = copy(top)) => { assert(act(s, { a: 'sign', id }).ok); return s; };
{
  const s = copy(top), had = me(s).budget;
  assert.strictEqual(act(s, { a: 'sign', id: 'nope' }).ok, false);
  signed('safe', s);
  const d = s.uxDeals.deal;
  assert(me(s).budget === had + 6400 && d.paid === 6400 && !s.uxDeals.offers, '40% on signing');
  assert((s.ledger || []).some((l) => l.kind === 'sponsor' && l.amount === 6400), 'its own ledger line');
  assert.strictEqual(act(s, { a: 'sign', id: 'bold' }).ok, false, 'one only');
  const no = copy(top); assert(act(no, { a: 'decline' }).ok && !no.uxDeals.offers && !no.uxDeals.deal);
}

// ---------- bonuses pay once; the second payment after split 1 ----------
{
  const s = signed('safe'), d = s.uxDeals.deal, before = me(s).budget;
  me(s).followers = d.clauses.find((c) => c.t === 'followers').target;
  for (const e of s.events.filter((x) => x.kind === 'open' && x.split === 1)) { e.stage = 'done'; e.swOut = true; e.standings = [{ teamId: s.userTeamId, placement: 3 }]; }
  (s.uxClub = s.uxClub || {}).smatch = [{ done: true, cancelled: false, start: d.signed }];
  engine.uxDeals.check(s); engine.uxDeals.check(s);
  assert(d.clauses.filter((c) => !c.hard).every((c) => c.done), 'all three bonuses');
  assert.strictEqual(me(s).budget, before + 16000 + 4800, 'bonuses (as much as the base) + 30%');
  // season end: the last 30%, the deal goes to the past
  const had = d.paid;
  engine.uxDeals.close(s);
  assert(!s.uxDeals.deal && s.uxDeals.past[0].status === 'done' && s.uxDeals.past[0].paid === had + 4800 && had + 4800 === 32000, 'at most double the base: ' + (had + 4800));
}

// ---------- hard clauses and scandals end it, money stays ----------
const ends = (id, spoil, why) => {
  const s = signed(id), had = me(s).budget;
  spoil(s, s.uxDeals.deal);
  engine.uxDeals.check(s);
  assert(s.uxDeals.deal.status === 'ended' && why.test(s.uxDeals.deal.reason), id + ' ' + why + ': ' + s.uxDeals.deal.reason);
  assert.strictEqual(me(s).budget, had, 'nothing taken back');
  engine.uxDeals.close(s);
  assert(s.uxDeals.past[0].status === 'ended' && me(s).budget === had, 'nothing more paid');
};
const rep = (v) => (s) => { s.social.ux = s.social.ux || {}; s.social.ux.fx = { rep: v, log: [], mor: {} }; };
ends('safe', rep(-4.5), /fell below -4/);
ends('safe', rep(-5), /turned on the club/);
ends('safe', (s) => { s.uxBetting = { audits: 1 }; }, /Integrity/);
ends('safe', (s) => { me(s).orgless = true; }, /organisation has left/);
{
  const s = signed('safe'), had = s.uxDeals.deal.paid;
  s.userTeamId = s.teams.find((t) => t.id !== s.userTeamId && !t.orgless && !t.nation).id;
  const budget = me(s).budget;
  engine.uxDeals.check(s);
  assert(s.uxDeals.deal.status === 'ended' && /left the club/.test(s.uxDeals.deal.reason) && s.uxDeals.deal.paid === had && me(s).budget === budget, 'the new club gets nothing');
}
ends('bold', (s) => { for (const e of s.events.filter((x) => x.kind === 'open' && x.split === 1)) { e.stage = 'done'; e.swOut = true; e.standings = [{ teamId: s.userTeamId, placement: 9 }]; } }, /split 1/);
// replies: the signing month is free, every full month after it counts
{
  const s = signed('balanced'), d = s.uxDeals.deal;
  s.currentDate = '2026-11-05'; engine.uxDeals.check(s);
  assert.strictEqual(d.status, 'active', 'the signing month');
  const post = s.social.posts.find((p) => !p.mine && p.repostOf == null) || (day(s), s.social.posts.find((p) => !p.mine && p.repostOf == null));
  for (let i = 0; i < 2; i++) assert(engine.postTweet(s, '\u0001uxy:' + JSON.stringify({ a: 'reply', id: post.id, text: 'Well played ' + i }), rand).ok);
  assert.strictEqual(d.replies['2026-11'], 2, 'replies counted');
  s.currentDate = '2026-12-21'; engine.uxDeals.check(s);
  assert(d.status === 'active' && s.inbox.some((m) => /replies due/.test(m.title)), 'November was met; a reminder in December');
  s.currentDate = '2027-01-02'; engine.uxDeals.check(s);
  assert(d.status === 'ended' && /2026-12/.test(d.reason), d.reason);
}

// ---------- a whole season, played ----------
{
  const s = signed('safe');
  let ended = false;
  for (let i = 0; i < 900 && !ended; i++) ended = day(s).stopped === 'season-end';
  assert(ended);
  engine.startNextSeason(s, rand);
  const p = s.uxDeals.past[0];
  assert(!s.uxDeals.deal && p.season === 1 && p.paid >= 6400 && p.paid <= 32000, JSON.stringify(p));
  assert(s.uxDeals.offers && s.uxDeals.offers.season === 2, 'new proposals');
  console.log('season with the safe deal:', p.status, 'paid', p.paid);
}

// ---------- the page ----------
{
  const window = {};
  require('vm').runInNewContext(require('fs').readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-deals-ui.js'), 'utf8'), { window, console });
  const clean = (html, what) => assert(!/undefined|NaN|\[object/.test(html), what + ': ' + html.slice(0, 300));
  const c = copy(top);
  assert(window.__deals.tile(c).includes('Sponsor proposals: 3') && (window.__deals.body(c).match(/data-deal="sign"/g) || []).length === 3);
  clean(window.__deals.body(c), 'proposals');
  signed('bold', c);
  assert(window.__deals.tile(c).includes(c.uxDeals.deal.name) && window.__deals.body(c).includes('paid so far'));
  clean(window.__deals.tile(c) + window.__deals.body(c), 'running');
  rep(-5)(c); engine.uxDeals.check(c);
  assert(window.__deals.tile(c).includes('has ended') && window.__deals.body(c).includes('Ended:'));
  engine.uxDeals.close(c);
  assert(window.__deals.tile(c) === '' && window.__deals.body(c).includes('ended early'));
  clean(window.__deals.body(c), 'past');
}

assert.deepStrictEqual(logs.filter((m) => /failed/.test(m)).slice(0, 3), []);
console.log('ux-deals: ok');
