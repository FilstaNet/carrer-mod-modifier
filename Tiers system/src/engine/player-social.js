'use strict';
// Player Career: what a relationship does on Y. People who like you (or queue with you) follow you, answer your posts and
// mention you; somebody who cannot stand you may take a swipe. Run once a day by player-bonds.js; the words are the SOCIAL
// section of player-lines.js. Every figure here is an UNCONFIRMED placeholder.
const R = require('./player-talk');
const L = require('./player-lines');

const FOLLOW_BOND = 70, FOLLOW_SYNERGY = 25, FOLLOW_CHANCE = 0.3; // a day, until they do
const REPLY = { friend: 0.55, follower: 0.25 }; // per post of yours
const MAX_REPLIES = 3;
const MENTION = { duo: 0.5, win: 0.3, praise: 0.04, shade: 0.04 }; // a day
const MENTION_WAIT = 5; // days before the same person posts about you again

const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// which of your posts is this: about a win, a bad day, practice, or anything else
const topicOf = (text) => (/\b(gg|win|won|dub|clean series|came to play)\b/i.test(text) ? 'replyWin'
  : /\b(lost|loss|not my day|rough|tough|bad (day|game|series)|owe you|reset)\b/i.test(text) ? 'replyLoss'
    : /\b(practice|scrim|drill|freeplay|replay|grind|recover|mechanic|training|rings)/i.test(text) ? 'replyPractice' : 'reply');

function run(engine, s, was, rand) {
  const me = engine.playerById(s, s.userPlayerId), u = s.playerTalk;
  if (!me || !u || !s.social || !Array.isArray(s.social.posts)) return;
  const now = s.currentDate, of = (id) => ({ kind: 'player', id });
  const fans = u.fans || (u.fans = {}), spoke = u.mentioned || (u.mentioned = {}), seen = u.replied || (u.replied = []);
  const pick = (a) => a[Math.floor(rand() * a.length) % a.length];
  const handle = '@' + engine.handleFor(me.name);
  const people = Object.keys(u.bond || {}).filter((k) => k[0] === 'p').map((k) => Number(k.slice(1))).filter((id) => R.kindOf(s, of(id)));
  const bond = (id) => R.bondOf(s, of(id));

  function post(p, text, extra) {
    const t = p.teamId >= 0 ? engine.teamById(s, p.teamId) : null, f = p.followers || 1000, views = Math.round(f * (0.25 + rand() * 0.9));
    const likes = Math.round(views * (0.02 + rand() * 0.05));
    s.social.posts.unshift({ id: s.nextId++, date: now, likes, reposts: Math.round(likes * 0.1), replies: 0, views, kind: 'player', authorId: p.id, name: p.name,
      handle: engine.handleFor(p.name), club: t ? t.name : 'Free agent', followers: p.followers || 0, verified: (p.followers || 0) >= 50000, text, ux: true,
      mention: true, seen: false, targetKey: 'p' + me.id, tone: 'respect', ...extra });
  }
  const gain = (p, share) => { me.followers = (me.followers || 0) + clamp(Math.round((p.followers || 0) * share), 5, 1500); };

  // ---------- following ----------
  for (const id of people) {
    const p = engine.playerById(s, id);
    const follows = s.social.followedBy || (s.social.followedBy = []), key = 'p' + id;
    if (fans[id]) { // soured: they unfollow
      if (bond(id) <= R.BAD) { delete fans[id]; s.social.followedBy = follows.filter((x) => x.key !== key); }
      continue;
    }
    if (bond(id) < FOLLOW_BOND && R.synergyOf(s, id) < FOLLOW_SYNERGY) continue;
    if (bond(id) <= R.BAD || rand() >= FOLLOW_CHANCE) continue;
    fans[id] = now; gain(p, 0.002);
    // the game's own list, so Y shows "followed you" in its notifications
    if (!follows.some((x) => x.key === key)) follows.unshift({ key, date: now, seen: false, seq: (s.nextId || 0) - 0.5 });
    R.note(s, of(id), pick(L.NOTES.follow), 'follow');
  }

  // ---------- answers under your posts ----------
  const mine = (s.social.mine || []).filter((m) => m.replyTo == null && m.repostOf == null && m.date && days(m.date, now) <= 1 && seen.indexOf(m.id) < 0);
  for (const m of mine) {
    seen.push(m.id);
    const bank = L.SOCIAL[topicOf(m.text || '')], used = new Set();
    let n = 0;
    for (const id of people.filter((x) => fans[x] || bond(x) > R.FRIEND).sort((a, b) => bond(b) - bond(a))) {
      if (n >= MAX_REPLIES || rand() >= (bond(id) > R.FRIEND ? REPLY.friend : REPLY.follower)) continue;
      const text = pick(bank.filter((x) => !used.has(x)));
      if (!text) break;
      used.add(text); n++;
      const p = engine.playerById(s, id);
      post(p, handle + ' ' + text, { replyTo: m.id });
      m.replies = (m.replies || 0) + 1; m.likes = (m.likes || 0) + Math.round((p.followers || 0) * 0.001);
      gain(p, 0.0005);
    }
  }
  u.replied = seen.slice(-80);

  // ---------- posts about you: one a day at most ----------
  const rested = (id) => !spoke[id] || days(spoke[id], now) >= MENTION_WAIT;
  const mates = new Set((engine.teamById(s, s.userTeamId) || {}).playerIds || []);
  const won = (s.fixtures || []).some((f) => f.played && f.date && days(f.date, now) <= 1 && days(f.date, now) >= 0 &&
    ((f.homeId === s.userTeamId && f.homeWins > f.awayWins) || (f.awayId === s.userTeamId && f.awayWins > f.homeWins)));
  const options = [];
  for (const id of people.filter(rested)) {
    const b = bond(id), duo = u.duo['p' + id];
    if (duo && days(duo, now) <= 1 && days(duo, now) >= 0 && b >= 55) options.push([id, 'duoPost', MENTION.duo]);
    else if (won && b >= R.GOOD) options.push([id, mates.has(id) ? 'matePost' : 'winPost', MENTION.win]);
    else if (b > R.FRIEND || (b >= R.GOOD && R.synergyOf(s, id) >= 40)) options.push([id, 'praisePost', MENTION.praise]);
    // a swipe only from somebody you have actually fallen out with: leaving strangers unanswered never earns one
    else if (b < R.RIVAL && ((u.threads || {})['p' + id] || []).some((x) => x.mine)) options.push([id, 'shadePost', MENTION.shade]);
  }
  for (const [id, kind, chance] of options.sort(() => rand() - 0.5)) {
    if (rand() >= chance) continue;
    const p = engine.playerById(s, id);
    post(p, pick(L.SOCIAL[kind]).replace('{you}', () => handle), kind === 'shadePost' ? { tone: 'callout', targetId: me.id } : { targetId: me.id });
    spoke[id] = now;
    if (kind !== 'shadePost') gain(p, 0.003);
    break;
  }
}

module.exports = { run, topicOf, FOLLOW_BOND, FOLLOW_SYNERGY };
