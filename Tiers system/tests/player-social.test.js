'use strict';
// Player Career on Y: friends follow, answer your posts and mention you after playing together; the sour ones take a swipe.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const ev = require(path.join(APP, 'engine', 'events.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const R = require('../src/engine/player-talk');
const L = require('../src/engine/player-lines');
const social = require('../src/engine/player-social');
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true, log: (m) => assert(!/failed|player bonds/.test(m), m) });
const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const st = engine.generateLeague({ teamName: 'Team Vitality', real: JSON.parse(JSON.stringify(real)), startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', mode: 'player', playerName: 'Probe', playerRating: 80 }, mkRand(3));
const me = engine.playerById(st, st.userPlayerId), handle = '@' + engine.handleFor(me.name);
const others = st.players.filter((p) => !p.retired && p.teamId >= 0 && p.teamId !== st.userTeamId).sort((a, b) => b.followers - a.followers);
const [pal, foe, stranger] = others;
const of = (p) => ({ kind: 'player', id: p.id });
R.note(st, of(pal), 'hi'); R.note(st, of(foe), 'hi');
st.playerTalk.threads['p' + foe.id].push({ mine: true, text: 'go away', date: st.currentDate }); // a falling out
st.social = st.social || { posts: [] };
st.social.posts = st.social.posts || [];
const keep = () => { const u = st.playerTalk; u.bond['p' + pal.id] = 95; u.bond['p' + foe.id] = 5; u.seen['p' + pal.id] = u.seen['p' + foe.id] = st.currentDate; };
const later = () => { const was = st.currentDate; st.currentDate = new Date(Date.parse(was + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10); return was; };
const rand = mkRand(8), followers = me.followers || 0, seen = { replies: 0, duo: 0, shade: 0, other: 0 };
let n = 900000;
for (let day = 0; day < 120; day++) {
  const was = later(); keep();
  st.social.mine = [{ id: n++, date: st.currentDate, text: day % 2 ? 'gg. clean series' : 'long practice block today' }].concat(st.social.mine || []).slice(0, 20);
  if (day % 3 === 0) st.playerTalk.duo['p' + pal.id] = st.currentDate;
  const before = new Set(st.social.posts.map((x) => x.id));
  social.run(engine, st, was, rand);
  for (const x of st.social.posts.filter((y) => !before.has(y.id))) {
    assert(x.authorId !== stranger.id && x.mention && x.text.includes(handle) && !/\{/.test(x.text), JSON.stringify(x));
    const body = x.text.replace(handle, '{you}');
    if (x.replyTo != null) { seen.replies++; assert(x.authorId === pal.id, 'only friends answer here'); assert(L.SOCIAL[st.social.mine.find((m) => m.id === x.replyTo).text.startsWith('gg') ? 'replyWin' : 'replyPractice'].includes(x.text.slice(handle.length + 1)), x.text); }
    else if (L.SOCIAL.duoPost.includes(body)) seen.duo++;
    else if (L.SOCIAL.shadePost.includes(body)) { seen.shade++; assert(x.authorId === foe.id && x.tone === 'callout'); }
    else seen.other++;
  }
}
assert(st.playerTalk.fans[pal.id] && !st.playerTalk.fans[foe.id], 'the friend follows');
assert.strictEqual(st.social.followedBy.filter((x) => x.key === 'p' + pal.id).length, 1, 'and is in the follower list of the game once');
assert(seen.replies > 30 && seen.duo > 5 && seen.shade >= 1, JSON.stringify(seen));
assert((me.followers || 0) > followers, 'being talked about brings followers');
assert.strictEqual(social.topicOf('not my day. back tomorrow'), 'replyLoss');
// through a normal day of the engine too
for (let i = 0; i < 5; i++) { const r = engine.advance(st, rand, 'day'); if (r.stopped === 'matchday') { const f = engine.fixtureById(st, r.fixtureId); engine.simulateFixture(st, f, rand); engine.nextUserSeries(st, rand, f.id); } }
console.log('player social ok', JSON.stringify(seen));
