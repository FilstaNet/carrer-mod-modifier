'use strict';
// Player Career: what relationships are worth (rules and talks: player-talk.js), the messages people send first, and moving to
// another region in the off-season. Runs after each advance and around the user's simulated matches. It draws its own random
// numbers, so the game's sequence is never moved. Every figure here is an UNCONFIRMED placeholder.
const R = require('./player-talk');
const L = require('./player-lines');
const social = require('./player-social');

// an opening line about the last match has to be true of it
function trueOf(match, text) {
  if (!match) return true;
  const total = (match.homeWins || 0) + (match.awayWins || 0), swept = Math.min(match.homeWins, match.awayWins) === 0;
  if (/reverse.?swe/i.test(text)) return false;
  if (/\bswe(ep|pt)|\b[34]-0\b/i.test(text) && !swept) return false;
  if (/overtime|\bOT\b/i.test(text) && !(match.overtime || (match.games || []).some((g) => g.overtime))) return false;
  const game = text.match(/game (5|7|five|seven)/i);
  return !game || total === (/5|five/i.test(game[1]) ? 5 : 7);
}

const INCOMING_CHANCE = 0.35; // a day: about two or three messages a week
const WRITES = { friend: 8, talked: 4, mate: 3 }; // how much more often each writes first
const STRANGER = 0.1; // share of messages from somebody new, while there are others to write
const MEAN = 0.12; // share of messages that are trash talk
const MEAN_START = 35; // where somebody new stands after writing one
const WORRY = { chance: 0.15, wait: 21 }; // a day, while there is something to worry about; days before the same worry again
const HEADSUP = { chance: 0.03, bond: 75 }; // a day, a friend elsewhere offers to mention you
const COACH_GAIN = { good: 0.05, close: 0.1 }; // rating a week
const AGENT_PAY = { bad: -0.05, good: 0.05, close: 0.1 };
const TIP_DAYS = 28;
const FAMOUS_RATING = 78, FAMOUS_FOLLOWERS = 50000; // who foreign clubs notice
const REGION_CHANCE = { asked: 0.25, unasked: 0.04 }; // an off-season day

const DAY = 86400000;
const stamp = (d) => Date.parse(d + 'T12:00:00Z');
const days = (a, b) => Math.round((stamp(b) - stamp(a)) / DAY);
const weekOf = (d) => Math.floor((stamp(d) / DAY + 3) / 7); // changes on Mondays
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const seeded = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9) | 0; return (h >>> 0) / 4294967296; };
};

