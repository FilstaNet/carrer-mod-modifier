'use strict';
// Kick-Off Weekend (5 days, a week before Open 1: the 8 best Tier A clubs of last season; GSL groups, single-elimination playoffs) and the
// Esports World Cup (6 days between Major 2 and the LCQ: the top 16 Tier A clubs of this season's ranking; two double-elimination groups of
// 8 and a double-elimination playoff, as in an RLCS Open; one drawn before that keeps its groups of 4). Both: prize money and
// a title, NO ranking points. They live in state.uxMajors (not in state.events), so the game's split points, Major / Worlds qualification,
// promotion playoffs and the national World Cup are untouched. Matches are ordinary fixtures (xevId), played or simulated like any other.
// Unified 64-team careers (regions of 64 clubs) also get the Challenger Cup per region, here because it runs the same way: the 32 clubs knocked out
// in an Open's Play-In, 8 GSL groups -> Top 16 single elimination, a week after the Open (3 days). Prize money, followers and morale, no points.
// Only the user's region plays it as fixtures (day 1 groups, day 2 Top 16 and quarter-finals, day 3 semi-finals and final; other clubs' matches are
// simulated the moment they are due, so several rounds fit in a day); every other region's cup is decided on its last day.
// The Winter Cup (5-7 December, kind 'challenger' with winter: true, so it runs and shows the same way): per 64-club region, the top 32 of last
// season's points (strength in the first season). Twice the Challenger Cup money, nothing else.
const cups = require('./btier-cups');
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
const KINDS = {
  kickoff: { name: 'Kick-Off Weekend', size: 8, short: 'KO', prizeKind: 'major', prizeScale: 0.5, pool: 142000 }, // pool: the real-economy prize pool (other economies scale the same way)
  ewc: { name: 'Esports World Cup', size: 16, short: 'EWC', prizeKind: 'worlds', prizeScale: 0.8 },
  challenger: { name: 'Challenger Cup', size: 32, short: 'CC' }
};

// Challenger Cup, up to each place: share of the Open's 17th-32nd prize (winner = the same money, so losing the Play-In on purpose never pays),
// followers gained (share of the current count) and morale.
const CH_BANDS = [{ upTo: 1, prize: 1, fans: 0.03, morale: 4 }, { upTo: 2, prize: 0.8, fans: 0.02, morale: 3 }, { upTo: 4, prize: 0.6, fans: 0.015, morale: 2 },
  { upTo: 8, prize: 0.45, fans: 0.01, morale: 1 }, { upTo: 16, prize: 0.3, fans: 0.005, morale: 1 }, { upTo: 32, prize: 0.15, fans: 0, morale: 0 }];
const chBand = (place) => CH_BANDS.find((b) => place <= b.upTo) || CH_BANDS[CH_BANDS.length - 1];
const WINTER_MONEY = 2; // times the Challenger Cup prize of the same place

// Prize per place (1..size) of Kick-Off Weekend / the EWC: the game's own table for their kind, scaled; a fixed `pool` is scaled from the real-economy table.
function prizeTable(ev, kind, real) {
  const k = KINDS[kind], at = (p, r) => ev.prizeFor(k.prizeKind, p, { real: r });
  let scale = k.prizeScale;
  if (k.pool) scale = k.pool / Array.from({ length: k.size }, (_, i) => at(i + 1, true)).reduce((a, b) => a + b, 0);
  const t = Array.from({ length: k.size }, (_, i) => Math.max(500, Math.round(at(i + 1, !!real) * scale / 500) * 500));
  if (k.pool && real) t[0] += k.pool - t.reduce((a, b) => a + b, 0); // rounding goes to the winner: the pool is exact
  return t;
}

