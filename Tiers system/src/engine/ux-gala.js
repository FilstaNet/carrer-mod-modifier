'use strict';
// Awards Night: one evening ten days after the World Championship. The calendar stops on it; the player attends (ui/ux-gala-ui.js), picks
// how to arrive and what to say, and the winners are paid. Stored in state.uxGala (a new key: old saves get it on first use).
// A jury picks the winners, so the numbers alone do not give them away and one club cannot take the whole evening (see decide()).
// A night: { season, date, status: 'planned' | 'open' | 'done', awards: [...], result }. Left unattended, it is settled at the season
// change with the winners paid and no arrival or speech effect.
const DAYS_AFTER = 10;
// money to the winner's club; followers (%) and morale to the winner (a player award) or the whole squad (a club award)
const PRIZES = {
  poty: { money: 25000, followers: 10, morale: 8 }, scorer: { money: 10000, followers: 5, morale: 4 }, playmaker: { money: 10000, followers: 5, morale: 4 },
  wall: { money: 10000, followers: 5, morale: 4 }, rookie: { money: 10000, followers: 5, morale: 4 }, team: { money: 5000, followers: 3, morale: 2 },
  club: { money: 50000, followers: 3, morale: 3 }, climber: { money: 15000, followers: 2, morale: 2 }, upset: { money: 10000, followers: 2, morale: 2 }
};
const CLUB_CAP = 2; // single-winner awards one club can take in a night (Team of the Season comes on top, one place per club)
const ORDER = ['rookie', 'wall', 'playmaker', 'scorer', 'upset', 'climber', 'team', 'club', 'poty']; // the evening
const DECIDED = ['poty', 'club', 'scorer', 'playmaker', 'wall', 'rookie', 'climber', 'upset']; // the order the jury decides: the big ones first
const ARRIVALS = { suits: { followers: 1.5 }, jerseys: { morale: 2 }, casual: { followers: 0.5, morale: 1 } };
const SPEECHES = { // `win`: for an evening with, or without, an award of yours
  team: { win: true, morale: 3 }, fans: { win: true, followers: 3 }, bold: { win: true, followers: 5, morale: -1 },
  promise: { win: false, morale: 2 }, applaud: { win: false, followers: 1 }
};
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxGala || typeof engine.advance !== 'function' || !engine.uxAwards) return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('ux-gala: ' + what + ' failed: ' + e.stack); return undefined; } };
  const eligible = (s) => !!(s && s.teams && s.players);
  const plain = (s) => s.mode === 'player' && !s.tierB && !s.u64; // a Normal Player Career: followers and morale only, no club money
  const ens = (s) => s.uxGala || (s.uxGala = { v: 1, nights: [] });
  const current = (s) => ((s.uxGala && s.uxGala.nights) || []).find((n) => n.season === s.season) || null;
  const team = (s, id) => engine.teamById(s, id);

  function plan(s) {
    if (current(s)) return;
    const worlds = (s.events || []).find((e) => e.kind === 'worlds');
    if (!worlds || !worlds.endDate) return;
    const date = addDays(worlds.endDate, DAYS_AFTER);
    ens(s).nights.push({ season: s.season, date: date < s.currentDate ? s.currentDate : date, status: 'planned' });
  }

  // ---------- nominees ----------
  const tierA = (t) => !!t && !t.nation && !!t.region && !/_b$/.test(t.region);
  // every candidate carries the number the jury weighs them by (m); the text under a name is shown only after the envelope
  function playerCandidates(s) {
    const all = engine.uxAwards.ranking(s, true);
    const row = (x, value) => ({ playerId: x.p.id, teamId: x.t.id, name: x.p.name, club: x.t.name, value });
    const games = (x) => x.p.season.games || 1, got = (x, stat) => x.p.season[stat] || 0;
    const skill = (stat) => { // season total and per game together, so a busy player at a smaller club counts too
      const most = Math.max(1, ...all.map((x) => got(x, stat))), rate = Math.max(0.01, ...all.map((x) => got(x, stat) / games(x)));
      return all.map((x) => ({ m: (0.5 * got(x, stat)) / most + (0.5 * got(x, stat)) / games(x) / rate, row: row(x, got(x, stat) + ' ' + stat + ' in ' + games(x) + ' games') }));
    };
    let young = all.filter((x) => x.p.age <= 18);
    if (young.length < 3) young = all.filter((x) => x.p.age <= 20);
    const whole = (x) => row(x, got(x, 'goals') + ' goals, ' + got(x, 'assists') + ' assists, ' + got(x, 'mvps') + ' MVPs');
    return {
      rookie: young.map((x) => ({ m: x.v, row: row(x, x.p.age + ' years old, ' + got(x, 'goals') + ' goals') })),
      wall: skill('saves'), playmaker: skill('assists'), scorer: skill('goals'),
      poty: all.map((x) => ({ m: x.v, row: whole(x) })),
      team: all.map((x) => ({ m: x.v, row: row(x, got(x, 'mvps') + ' MVPs, ' + got(x, 'goals') + ' goals') }))
    };
  }
  function clubCandidates(s) {
    const clubs = s.teams.filter(tierA), points = (t) => (s.ranking || {})[t.id] || 0;
    const wins = new Map();
    const events = (s.events || []).concat(((s.uxMajors || {}).events || []).filter((e) => e.season === s.season && !e.swiss));
    for (const e of events) for (const x of (e.stage === 'done' && e.standings) || []) if (x.placement === 1) wins.set(x.teamId, (wins.get(x.teamId) || 0) + 1);
    const one = (t, m, value) => ({ m, row: { teamId: t.id, name: t.name, club: t.name, value } });
    // surprise: how far above its rating inside its region a club finished on points
    const strength = new Map(clubs.map((t) => [t.id, (t.playerIds || []).map((id) => (engine.playerById(s, id) || {}).rating || 0).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0)]));
    const climber = [];
    for (const region of new Set(clubs.map((t) => t.region))) {
      const here = clubs.filter((t) => t.region === region);
      const strong = here.slice().sort((a, b) => strength.get(b.id) - strength.get(a.id) || a.id - b.id), finished = here.slice().sort((a, b) => points(b) - points(a) || a.id - b.id);
      for (const t of here) { const was = strong.indexOf(t) + 1, now = finished.indexOf(t) + 1; if (points(t) > 0 && was - now > 0) climber.push(one(t, was - now, 'Rated ' + ordinal(was) + ', finished ' + ordinal(now) + ' in the region')); }
    }
    // upset: best-of-five (or longer) series won against the biggest difference in rating
    const upset = [];
    for (const f of s.fixtures || []) {
      if (!f.played || f.scrimId != null || f.showId != null || (f.bestOf || 0) < 5) continue;
      const home = f.homeWins > f.awayWins, w = team(s, home ? f.homeId : f.awayId), l = team(s, home ? f.awayId : f.homeId);
      if (!tierA(w) || !tierA(l)) continue;
      const gap = strength.get(l.id) - strength.get(w.id);
      if (gap > 0) upset.push(one(w, gap, 'beat ' + l.name + ' ' + Math.max(f.homeWins, f.awayWins) + '-' + Math.min(f.homeWins, f.awayWins)));
    }
    return { club: clubs.map((t) => one(t, points(t) + 50 * (wins.get(t.id) || 0), points(t) + ' points, ' + (wins.get(t.id) || 0) + ' titles')).filter((c) => c.m > 0), climber, upset };
  }
  const mine = (s, n) => (s.mode === 'player' && n.playerId != null ? n.playerId === s.userPlayerId : n.teamId === s.userTeamId);
  // The three nominees of an award come from three clubs. The jury draws the winner: the better the number the likelier, and a club
  // that already won is less likely again (never more than CLUB_CAP). Nobody takes two player awards. The draw depends only on the
  // career, so the same save always gives the same winners.
  function decide(s) {
    const cand = Object.assign(playerCandidates(s), clubCandidates(s));
    const best = (list) => list.slice().sort((a, b) => b.m - a.m || a.row.teamId - b.row.teamId);
    const three = (list) => { const clubs = new Set(), out = []; for (const c of list) if (out.length < 3 && !clubs.has(c.row.teamId)) { clubs.add(c.row.teamId); out.push(c); } return out; };
    const taken = new Map(), decorated = new Set(), awards = {};
    for (const id of DECIDED) {
      const list = three(best(cand[id] || []).filter((c) => (taken.get(c.row.teamId) || 0) < CLUB_CAP && !(c.row.playerId != null && decorated.has(c.row.playerId))));
      if (!list.length) continue;
      const odds = list.map((c) => Math.pow(Math.max(0, c.m) / (list[0].m || 1), 5) / (1 + 1.5 * (taken.get(c.row.teamId) || 0)));
      const roll = ((hash(s.season + '|' + id + '|' + s.userTeamId + '|' + list.map((c) => c.row.name + c.m).join('|')) >>> 5) % 10000) / 10000;
      let at = roll * odds.reduce((a, b) => a + b, 0), win = 0;
      while (win < list.length - 1 && at >= odds[win]) at -= odds[win++];
      const chosen = list[win].row;
      taken.set(chosen.teamId, (taken.get(chosen.teamId) || 0) + 1);
      if (chosen.playerId != null) decorated.add(chosen.playerId);
      const shown = list.map((c) => c.row).sort((x, y) => hash(s.season + id + x.name) - hash(s.season + id + y.name)); // on stage in no telling order
      awards[id] = { id, kind: id === 'upset' ? 'upset' : chosen.playerId != null ? 'player' : 'club', nominees: shown, winner: shown.indexOf(chosen) };
    }
    const team3 = three(best(cand.team));
    if (team3.length) awards.team = { id: 'team', kind: 'team', nominees: team3.map((c) => c.row) };
    return awards;
  }
  function nominees(s) {
    const awards = decide(s), out = ORDER.filter((id) => awards[id]).map((id) => awards[id]);
    for (const a of out) for (const n of a.nominees) n.mine = mine(s, n);
    return out;
  }

  function open(s, seasonOver) {
    const night = current(s);
    if (!night || night.status !== 'planned' || (!seasonOver && s.currentDate < night.date)) return;
    night.awards = nominees(s);
    night.rules = { prizes: PRIZES, arrivals: ARRIVALS, speeches: SPEECHES }; // the screen shows what each thing is worth
    night.status = 'open';
    if (s.inbox) s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'news', title: 'Awards Night is tonight', link: 'inbox', body: 'The season ' + s.season + ' Awards Night is on. Attend it from the Home screen before the next season starts.' });
  }

  // ---------- the end of the evening: who won what, and what it is worth ----------
  function finish(s, choices) {
    const night = current(s);
    if (!night || night.status !== 'open') return { ok: false, error: 'There is no Awards Night to finish.' };
    const player = s.mode === 'player', squadOf = (teamId) => ((team(s, teamId) || {}).playerIds || []).map((id) => engine.playerById(s, id)).filter((p) => p && !p.retired);
    const you = () => (player ? [engine.playerById(s, s.userPlayerId)].filter(Boolean) : squadOf(s.userTeamId));
    const boost = (list, fx) => { for (const p of list) { if (fx.followers) p.followers = Math.round((p.followers || 0) * (1 + fx.followers / 100)); if (fx.morale) p.morale = Math.max(0, Math.min(100, (p.morale == null ? 70 : p.morale) + fx.morale)); } };
    const wins = [];
    let money = 0;
    for (const a of night.awards) {
      const winners = a.kind === 'team' ? a.nominees : [a.nominees[a.winner]];
      for (const w of winners) {
        const prize = PRIZES[a.id], club = team(s, w.teamId);
        boost(w.playerId != null ? [engine.playerById(s, w.playerId)].filter(Boolean) : squadOf(w.teamId), prize);
        if (club && !plain(s)) club.budget += prize.money; // every winning club is paid, the user's or not
        if (mine(s, w)) { wins.push({ id: a.id, name: w.name }); if (!player) money += prize.money; }
      }
    }
    if (money && engine.pushLedger) safe('ledger', () => engine.pushLedger(s, 'prize', money, 'Awards Night'));
    const arrival = ARRIVALS[choices.arrival] ? choices.arrival : null;
    const speech = SPEECHES[choices.speech] && SPEECHES[choices.speech].win === (wins.length > 0) ? choices.speech : null;
    if (arrival) boost(you(), ARRIVALS[arrival]);
    if (speech) boost(you(), SPEECHES[speech]);
    const poty = night.awards.find((a) => a.id === 'poty');
    if (poty) { // the same Player of the Year on every profile and in the trophy room
      const w = poty.nominees[poty.winner], u = engine.uxAwards.ens(s), p = engine.playerById(s, w.playerId);
      if (!u.poty.some((x) => x.season === s.season)) u.poty.push({ season: s.season, playerId: w.playerId, name: w.name, teamId: w.teamId, teamName: w.club, score: 0, rating: p ? p.rating : 0 });
    }
    night.status = 'done';
    delete night.rules; // only the screen needed them: kept nights stay small
    night.result = { wins, money, arrival, speech };
    if (s.inbox) s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'news', title: wins.length ? 'Awards Night: ' + wins.length + (wins.length === 1 ? ' award for you' : ' awards for you') : 'Awards Night: no awards this time', link: 'inbox',
      body: (poty ? poty.nominees[poty.winner].name + ' is Player of the Year. ' : '') + (wins.length ? 'Yours: ' + wins.map((w) => w.name).join(', ') + '.' : '') });
    return { ok: true, result: night.result };
  }

  // ---------- hooks ----------
  const advance = engine.advance;
  engine.advance = function advanceWithGala(s, rand, mode) {
    if (!eligible(s)) return advance.apply(this, arguments);
    safe('plan', () => plan(s));
    const night = current(s);
    let r;
    if (mode === 'next' && night && night.status === 'planned' && s.currentDate < night.date) {
      // the game's long skip is a run of single days with the same reasons to stop, so it is walked here and also stops on the evening
      for (let i = 0; i < 200; i++) { r = advance.call(this, s, rand, 'day'); if (r.stopped !== 'day' || s.currentDate >= night.date) break; }
    } else r = advance.apply(this, arguments);
    safe('plan', () => plan(s));
    safe('open', () => open(s, r && r.stopped === 'season-end'));
    return r;
  };
  const next = engine.startNextSeason;
  if (typeof next === 'function') engine.startNextSeason = function startNextSeasonWithGala(s) {
    if (eligible(s)) safe('unattended night', () => { plan(s); open(s, true); const n = current(s); if (n && n.status === 'open') finish(s, {}); });
    const r = next.apply(this, arguments);
    if (eligible(s)) safe('plan', () => plan(s));
    return r;
  };
  const placeBet = engine.placeBet; // the one call the game's main process forwards untouched
  engine.placeBet = function placeBetOrGala(s, kind) {
    if (typeof kind === 'string' && kind.indexOf('uxg:') === 0) return safe('finish', () => finish(s, JSON.parse(kind.slice(4)))) || { ok: false, error: 'That could not be done.' };
    return placeBet.apply(this, arguments);
  };
  const generate = engine.generateLeague;
  if (typeof generate === 'function') engine.generateLeague = function generateLeagueWithGala() { const s = generate.apply(this, arguments); if (eligible(s)) safe('plan', () => plan(s)); return s; };

  const api = { plan, open, finish, nominees, current, PRIZES, ARRIVALS, SPEECHES };
  engine.uxGala = api;
  log('ux-gala installed');
  return api;
}

module.exports = { install, DAYS_AFTER };