function install(engine, log = () => {}) {
  const me = (s) => engine.playerById(s, s.userPlayerId);
  const club = (s) => engine.teamById(s, s.userTeamId);
  const mates = (s) => ((club(s) || {}).playerIds || []).filter((id) => id !== s.userPlayerId).map((id) => engine.playerById(s, id)).filter((p) => p && !p.retired);
  const of = (id) => ({ kind: 'player', id });
  const pick = (list, rand) => list[Math.floor(rand() * list.length) % list.length];
  const money = (n) => (typeof engine.fmtMoney === 'function' ? engine.fmtMoney(n) : '$' + n.toLocaleString('en-US'));
  const inbox = (s, item) => { if (Array.isArray(s.inbox)) s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, link: 'inbox', ...item }); };
  const famous = (s) => { const p = me(s); return !!p && (p.rating >= FAMOUS_RATING || (p.followers || 0) >= FAMOUS_FOLLOWERS); };
  const windowNow = (s) => { try { return engine.transferWindow(s) || {}; } catch (e) { return {}; } };
  const known = (s) => Object.keys((s.playerTalk || {}).bond || {}).filter((k) => k[0] === 'p').map((k) => Number(k.slice(1)));

  // ---------- messages they send first ----------
  function incoming(s, rand) {
    const u = s.playerTalk || {}, waiting = u.pending || {}, free = (id) => !R.asks(waiting['p' + id]) && R.kindOf(s, of(id));
    const mine = mates(s).map((p) => p.id);
    if (rand() < MEAN && trash(s, rand)) return;
    const talked = Object.keys(u.threads || {}).filter((k) => k[0] === 'p').map((k) => Number(k.slice(1)));
    const pool = [...new Set(talked.concat(mine))].filter((id) => free(id) && R.bondOf(s, of(id)) >= R.RIVAL).map((id) => [id,
      R.bondOf(s, of(id)) > R.FRIEND ? WRITES.friend : talked.indexOf(id) >= 0 ? WRITES.talked : WRITES.mate]);
    const home = (club(s) || {}).region;
    const strangers = (s.players || []).filter((p) => !p.retired && p.teamId >= 0 && p.teamId !== s.userTeamId && talked.indexOf(p.id) < 0 && home === (engine.teamById(s, p.teamId) || {}).region);
    let id = null;
    if (pool.length && (!strangers.length || rand() >= STRANGER)) {
      let roll = rand() * pool.reduce((a, x) => a + x[1], 0);
      id = (pool.find((x) => (roll -= x[1]) < 0) || pool[pool.length - 1])[0];
    } else if (strangers.length) id = pick(strangers, rand).id;
    if (id == null) return;
    const played = (s.fixtures || []).filter((f) => f.played && (f.homeId === s.userTeamId || f.awayId === s.userTeamId) && f.date && days(f.date, s.currentDate) >= 0 && days(f.date, s.currentDate) <= 3).pop();
    const mate = mine.indexOf(id) >= 0, roll2 = rand();
    let type = roll2 < 0.35 ? 'duo' : roll2 < 0.65 ? 'chat' : roll2 < 0.8 ? 'advice' : roll2 < 0.9 || mate ? 'praise' : 'banter';
    if (played && played.homeWins !== played.awayWins && rand() < 0.5) type = (played.homeId === s.userTeamId) === (played.homeWins > played.awayWins) ? 'win' : 'loss';
    R.receive(s, of(id), type, rand, type === 'win' || type === 'loss' ? (open) => trueOf(played, open) : null);
  }

  // ---------- mean messages: from a rival, or from somebody on the other side (the last one you played, if any) ----------
  function trash(s, rand) {
    const u = s.playerTalk || {}, mineIds = new Set(((club(s) || {}).playerIds || []));
    const rivals = known(s).filter((id) => !mineIds.has(id) && R.kindOf(s, of(id)) && R.bondOf(s, of(id)) < R.RIVAL);
    const last = (s.fixtures || []).filter((f) => f.played && (f.homeId === s.userTeamId || f.awayId === s.userTeamId) && f.date && days(f.date, s.currentDate) >= 0 && days(f.date, s.currentDate) <= 5).pop();
    const foes = last ? ((engine.teamById(s, last.homeId === s.userTeamId ? last.awayId : last.homeId) || {}).playerIds || []) : [];
    const home = (club(s) || {}).region;
    const strangers = (s.players || []).filter((p) => !p.retired && p.teamId >= 0 && !mineIds.has(p.id) && (u.bond || {})['p' + p.id] == null &&
      (foes.length ? foes.indexOf(p.id) >= 0 : home === (engine.teamById(s, p.teamId) || {}).region)).map((p) => p.id);
    const from = rivals.length && (rand() < 0.5 || !strangers.length) ? rivals : strangers;
    if (!from.length) return false;
    const id = pick(from, rand), fresh = (u.bond || {})['p' + id] == null;
    if (!R.receive(s, of(id), 'trash', rand)) return false;
    if (fresh) R.moveBond(s, of(id), MEAN_START - 50);
    return true;
  }

  // ---------- people who like you worry ----------
  function troubles(s) {
    const p = me(s); if (!p) return [];
    const moves = s.careerMove || {}, out = [];
    if (p.transferListed || p.wantsOut || moves.request || (moves.offers || []).some((o) => ['pending', 'countered', 'agreed'].indexOf(o.status) >= 0)) out.push('leaving');
    if (p.absence && p.absence.since <= s.currentDate && s.currentDate <= p.absence.until) out.push('away');
    const last = (s.fixtures || []).filter((f) => f.played && (f.games || []).length && (f.homeId === s.userTeamId || f.awayId === s.userTeamId) && f.date && days(f.date, s.currentDate) >= 0 && days(f.date, s.currentDate) <= 3).pop();
    if (last && out.indexOf('away') < 0 && !last.games.some((g) => (g.homeLines || []).concat(g.awayLines || []).some((x) => x && x.id === p.id))) out.push('benched');
    if ((p.form || 0) <= -2) out.push('slump');
    return out;
  }
  function worries(s, rand) {
    const u = s.playerTalk; if (!u) return;
    const close = [...new Set(known(s).concat(mates(s).map((x) => x.id)))].filter((id) => R.kindOf(s, of(id)) && R.bondOf(s, of(id)) >= R.GOOD);
    if (!close.length) return;
    const said = u.worried || (u.worried = {});
    for (const type of troubles(s)) {
      if ((said[type] && days(said[type], s.currentDate) < WORRY.wait) || rand() >= WORRY.chance) continue;
      if (R.receive(s, of(pick(close, rand)), type, rand)) { said[type] = s.currentDate; return; }
    }
    const team = new Set(((club(s) || {}).playerIds || []));
    const elsewhere = close.filter((id) => !team.has(id) && R.bondOf(s, of(id)) >= HEADSUP.bond && (u.recommended || {})[id] !== s.season && !(u.headsup || {})[id]);
    if (elsewhere.length && rand() < HEADSUP.chance) R.receive(s, of(pick(elsewhere, rand)), 'headsup', rand);
  }

  // ---------- contract offers ----------
  const LIVE = ['pending', 'countered', 'agreed'];
  function makeOffer(s, buyer, title, body) {
    const p = me(s), moves = s.careerMove && Array.isArray(s.careerMove.offers) ? s.careerMove : (s.careerMove = { offers: [], request: false, lastBidOn: null, nextId: 1 });
    if (!p || !buyer || buyer.id === s.userTeamId || buyer.national || moves.offers.some((o) => LIVE.indexOf(o.status) >= 0)) return false;
    const fee = Math.max(1000, Math.round((engine.playerValue(s, p) || 0) / 1000) * 1000);
    if ((buyer.playerIds || []).length >= 7 || (buyer.budget || 0) < fee) return false;
    // the same measure as the game's own bids: what you are on, or what that club pays someone like you
    const wage = Math.max(100, Math.round(Math.max(p.wage || 0, engine.careerWageAt(s, p, buyer) || 0) * 1.15 / 50) * 50);
    const best = (buyer.playerIds || []).map((id) => engine.playerById(s, id)).filter(Boolean).map((x) => x.rating).sort((a, b) => b - a);
    const offer = { id: s.nextId++, clubId: buyer.id, fee, wage, offerWage: wage, seasons: 2, role: best.length < 3 || p.rating >= best[2] ? 'starter' : 'sub',
      maxWage: Math.round(wage * 1.25 / 50) * 50, date: s.currentDate, status: 'pending', final: false, expires: new Date(stamp(s.currentDate) + 7 * DAY).toISOString().slice(0, 10) };
    moves.offers = moves.offers.concat(offer).slice(-20);
    moves.lastBidOn = s.currentDate;
    inbox(s, { type: 'career_offer', title, body: body + ' ' + money(wage) + ' a week for 2 seasons. The offer stands until ' + new Date(stamp(offer.expires)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }) + '.', data: { offerId: offer.id, teamId: buyer.id }, actionable: true });
    return true;
  }
  // a good agent talks every new offer up, a bad relationship lets it slip
  function agentPay(s) {
    if (!s.agent) return;
    const b = R.bondOf(s, { kind: 'agent' }), pct = b >= R.CLOSE ? AGENT_PAY.close : b >= R.GOOD ? AGENT_PAY.good : b <= R.BAD ? AGENT_PAY.bad : 0;
    const more = (v, to) => (v ? Math.round(v * (1 + pct) / to) * to : v);
    for (const o of ((s.careerMove || {}).offers || [])) {
      if (o.status !== 'pending' || o.talkPct !== undefined) continue;
      o.talkPct = pct;
      o.wage = more(o.wage, 50); o.offerWage = more(o.offerWage, 50); o.maxWage = more(o.maxWage, 50);
    }
    for (const m of s.mediaOffers || []) {
      if (m.pid !== s.userPlayerId || m.accepted || m.talkPct !== undefined) continue;
      m.talkPct = pct; m.fee = more(m.fee, 100);
    }
  }

  // ---------- once a week ----------
  function weekly(s, rand) {
    const p = me(s); if (!p) return;
    const u = s.playerTalk || {};
    if (s.coach) {
      const b = R.bondOf(s, { kind: 'coach' }), gain = b >= R.CLOSE ? COACH_GAIN.close : b >= R.GOOD ? COACH_GAIN.good : 0;
      const was = p.ratingExact == null ? p.rating : p.ratingExact, now = Math.min(was + gain, Math.max(was, Math.min(99, p.potential || 99)));
      if (now > was) { p.ratingExact = Math.round(now * 100) / 100; p.rating = Math.floor(p.ratingExact); }
    }
    // people who like you speak well of you to the manager
    const team = new Set(mates(s).map((x) => x.id));
    let words = 0;
    for (const id of new Set([...team, ...known(s)])) {
      const b = R.bondOf(s, of(id));
      if (words >= 2 || b < R.GOOD || !R.kindOf(s, of(id)) || (!team.has(id) && b < R.CLOSE)) continue;
      if (rand() >= (!team.has(id) ? 0.3 : b >= R.CLOSE ? 0.8 : 0.5)) continue;
      const was = Number(s.trust) || 0;
      if (was >= 100) break;
      s.trust = clamp(was + 1, 0, 100); words++;
      R.note(s, of(id), pick(L.NOTES.word, rand), 'word');
    }
    // close friends elsewhere bring followers, and can get their club to bid
    const friends = known(s).filter((id) => !team.has(id) && R.kindOf(s, of(id)) && R.bondOf(s, of(id)) >= R.CLOSE);
    for (const id of friends.slice(0, 3)) {
      const f = engine.playerById(s, id);
      p.followers = (p.followers || 0) + clamp(Math.round((f.followers || 0) * 0.001), 10, 1000);
    }
    const w = windowNow(s);
    if (w.open) {
      const promised = (id) => !!(u.headsup || {})[id] && R.bondOf(s, of(id)) >= R.GOOD;
      const sponsor = known(s).filter((id) => !team.has(id) && R.kindOf(s, of(id)) && (promised(id) || R.bondOf(s, of(id)) >= R.CLOSE || (R.bondOf(s, of(id)) >= R.GOOD && R.synergyOf(s, id) >= 60)));
      for (const id of sponsor) {
        const done = u.recommended || (u.recommended = {});
        const f = engine.playerById(s, id), buyer = engine.teamById(s, f.teamId), home = (club(s) || {}).region;
        if (done[id] === s.season || !buyer || (buyer.region !== home && w.kind !== 'off-season')) continue;
        if (rand() >= (promised(id) ? 0.6 : 0.25)) continue;
        if (makeOffer(s, buyer, buyer.name + ' want to sign you', f.name + ' recommended you to ' + buyer.name + '.')) { done[id] = s.season; delete (u.headsup || {})[id]; R.note(s, of(id), pick(L.NOTES.recommend, rand), 'recommend'); break; }
      }
    }
    // a good agent keeps you posted
    if (s.agent && R.bondOf(s, { kind: 'agent' }) >= R.GOOD && (!u.tipOn || days(u.tipOn, s.currentDate) >= TIP_DAYS)) {
      const home = (club(s) || {}).region;
      const rooms = (s.teams || []).filter((t) => t.region === home && t.id !== s.userTeamId && !t.national && (t.playerIds || []).length < 7)
        .map((t) => ({ t, third: (t.playerIds || []).map((id) => engine.playerById(s, id)).filter(Boolean).map((x) => x.rating).sort((a, b) => b - a)[2] || 0 }))
        .filter((x) => x.third <= p.rating).sort((a, b) => b.third - a.third).slice(0, 3);
      if (rooms.length && s.playerTalk) {
        const tips = L.NOTES.tip.filter((x) => rooms.length === 3 || !/three/i.test(x)); s.playerTalk.tipOn = s.currentDate; R.note(s, { kind: 'agent' }, pick(tips, rand).replace('{clubs}', () => rooms.map((x) => x.t.name).join(', ')), 'tip'); }
    }
  }

  // ---------- another region ----------
  function followRegion(s) {
    const t = club(s);
    if (t && t.region && s.userRegion && t.region !== s.userRegion && (s.regions || []).some((r) => (r.id || r) === t.region)) { s.userRegion = t.region; s.playerRegionLook = null; }
  }
  function regionBid(s, rand) {
    const w = windowNow(s);
    if (!w.open || w.kind !== 'off-season' || !famous(s)) return;
    const home = (club(s) || {}).region, look = s.playerRegionLook && s.playerRegionLook.region !== home ? s.playerRegionLook.region : null;
    if (rand() >= (look ? REGION_CHANCE.asked : REGION_CHANCE.unasked)) return;
    const p = me(s);
    const strength = (t) => (t.playerIds || []).map((id) => engine.playerById(s, id)).filter(Boolean).map((x) => x.rating).sort((a, b) => b - a).slice(0, 3).reduce((a, b, i, l) => a + b / l.length, 0);
    const buyers = (s.teams || []).filter((t) => !t.national && t.region && !/_b$/.test(t.region) && (look ? t.region === look : t.region !== home) && strength(t) <= p.rating + 3 && strength(t) >= p.rating - 12);
    for (let i = 0; i < 6 && buyers.length; i++) {
      const buyer = pick(buyers, rand);
      if (makeOffer(s, buyer, buyer.name + ' want to sign you', buyer.name + ' want you to move to their region.')) return;
    }
  }
  engine.lookRegion = function lookRegion(s, region) {
    const home = (club(s) || {}).region;
    if (!region) { s.playerRegionLook = null; return { ok: true, effects: [] }; }
    if (!s.agent) return { ok: false, error: 'You need an agent for that.' };
    if (region === home || !(s.teams || []).some((t) => t.region === region)) return { ok: false, error: 'Pick another region.' };
    if (!famous(s)) return { ok: false, error: 'Clubs abroad do not know you yet. Reach a rating of ' + FAMOUS_RATING + ' or ' + FAMOUS_FOLLOWERS + ' followers.' };
    s.playerRegionLook = { region, season: s.season };
    R.note(s, { kind: 'agent' }, L.NOTES.look[0], 'look');
    return { ok: true, effects: ['Your agent is looking'] };
  };

  // ---------- the clock ----------
  function tick(s) {
    if (!s || s.mode !== 'player' || !s.currentDate) return;
    followRegion(s);
    agentPay(s);
    const was = s.playerTick;
    s.playerTick = s.currentDate;
    if (!was || days(was, s.currentDate) <= 0) return;
    const rand = seeded('bonds:' + s.currentDate + ':' + s.userPlayerId);
    R.expire(s);
    for (let i = 0; i < Math.min(7, days(was, s.currentDate)); i++) { if (rand() < INCOMING_CHANCE) incoming(s, rand); worries(s, rand); }
    // the day before the first match in a while, the coach's relationship shows
    const mineF = (s.fixtures || []).filter((f) => f.date && (f.homeId === s.userTeamId || f.awayId === s.userTeamId));
    if (s.coach && mineF.some((f) => !f.played && days(s.currentDate, f.date) === 1) && !mineF.some((f) => f.played && days(f.date, s.currentDate) <= 5)) {
      const b = R.bondOf(s, { kind: 'coach' }), p = me(s), step = b >= R.GOOD ? 1 : b <= R.BAD ? -1 : 0;
      if (p && step) p.form = clamp((p.form || 0) + step, -5, 5);
    }
    regionBid(s, rand);
    if (weekOf(was) !== weekOf(s.currentDate)) weekly(s, rand);
    try { social.run(engine, s, was, rand); } catch (e) { log('player bonds: social: ' + e.stack); }
    agentPay(s);
  }
  const advance = engine.advance;
  engine.advance = function advanceBonds(state) {
    const r = advance.apply(this, arguments);
    try { tick(state); } catch (e) { log('player bonds: ' + e.stack); }
    return r;
  };

  // ---------- on the pitch: synergy and a good (or sour) dressing room, for this match only ----------
  const simulate = engine.simulateFixture;
  if (typeof simulate === 'function') engine.simulateFixture = function simulateWithBonds(state, fixture) {
    const added = [];
    try {
      const s = state, t = s && s.mode === 'player' && club(s);
      const four = t && fixture && (fixture.homeId === t.id || fixture.awayId === t.id) ? engine.lineupFor(s, t, fixture) || [] : [];
      if (four.indexOf(s.userPlayerId) >= 0) { // only when you are on the pitch
        const partners = four.filter((id) => id !== s.userPlayerId);
        const avg = partners.reduce((a, id) => a + R.bondOf(s, of(id)) / partners.length, 0);
        const room = !partners.length ? 0 : avg >= R.GOOD ? 1 : avg <= R.BAD ? -1 : 0;
        const link = (id) => { const n = R.synergyOf(s, id); return n >= 75 ? 2 : n >= 40 ? 1 : 0; };
        const give = (id, step) => {
          const p = engine.playerById(s, id); if (!p) return;
          const was = p.form || 0, now = clamp(was + clamp(step, -2, 2), -5, 5);
          if (now !== was) { p.form = now; added.push([p, now - was]); }
        };
        partners.forEach((id) => give(id, room + link(id)));
        give(s.userPlayerId, room + Math.max(0, ...partners.map(link)));
      }
    } catch (e) { log('player bonds: match: ' + e.stack); }
    try { return simulate.apply(this, arguments); } finally { for (const [p, d] of added) p.form = clamp((p.form || 0) - d, -5, 5); }
  };
  return { tick, weekly, makeOffer, incoming, trash, worries, troubles };
}

module.exports = { install, trueOf, INCOMING_CHANCE, FAMOUS_RATING };