function install(engine, ev, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxMajors || !ev) return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('ux-majors: ' + what + ' failed: ' + e.stack); return undefined; } };
  const ens = (s) => s.uxMajors || (s.uxMajors = { v: 1, events: [], planned: {}, lastRanking: null });
  const team = (s, id) => engine.teamById(s, id);
  const tierA = (s) => s.teams.filter((t) => t.tier !== 'B' && !t.nation && t.region && !/_b$/.test(t.region));
  const strength = (s, t) => { try { return engine.teamStrength(s, engine.autoLineup(s, t)); } catch (e) { return t.strength || 0; } };
  const strengthOrder = (s) => tierA(s).map((t) => ({ id: t.id, v: strength(s, t) })).sort((a, b) => b.v - a.v || a.id - b.id).map((x) => x.id);
  const rankingOrder = (s) => tierA(s).map((t) => ({ id: t.id, p: (s.ranking || {})[t.id] || 0, v: strength(s, t) })).sort((a, b) => b.p - a.p || b.v - a.v || a.id - b.id).map((x) => x.id);

  // ---------- planning: dates from the game's own events of this season ----------
  function plan(s) {
    const u = ens(s); if (u.planned[s.season]) return; u.planned[s.season] = true;
    const evs = (s.events || []).slice().sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
    const open1 = evs.find((e) => e.kind === 'open'), majors = evs.filter((e) => e.kind === 'major'), after = evs.find((e) => e.kind === 'lcq') || evs.find((e) => e.kind === 'worlds');
    const add = (kind, start, len) => {
      if (start < addDays(s.currentDate, 2)) return; // too late to draw (a career that starts mid-way)
      const k = KINDS[kind];
      u.events.push({ id: s.nextId++, kind, uxKind: kind, uxEv: true, name: k.name, season: s.season, startDate: start, endDate: addDays(start, len - 1), stage: 'pending', field: [], groups: [], slots: [], standings: [], championId: null });
    };
    // two weeks before Open 1 (the Swiss stage takes the 2 days before it); a career that starts later gets it as early as it can, if it still fits
    if (open1) { const want = addDays(open1.startDate, -15), soonest = addDays(s.currentDate, 2); const st = want < soonest ? soonest : want; if (addDays(st, 4) < addDays(open1.startDate, -3)) add('kickoff', st, 5); }
    for (const open of evs.filter((e) => e.kind === 'open')) for (const region of bigRegions(s)) {
      const start = addDays(open.startDate, 7);
      if (start < addDays(s.currentDate, 2)) continue;
      const short = ((s.regions || []).find((r) => r.id === region) || {}).short || region.toUpperCase();
      u.events.push({ id: s.nextId++, kind: 'challenger', uxKind: 'challenger', uxEv: true, name: short + ' Challenger Cup ' + open.index, season: s.season, region, openId: open.id, index: open.index, split: open.split,
        startDate: start, endDate: addDays(start, 2), stage: 'pending', field: [], groups: [], slots: [], standings: [], championId: null });
    }
    if (majors.length && after) {
      const m2 = majors[majors.length - 1], gap = daysBetween(m2.endDate, after.startDate);
      if (gap >= 14) add('ewc', addDays(m2.endDate, Math.floor(gap / 2) - 3), 6);
    }
  }

  const bigRegions = (s) => [...new Set(tierA(s).map((t) => t.region))].filter((r) => tierA(s).filter((t) => t.region === r).length >= 64);
  // its own flag, so a career saved before the Winter Cup existed still gets this season's if December is ahead
  function planWinter(s) {
    const u = ens(s), done = u.winter || (u.winter = {});
    const open1 = (s.events || []).filter((e) => e.kind === 'open').map((e) => e.startDate).sort()[0];
    if (done[s.season] || !open1) return;
    const regions = bigRegions(s);
    if (!regions.length) return; // not a 64-club career
    done[s.season] = true;
    // December of the season's first year (the real calendar has nothing official between late November and January)
    const start = (Number(open1.slice(0, 4)) - (Number(open1.slice(5, 7)) < 7 ? 1 : 0)) + '-12-05', end = addDays(start, 2);
    const taken = (s.events || []).concat(u.events).some((e) => e.startDate && e.startDate <= end && (e.endDate || e.startDate) >= start);
    if (start < addDays(s.currentDate, 2) || taken) return;
    for (const region of regions) {
      const short = ((s.regions || []).find((r) => r.id === region) || {}).short || region.toUpperCase();
      u.events.push({ id: s.nextId++, kind: 'challenger', uxKind: 'challenger', winter: true, uxEv: true, name: short + ' Winter Cup', season: s.season, region,
        startDate: start, endDate: end, stage: 'pending', field: [], groups: [], slots: [], standings: [], championId: null });
    }
  }

  // ---------- running ----------
  const slotsOf = (e, prefix) => e.slots.filter((x) => x.id.startsWith(prefix + '-'));
  function slotDate(s, e, slot) {
    const span = Math.max(1, daysBetween(e.startDate, e.endDate) + 1), playoff = slot.id.indexOf('P-') !== -1;
    const same = e.slots.filter((x) => (x.id.indexOf('P-') !== -1) === playoff), depth = ev.slotDepth(same, slot.id), maxD = Math.max(1, ev.maxDepth(same));
    const half = Math.max(1, Math.floor(span / 2));
    const off = playoff ? half + Math.round((depth / maxD) * (span - half - 1)) : Math.round((depth / maxD) * (half - 1));
    const d = addDays(e.startDate, Math.min(span - 1, Math.max(0, off)));
    return d < s.currentDate ? s.currentDate : d;
  }
  function createFixture(s, e, slot, date) {
    const fx = { id: s.nextId++, eventId: e.id, xevId: e.id, slotId: slot.id, stage: slot.stage, round: 0, homeId: slot.teamA, awayId: slot.teamB, date: date || slotDate(s, e, slot), played: false, overtime: false, userPlayed: false,
      bestOf: slot.bestOf, games: [], homeWins: 0, awayWins: 0, homeGoals: 0, awayGoals: 0, scorerIds: [], assistIds: [], mvpId: -1 };
    slot.fixtureId = fx.id; s.fixtures.push(fx);
    return fx;
  }
  const CH_DAY = { group: 0, r16: 1, quarter: 1, semi: 2, final: 2 };
  // which round of the cup a match belongs to: group rounds first, then the knockout
  function roundOf(e, slot) {
    const playoff = slot.id.indexOf('P-') !== -1;
    return (playoff ? 3 : 0) + ev.slotDepth(e.slots.filter((x) => (x.id.indexOf('P-') !== -1) === playoff), slot.id);
  }
  // Two passes: the user's own matches are put up first; other matches of the same or a later round then wait until that one is played.
  function runChallenger(s, e, rand) {
    const mine = (x) => x.teamA === s.userTeamId || x.teamB === s.userTeamId;
    const due = (slot) => addDays(e.startDate, CH_DAY[slot.stage] || 0);
    const dated = (slot) => (due(slot) < s.currentDate ? s.currentDate : due(slot));
    for (let i = 0; i < 14 && e.stage !== 'done'; i++) {
      cups.stepCup(ev, e, { create: (slot, c) => { if (mine(slot)) createFixture(s, c, slot, dated(slot)); }, result: resultOf(s) });
      const waiting = e.slots.filter((x) => { const f = mine(x) && x.fixtureId != null && engine.fixtureById(s, x.fixtureId); return f && !f.played && f.date <= s.currentDate; }).map((x) => roundOf(e, x));
      const gate = waiting.length ? Math.min(...waiting) : Infinity;
      cups.stepCup(ev, e, { create: (slot, c) => { if (!mine(slot) && due(slot) <= s.currentDate && roundOf(c, slot) < gate) engine.simulateFixture(s, createFixture(s, c, slot, dated(slot)), rand); }, result: resultOf(s) });
    }
  }
  const resultOf = (s) => (slot) => { const f = engine.fixtureById(s, slot.fixtureId); return f && f.played ? (f.homeWins > f.awayWins ? f.homeId : f.awayId) : null; };

  function prizes(s, e) {
    const k = KINDS[e.kind], real = typeof engine.realMoney === 'function' ? !!engine.realMoney(s) : s.economy === 'real';
    return prizeTable(ev, e.kind, real);
  }
  function finish(s, e) {
    const ch = e.kind === 'challenger';
    const base = ch && engine.uxSwiss ? engine.uxSwiss.exitPrize(s, e.region) : 0;
    const pr = ch ? e.standings.map((_, i) => Math.round(base * chBand(i + 1).prize) * (e.winter ? WINTER_MONEY : 1)) : prizes(s, e);
    for (const st of e.standings) {
      st.points = 0; st.prize = pr[st.placement - 1] || 0;
      const t = team(s, st.teamId); if (!t) continue;
      t.budget += st.prize;
      if (ch && !e.winter) {
        const b = chBand(st.placement);
        if (b.fans) t.followers = Math.round((t.followers || 0) * (1 + b.fans));
        if (b.morale) for (const id of t.playerIds || []) { const p = engine.playerById(s, id); if (p) p.morale = Math.min(100, (p.morale == null ? 70 : p.morale) + b.morale); }
      }
      if (st.teamId === s.userTeamId) { try { engine.pushLedger(s, 'prize', st.prize, e.name + ' prize money'); } catch (x) { /* optional */ } }
    }
    if (engine.uxAwards && !ch) { engine.uxAwards.eventMvp(s, e, e.name); }
    // the game drops per-game detail of matches you were not part of once they are archived; do the same here (after the MVP was scored)
    for (const f of s.fixtures) if (f.xevId === e.id && f.homeId !== s.userTeamId && f.awayId !== s.userTeamId) { f.games = []; f.scorerIds = []; f.assistIds = []; f.compact = true; }
    const champ = team(s, e.championId);
    if (ch && e.region !== s.userRegion) return; // seven of these a round: only your region's makes the news
    if (champ) { // same two feeds the game fills for an Open: the News list and the Home headline (no eventId: these events are not in state.events)
      const head = champ.name + ' win the ' + e.name, runner = team(s, (e.standings.find((x) => x.placement === 2) || {}).teamId);
      const body = champ.name + ' take the ' + e.name + (runner ? ', ahead of ' + runner.name : '') + '.';
      safe('news', () => { if (typeof engine.pushNews === 'function') engine.pushNews(s, () => 0.5, { category: 'result', teamId: champ.id, data: { kind: 'title', points: 0 }, headline: head, body }); });
      safe('headline', () => { if (typeof engine.pushHeadline === 'function') engine.pushHeadline(s, { kind: 'title', teamId: champ.id, days: 4, headline: head, body: champ.id === s.userTeamId ? 'Yours. The whole thing.' : champ.name + ' take the title.' }); });
    }
    if (champ && s.inbox && (!ch || e.field.includes(s.userTeamId))) {
      const mineWon = e.championId === s.userTeamId, mineIn = e.field.includes(s.userTeamId), me = e.standings.find((x) => x.teamId === s.userTeamId);
      s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'news', link: 'inbox', title: champ.name + ' win the ' + e.name,
        body: mineWon ? 'Yours. ' + e.name + ' champions, ' + (me ? engine.fmtMoney ? engine.fmtMoney(me.prize) : me.prize : '') + ' in prize money.' : champ.name + ' take the ' + e.name + (mineIn && me ? '. Your club finished #' + me.placement + '.' : '.') });
      // no extra "champions!!" post here: the News entry above already makes the social posts (ux-voices hooks pushNews 'title')
    }
  }
  // series length: Kick-Off Weekend counts as a Major, the EWC as Worlds (the game's setting: Quickest / Shortened / Authentic)
  const bo = (s, kind, stage) => ev.bestOfFor(kind === 'challenger' ? 'open' : kind === 'ewc' ? 'worlds' : 'major', stage, s.seriesLength);
  function draw(s, e) {
    const k = KINDS[e.kind], u = ens(s);
    let field;
    if (e.winter) {
      const last = u.lastPoints || {};
      field = tierA(s).filter((t) => t.region === e.region).map((t) => ({ id: t.id, p: last[t.id] || 0, v: strength(s, t) })).sort((a, b) => b.p - a.p || b.v - a.v || a.id - b.id).slice(0, k.size).map((x) => x.id);
    } else if (e.kind === 'challenger') {
      const pi = u.events.find((x) => x.playin && x.openId === e.openId && x.region === e.region);
      if (pi && pi.stage !== 'done') return;
      // 33rd-48th fill the top two pots, 49th-64th the bottom two, each in Play-In seed order
      field = pi ? [48, 64].flatMap((band) => { const out = new Set(pi.standings.filter((x) => !x.through && x.band === band).map((x) => x.teamId)); return pi.field.filter((id) => out.has(id)); }) : [];
    } else {
      const order = e.kind === 'ewc' ? rankingOrder(s) : (u.lastRanking || []).filter((id) => { const t = team(s, id); return t && t.tier !== 'B'; });
      for (const id of strengthOrder(s)) if (order.length < k.size && !order.includes(id)) order.push(id);
      field = order.slice(0, k.size);
    }
    if (field.length < k.size) { e.stage = 'done'; e.skipped = true; return; }
    Object.assign(e, (e.kind === 'ewc' ? cups.buildDouble : cups.buildCup)(ev, { id: e.id, name: e.name, kind: e.kind, startDate: e.startDate, endDate: e.endDate, groupBestOf: bo(s, e.kind, 'group'), playoffBestOf: bo(s, e.kind, 'playoff'), finalBestOf: bo(s, e.kind, 'final') }, field), { uxEv: true, uxKind: e.kind, season: e.season, id: e.id });
    e.kind = e.uxKind; // buildCup tags it 'bcup' unless the plan carried a kind (it does); keep our own kind explicit
  }
  function step(s, rand) {
    const u = ens(s); plan(s); planWinter(s);
    for (const e of u.events) {
      if (e.stage === 'done' || e.swiss) continue; // Swiss events belong to ux-swiss.js
      if (e.stage === 'pending') { if (addDays(e.startDate, -2) > s.currentDate) continue; draw(s, e); if (e.stage === 'done' || e.stage === 'pending') continue; }
      const was = e.stage;
      if (e.kind === 'challenger' && e.region !== s.userRegion) {
        if (s.currentDate < e.endDate) continue;
        engine.uxSwiss.keepStrength(() => cups.runCup(ev, e, (slot) => engine.uxSwiss.simulate(s, slot.teamA, slot.teamB, slot.bestOf, rand || Math.random)));
      } else if (e.kind === 'challenger') runChallenger(s, e, rand || Math.random);
      else for (let i = 0; i < 4 && cups.stepCup(ev, e, { create: (slot, c) => { createFixture(s, c, slot); }, result: resultOf(s) }); i++);
      if (was !== 'done' && e.stage === 'done') finish(s, e);
    }
  }

  // ---------- hooks ----------
  const adv = engine.advance;
  if (typeof adv === 'function') engine.advance = function advanceWithMajors(s) { const r = adv.apply(this, arguments); const rand = arguments[1]; if (s && s.teams && s.fixtures) safe('step', () => step(s, rand)); return r; };
  // After the user's match the game hands over the next series at once for its own events; ours are not in state.events, so chain them the same way
  // (open the next round, run days until the user's next match of this event or until they are out / it is over): no skipping a day between matches.
  const nus = engine.nextUserSeries;
  if (typeof nus === 'function') engine.nextUserSeries = function nextUserSeriesWithMajors(s, rand, fixtureId) {
    const fx = s && s.fixtures && s.uxMajors ? engine.fixtureById(s, fixtureId) : null;
    const e = fx && fx.xevId != null ? ens(s).events.find((x) => x.id === fx.xevId && !x.swiss) : null;
    if (!e) return nus.apply(this, arguments);
    const mine = (f) => f && (f.homeId === s.userTeamId || f.awayId === s.userTeamId);
    for (let i = 0; i < 14; i++) {
      safe('step', () => step(s, rand));
      const due = s.fixtures.find((f) => !f.played && f.xevId === e.id && mine(f) && f.date <= s.currentDate);
      if (due) return due;
      if (e.stage === 'done' || ev.teamEliminated(e.slots || [], s.userTeamId)) return null;
      const r = engine.advance(s, rand, 'day');
      if (r.stopped === 'matchday') { const f = engine.fixtureById(s, r.fixtureId); return f && f.xevId === e.id ? f : null; }
      if (r.stopped !== 'day') return null;
    }
    return null;
  };
  const nxt = engine.startNextSeason;
  if (typeof nxt === 'function') engine.startNextSeason = function startNextSeasonWithMajors(s) {
    safe('ranking', () => { const o = rankingOrder(s); ens(s).lastRanking = o.slice(0, 16); ens(s).lastPoints = { ...(s.ranking || {}) }; });
    // keep the finished season small: only your own Challenger results go into the history, other cups keep their table and champion
    safe('trim', () => {
      const done = new Set(ens(s).events.filter((e) => e.kind === 'challenger' && e.stage === 'done').map((e) => e.id));
      s.fixtures = s.fixtures.filter((f) => !done.has(f.xevId) || f.homeId === s.userTeamId || f.awayId === s.userTeamId);
      for (const f of s.fixtures) if (done.has(f.xevId)) { f.games = []; f.scorerIds = []; f.assistIds = []; f.compact = true; }
      for (const e of ens(s).events) if (done.has(e.id)) { e.slots = []; e.groups = []; }
      // unified careers keep history from the Top 16 on: Play-Ins and Swiss stages go with their season, a Challenger table one season later
      if (s.u64) ens(s).events = ens(s).events.filter((e) => !e.swiss && !(e.kind === 'challenger' && e.season < s.season));
    });
    const r = nxt.apply(this, arguments); safe('plan', () => { plan(s); planWinter(s); }); return r;
  };
  const gen = engine.generateLeague;
  if (typeof gen === 'function') engine.generateLeague = function generateLeagueWithMajors() { const s = gen.apply(this, arguments); safe('plan', () => { plan(s); planWinter(s); }); return s; };

  // group tables of the live events for the UI (the game builds them for state.events only)
  const gt = engine.groupTables;
  if (typeof gt === 'function' && typeof engine.groupTable === 'function') {
    engine.groupTables = function groupTablesWithMajors(s) {
      const out = gt.apply(this, arguments);
      safe('group tables', () => {
        const u = s && s.uxMajors; if (!u) return;
        const fx = new Map((s.fixtures || []).map((f) => [f.id, f]));
        for (const e of u.events) if ((e.groups || []).length && !(e.kind === 'challenger' && e.region !== s.userRegion)) { out[e.id] = {}; for (const g of e.groups) out[e.id][g.prefix] = engine.groupTable(s, e, g, fx); }
      });
      return out;
    };
  }

  const api = { plan, step, KINDS, ens };
  engine.uxMajors = api;
  log('ux-majors installed');
  return api;
}

module.exports = { install, KINDS, prizeTable };
