'use strict';
// Player Career talks and relationships: limits, personality, ranked duos, messages from others, what a relationship is worth,
// and moving to another region.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const R = require('../src/engine/player-talk');
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true, social: false, log: (m) => assert(!/failed|player bonds/.test(m), m) });
const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const career = () => engine.generateLeague({ teamName: 'Team Vitality', real: JSON.parse(JSON.stringify(real)), startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', mode: 'player', playerName: 'Probe', playerRating: 80 }, mkRand(3));
const st = career();
const me = engine.playerById(st, st.userPlayerId), club = engine.teamById(st, st.userTeamId);
const mate = club.playerIds.find((id) => id !== me.id);
const others = st.players.filter((p) => !p.retired && p.teamId >= 0 && p.teamId !== club.id).sort((a, b) => b.rating - a.rating).map((p) => p.id);
const later = (n) => { st.currentDate = new Date(Date.parse(st.currentDate + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); };
const good = () => 0, bad = () => 0.99;
const first = (c) => R.offered(st, c).find((t) => t.id !== 'duo');
const M = { kind: 'player', id: mate }, O = { kind: 'player', id: others[0] };

assert.strictEqual(R.kindOf(st, { kind: 'coach' }), null, 'no coach hired');
st.coach = { tier: 'reid', since: st.currentDate };
st.agent = { name: 'A' };
assert.strictEqual(R.kindOf(st, M), 'mate');
assert.strictEqual(R.kindOf(st, O), 'other');
assert.strictEqual(R.kindOf(st, { kind: 'player', id: me.id }), null);

// topics: every one can be said and answered, a changing handful is offered, a star's playstyle adds one
for (const [kind, list] of Object.entries(R.TOPICS)) { assert(list.length >= 10, kind); for (const t of list) assert(t.say && t.tone && t.good.length && t.flat.length, kind + ' ' + t.id); }
assert(R.personaFor(st, O) && !R.personaFor(st, { kind: 'coach' }), 'stars have a personality');
const today = R.offered(st, O, 'bruiser').map((t) => t.id);
assert(today[0] === 'duo' && today.includes('style') && !R.offered(st, O, 'nonsense').some((t) => t.id === 'style'));
const seen = new Set();
for (let i = 0; i < 8; i++) { R.offered(st, O).forEach((t) => seen.add(t.id)); later(1); }
assert(seen.size >= 8, 'the choice changes daily');

// relationship: up, down, limits, fading
let r = R.talk(st, M, first(M).id, good);
assert(r.ok && r.good && R.bondOf(st, M) > 50 && /Relationship \+/.test(r.effects[0]), JSON.stringify(r));
assert(/recently/.test(R.talk(st, M, first(M).id, good).error), 'one person at a time');
r = R.talk(st, O, first(O).id, bad);
assert(r.ok && !r.good && R.bondOf(st, O) < 50);
const high = R.bondOf(st, M);
later(60);
assert(R.bondOf(st, M) < high && R.bondOf(st, M) >= 50 && R.bondOf(st, O) <= 50, 'fades to the middle');
assert(!R.talk(st, M, 'nonsense').ok);

// ranked duo: synergy, one session a day
r = R.talk(st, M, 'duo', good);
assert(r.ok && R.synergyOf(st, mate) >= 5 && r.effects.some((e) => /Synergy/.test(e)), JSON.stringify(r));
assert(/already played/.test(R.talk(st, O, 'duo', good).error));
for (let i = 0; i < 16; i++) { later(2); assert(R.talk(st, M, 'duo', good).ok); }
assert(R.synergyOf(st, mate) >= 75);

// synergy lifts the simulated match and is taken off again
const wrapped = engine.simulateFixture;
const L = require('../src/engine/player-lines');
for (const [kind, list] of Object.entries(R.TOPICS)) for (const t of list) { assert(L.TALK[kind + ' ' + t.id], 'lines for ' + kind + ' ' + t.id); assert(t.says.length >= 1 && t.good.length && t.flat.length, kind + ' ' + t.id); }
// the editable text file carries every line there and back
const text = require('../tools/player-lines-text');
assert.deepStrictEqual(text.parse(text.format(L), L), L);
assert.throws(() => text.parse('[TALK / nobody / say]\nhi', L), /no such section/);
assert.throws(() => text.parse('[TALK / coach review / say]\n', L), /needs at least one line/);
assert.throws(() => text.parse('[INCOMING / chat]\n? hi\n+ no bar here', L), /not understood/);
assert.throws(() => text.parse('[INCOMING / chat]\n+ a | b', L), /must start/);
assert.deepStrictEqual(text.parse('[TALK / coach review / say]\nIt\'s a "new" line\n', L).TALK['coach review'].say, ['It\'s a "new" line']);
// every written answer is understood, every conversation can be answered both ways and some go further
const count = (list) => list.reduce((a, x) => a + 1 + count(x.next), 0);
const written = (list) => list.filter((x) => x[0] !== '?').length;
for (const type of Object.keys(L.INCOMING)) {
  const cs = R.convos(type);
  assert(cs.length >= 4 && cs.length === L.INCOMING[type].filter((x) => x[0] === '?').length, type);
  assert.strictEqual(cs.reduce((a, c) => a + count(c.next), 0), written(L.INCOMING[type]), 'an answer is lost in ' + type);
  for (const c of cs) assert(c.next.some((x) => x.mark === '+') && c.next.some((x) => x.mark === '-') && c.next.some((x) => x.next.length), type + ' ' + c.open);
}
for (const [key, x] of Object.entries(L.TALK)) { if (key === 'any style') assert(x.goodReplies && x.flatReplies); assert(R.tree(x.goodReplies).length >= 2 && R.tree(x.flatReplies).length >= 2, key); }
for (const x of Object.values(L.NOTEREPLY)) assert(R.tree(x).length >= 2);
const f = st.fixtures.find((x) => !x.played && (x.homeId === club.id || x.awayId === club.id));
if (f) {
  const before = engine.playerById(st, mate).form || 0;
  wrapped.call(engine, st, f, mkRand(4));
  assert(Math.abs((engine.playerById(st, mate).form || 0) - before) <= 1, 'the lift does not stay');
}

// messages from others: the answers fit the message, the talk goes on, ignoring is noticed
later(3);
delete st.playerTalk.pending['p' + others[0]];
assert(R.receive(st, O, 'duo', good) && !R.receive(st, O, 'chat', good) && st.playerTalk.unread['p' + others[0]]);
const key = 'p' + others[0];
let opts = R.replies(st, O);
assert.deepStrictEqual(opts.map((x) => x.mark), ['+', '=', '-']);
later(1);
const b0 = R.bondOf(st, O);
r = R.answer(st, O, 0, good);
let said = st.playerTalk.threads[key].slice(-2);
assert(r.ok && R.bondOf(st, O) > b0 && R.synergyOf(st, others[0]) > 0 && said[0].text === opts[0].mine && said[1].text === opts[0].theirs, JSON.stringify(r));
const deeper = R.replies(st, O);
assert(deeper.length && deeper[0].mine === opts[0].next[0].mine, 'the talk goes on');
assert(R.answer(st, O, 0, good).ok && !st.playerTalk.pending[key], 'and ends');
assert(!R.answer(st, O, 0).ok);
R.receive(st, O, 'chat', good);
const b1 = R.bondOf(st, O);
later(R.REPLY_DAYS + 1); R.expire(st);
assert(R.bondOf(st, O) < b1 && !st.playerTalk.pending[key], 'ignoring is noticed');
// your own subject: their answer can be answered, and letting it be costs nothing
later(9);
r = R.talk(st, O, first(O).id, good);
opts = R.replies(st, O);
assert(r.ok && opts.length >= 2 && opts.length <= 3 && new Set(opts.map((x) => x.mark)).size === opts.length && !R.asks(st.playerTalk.pending[key]), JSON.stringify(opts));
assert.deepStrictEqual(R.replies(st, O), opts, 'the same choices until you pick');
const b2 = R.bondOf(st, O);
later(2); R.expire(st);
assert(!st.playerTalk.pending[key] && R.bondOf(st, O) === b2);
R.note(st, O, 'news', 'recommend');
assert(R.replies(st, O).length === 3 && R.answer(st, O, 0).ok);

// the answer that shares the subject wins; with nothing to go on, any will do
assert.deepStrictEqual(R.fitting(['Back to the corners.', 'Boost pads, always.', 'Sure.'], 'How is my boost?', ['Corners again?']), ['Boost pads, always.']);
assert.strictEqual(R.fitting(['Yes.', 'Fine.'], 'Hello there', []).length, 2);
const { trueOf } = require('../src/engine/player-bonds');
assert(trueOf({ homeWins: 3, awayWins: 0 }, 'what a sweep') && !trueOf({ homeWins: 3, awayWins: 2 }, 'what a sweep'));
assert(trueOf({ homeWins: 3, awayWins: 2 }, 'brutal Game 5') && !trueOf({ homeWins: 4, awayWins: 3 }, 'brutal Game 5'));
assert(!trueOf({ homeWins: 3, awayWins: 2, games: [] }, 'that overtime winner') && trueOf({ homeWins: 3, awayWins: 2, games: [{ overtime: true }] }, 'that overtime winner'));

// through the engine
later(9);
const out = engine.placeBet(st, 'uxc:' + JSON.stringify({ a: 'talk', who: 'coach', topic: first({ kind: 'coach' }).id }), 0, 0, 0);
assert(out.ok && out.talk.reply, JSON.stringify(out));
assert(!engine.placeBet(st, 'uxc:{"a":"talk",broken', 0, 0, 0).ok);

// mean messages make rivals; worries come from people who like you; a yes to a heads-up is remembered
const m = career(), bm = require('../src/engine/player-bonds').install(Object.assign({}, engine)), mr = mkRand(21);
assert(bm.trash(m, mr));
const mk = Object.keys(m.playerTalk.pending)[0], foe = { kind: 'player', id: Number(mk.slice(1)) };
assert(m.playerTalk.pending[mk].type === 'trash' && R.bondOf(m, foe) === 35);
const cold = R.replies(m, foe).findIndex((x) => x.mark === '-');
assert(R.answer(m, foe, cold, mr).ok && R.bondOf(m, foe) < R.RIVAL, 'firing back makes a rival');
const meM = engine.playerById(m, m.userPlayerId), mate2 = engine.teamById(m, m.userTeamId).playerIds.find((id) => id !== meM.id);
m.playerTalk.pending = {};
bm.worries(m, () => 0);
assert(!Object.keys(m.playerTalk.pending).length, 'nobody close: nobody worries');
m.playerTalk.bond['p' + mate2] = 90; m.playerTalk.seen['p' + mate2] = m.currentDate;
meM.transferListed = true; meM.form = -3;
assert.deepStrictEqual(bm.troubles(m), ['leaving', 'slump']);
bm.worries(m, () => 0);
assert.strictEqual(m.playerTalk.pending['p' + mate2].type, 'leaving');
m.playerTalk.pending = {}; bm.worries(m, () => 0);
assert.strictEqual(m.playerTalk.pending['p' + mate2].type, 'slump', 'one worry once in a while');
const pal2 = m.players.find((x) => !x.retired && x.teamId >= 0 && x.teamId !== m.userTeamId && x.id !== foe.id);
R.note(m, { kind: 'player', id: pal2.id }, 'hi'); m.playerTalk.pending = {};
assert(R.receive(m, { kind: 'player', id: pal2.id }, 'headsup', mr) && R.answer(m, { kind: 'player', id: pal2.id }, 0, mr).ok && m.playerTalk.headsup[pal2.id]);

// who writes first: friends far more than strangers
const w = career(), bonds0 = require('../src/engine/player-bonds').install(Object.assign({}, engine));
const mates0 = engine.teamById(w, w.userTeamId).playerIds.filter((id) => id !== w.userPlayerId);
const pal = w.players.find((p) => !p.retired && p.teamId >= 0 && p.teamId !== w.userTeamId);
R.note(w, { kind: 'player', id: pal.id }, 'hi'); w.playerTalk.bond['p' + pal.id] = 95; w.playerTalk.seen['p' + pal.id] = w.currentDate;
const from = { friend: 0, mate: 0, stranger: 0, mean: 0 }, dice = mkRand(5);
for (let i = 0; i < 400; i++) {
  w.playerTalk.pending = {}; bonds0.incoming(w, dice);
  const id = Number(Object.keys(w.playerTalk.pending)[0].slice(1));
  from[w.playerTalk.pending['p' + id].type === 'trash' ? 'mean' : id === pal.id ? 'friend' : mates0.includes(id) ? 'mate' : 'stranger']++;
  if (id !== pal.id && !mates0.includes(id)) { delete w.playerTalk.threads['p' + id]; delete w.playerTalk.bond['p' + id]; delete w.playerTalk.seen['p' + id]; }
}
assert(from.friend > from.mate / mates0.length && from.stranger < 80 && from.mean > 20 && from.mean < 80, JSON.stringify(from));

// a season: messages arrive, close teammates and coach pay off, a move abroad follows an off-season offer
const s = career(), rand = mkRand(11), p = engine.playerById(s, s.userPlayerId);
s.coach = { tier: 'reid', since: s.currentDate }; s.agent = { name: 'A' };
const home = engine.teamById(s, s.userTeamId).region;
const away = s.teams.map((t) => t.region).find((x) => x && x !== home && !/_b$/.test(x));
assert(!engine.lookRegion(s, home).ok);
p.followers = 90000; p.potential = 99;
assert(engine.lookRegion(s, away).ok);
const keepClose = () => { const u = s.playerTalk; u.bond.coach = u.bond.agent = 100; u.seen.coach = u.seen.agent = s.currentDate; for (const id of engine.teamById(s, s.userTeamId).playerIds) { if (id === p.id) continue; u.bond['p' + id] = 100; u.seen['p' + id] = s.currentDate; } };
const rating0 = p.rating;
let got = 0, words = 0, moved = false, seasons = 0, n = 0;
const season0 = s.season;
while (s.season < season0 + 2 && n++ < 900) {
  const res = engine.advance(s, rand, 'day');
  if (s.playerTalk) keepClose();
  got = Math.max(got, Object.keys((s.playerTalk || {}).pending || {}).length);
  words = Math.max(words, Object.values((s.playerTalk || {}).threads || {}).flat().filter((m) => L.NOTES.word.includes(m.text)).length);
  if (res.stopped === 'matchday') { const m = engine.fixtureById(s, res.fixtureId); if (m && !m.played) { engine.simulateFixture(s, m, rand); engine.nextUserSeries(s, rand, m.id); } }
  if (res.stopped === 'season-end') { engine.startNextSeason(s, rand); seasons++; if (!s.playerRegionLook && !moved) engine.lookRegion(s, away); }
  if (res.stopped === 'free-agent') break;
  const offer = ((s.careerMove || {}).offers || []).find((o) => o.status === 'pending' && (engine.teamById(s, o.clubId) || {}).region === away);
  if (offer && moved !== 'there') { offer.fee = engine.teamById(s, offer.clubId).budget; const a = engine.answerCareerOffer(s, offer.id, 'accept'); if (a.ok) moved = 'asked'; }
  if (engine.teamById(s, s.userTeamId).region === away) moved = 'there';
}
assert(got > 0, 'messages arrived');
assert(words > 0 && p.rating >= rating0, 'teammates spoke up');
assert(((s.careerMove || {}).offers || []).some((o) => (engine.teamById(s, o.clubId) || {}).region === away), 'a club abroad bid');
// our offers pay like the game's own: near what that club pays someone like you
const c2 = career(), mine2 = engine.playerById(c2, c2.userPlayerId), bonds = require('../src/engine/player-bonds').install(Object.assign({}, engine));
const rich = c2.teams.find((x) => x.id !== c2.userTeamId && x.playerIds.length < 7);
rich.budget = 1e9;
assert(bonds.makeOffer(c2, rich, 'x', 'y'));
const offered = c2.careerMove.offers.slice(-1)[0].wage, fair = Math.max(mine2.wage, engine.careerWageAt(c2, mine2, rich));
assert(offered >= fair && offered <= fair * 1.3 + 100, 'wage ' + offered + ' against ' + fair);
assert.strictEqual(moved, 'there', 'the move went through');
assert.strictEqual(s.userRegion, away);
// ...and the next season is played there
const played = () => (s.fixtures || []).filter((m) => m.played && (m.homeId === s.userTeamId || m.awayId === s.userTeamId)).length;
const before = s.season;
let mine = 0;
for (let i = 0; i < 500 && s.season < before + 2; i++) {
  const res = engine.advance(s, rand, 'day');
  if (res.stopped === 'matchday') { const m = engine.fixtureById(s, res.fixtureId); if (m && !m.played) { engine.simulateFixture(s, m, rand); engine.nextUserSeries(s, rand, m.id); } }
  if (res.stopped === 'season-end') engine.startNextSeason(s, rand);
  mine = Math.max(mine, played());
  if (res.stopped === 'free-agent') break;
}
assert(mine > 0, 'matches in the new region');
console.log('moved to', away, 'matches', mine);
console.log('player talk ok', JSON.stringify({ seasons, moved, got, words }));
