'use strict';
// Unified 64-team system, phase 6 (UNIFIED64_PLAN.md): Orgless clubs, the sponsor signing, and the board of a unified career.
//   team.orgless      no organisation. team.u64Start = the budget it gets every season, team.u64Grant = what an organisation brings on signing.
//   team.u64Top32     { season, n, best }: 2 Top 32 finishes in one season earn an organisation (u64-market.js takes them away again). AI clubs sign at once;
//   state.u64.offers  the user gets 1-4 sponsor offers right after the second Top 32 (14 days; with the market switched off: not then) and
//                     again when the new season starts (until Open 1's Play-In is drawn), picks one or stays Orgless.
//   team.u64Deal      the accepted offer: its board target and split bonus, for the signing season and the next.
//   team.signed       { season, split }: the board's targets start the split after.
// While the user's club is Orgless: it signs, buys and sells players and pays their wages from a small wage budget; no staff, nothing else bought
// or hosted, no job offers, no board and no sacking. The starting three renew by themselves; nobody bids for a player who is not listed for sale.
const WARN = 4, SACK = 6; // the game's BOARD_WARN_AT / BOARD_SACK_AT
const MID_SEASON_DAYS = 14; // to answer offers that arrive during a season
const plusDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const WAGE_ROOM = 200; // weekly wage room an Orgless club has above its squad's bill at the start of a season (real-money scale)
const WEEKS = 53; // wage payments in a season
const { SEASON_WAGES } = require('./u64-pool');
const NO = 'Your club has no organisation yet. Reach the Top 32 of an Open twice in one season to get sponsor offers.';
// board target per level: placing needed in an Open of the split (entry clubs may also reach the Top 16 of that Open's Challenger Cup)
const LEVELS = { top: { open: 8 }, high: { open: 16 }, mid: { open: 32 }, entry: { open: 48, cup: 16 } };
// sponsor offers: grant and bonus (per split whose target is met) as shares of the club's signing grant
const OFFERS = [
  { id: 'local', name: 'Local sponsor', level: 'entry', grant: 0.8, bonus: 0.05, need: () => true },
  { id: 'regional', name: 'Regional organisation', level: 'mid', grant: 1, bonus: 0.1, need: (n) => n >= 3 },
  { id: 'national', name: 'National organisation', level: 'high', grant: 1.3, bonus: 0.15, need: (n, best) => best <= 16 },
  { id: 'elite', name: 'Elite organisation', level: 'top', grant: 1.75, bonus: 0.25, need: (n, best) => best <= 8 }
];
const levelOfRank = (rank) => (rank <= 12 ? 'top' : rank <= 32 ? 'mid' : 'entry');
// 2 or 3 targets met out of a split's 3 Opens is a pass
const pressureFor = (met, need) => (met >= need ? (met > need ? -2 : -1) : met === need - 1 ? 1.5 : 2.5);
// an organisation brings the weakest organisation's starting money, up to half as much again for the lowest ranked club
const grantFor = (rank, ref) => Math.round((ref * (1 + 0.5 * Math.min(1, Math.max(0, (rank - 41) / 23)))) / 100) * 100;
const goalText = (lv) => 'Top ' + LEVELS[lv].open + (LEVELS[lv].cup ? ' in the Open or Top ' + LEVELS[lv].cup + ' in the Challenger Cup' : ' in the Open');
// results: { n: Top 32 finishes, best: best Open placing } of a season
const offersFor = (results, grant) => (!results || !(results.n >= 2) ? [] : OFFERS.map((o, i) => ({ o, stars: i + 1 })).filter(({ o }) => o.need(results.n, results.best || 99))
  .map(({ o, stars }) => ({ id: o.id, name: o.name, stars, level: o.level, goal: goalText(o.level), grant: Math.round((grant * o.grant) / 100) * 100, bonus: Math.round((grant * o.bonus) / 100) * 100 })));

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.u64Club) return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('u64-club: ' + what + ' failed: ' + e.stack); return undefined; } };
  const me = (s) => (s && s.u64 && s.userTeamId != null ? engine.teamById(s, s.userTeamId) : null);
  // Player Career: the club is run by the game, so it is treated like any computer club (no Orgless rules, no board of ours)
  const player = (s) => !!s && s.mode === 'player';
  const orgless = (s) => { const t = me(s); return !!t && !!t.orgless && !player(s); };
  const squad = (s, t) => (t.playerIds || []).map((id) => engine.playerById(s, id)).filter((p) => p && !p.retired);
  const inbox = (s, type, title, body) => { s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type, title, link: 'inbox', body }); };
  const ordinal = (n) => { const v = n % 100, w = ['th', 'st', 'nd', 'rd']; return n + (w[(v - 20) % 10] || w[v] || w[0]); };
  const brd = (s) => s.u64.board || (s.u64.board = { judged: {}, stash: null });

  // ========================= Orgless =========================
  // Re-applied around every day: the game keeps its own offers, staff and board running.
  function enforce(s) {
    if (!orgless(s)) return;
    const t = me(s);
    // careers made before this rule paid nothing and carried a placeholder wage budget: give them their wages back
    if (t.u64WageBudget != null) {
      for (const p of squad(s, t)) if (p.u64Wage != null) { p.wage = p.u64Wage; delete p.u64Wage; }
      t.wageBudget = t.u64WageBudget; delete t.u64WageBudget;
      if ((s.staff || []).length) s.staff = [];
      wageFloor(s);
    }
    // careers made before the season's wages were included in the budget get them once
    if (!t.u64Covered) { t.u64Covered = true; t.budget += SEASON_WAGES; if (t.u64Start != null) t.u64Start += SEASON_WAGES; }
    const core = new Set(t.lineup || []);
    for (const p of squad(s, t)) {
      if ((core.has(p.id) || p.isUser) && !(p.contractSeasons >= 2)) p.contractSeasons = 2;
      p.wantsOut = false; p.refusing = false;
    }
    if ((s.staff || []).length) s.staff = [];
    const mine = new Set(t.playerIds);
    if (Array.isArray(s.offersIn)) s.offersIn = s.offersIn.filter((o) => { const p = mine.has(o.playerId) && engine.playerById(s, o.playerId); return !p || !!p.transferListed; });
  }
  // an Orgless club always has some wage room at the start of a season, in the game's money scale
  function wageFloor(s) {
    const t = me(s);
    if (!orgless(s)) return;
    const bill = squad(s, t).reduce((a, p) => a + (p.wage || 0), 0);
    const room = typeof engine.realMoney === 'function' && !engine.realMoney(s) ? WAGE_ROOM * 32 : WAGE_ROOM;
    t.wageBudget = Math.max(t.wageBudget || 0, Math.ceil((bill + room) / 50) * 50);
  }
  // dearer players than at the start: the new season's money still covers their wages
  function coverWages(s) {
    const t = me(s);
    if (orgless(s)) t.budget = Math.max(t.budget, Math.ceil((squad(s, t).reduce((a, p) => a + (p.wage || 0), 0) * WEEKS) / 500) * 500);
  }

  // beta.34 charges only the wages above the wage budget (the board pays the rest). An Orgless club has no board, so it also
  // pays the covered part, on the same monthly day. trainingFade marks that game: an older one already charged everything.
  function ownWages(s, paidBefore) {
    if (!orgless(s) || typeof engine.trainingFade !== 'function' || s.wagesPaid === paidBefore) return;
    const t = me(s), bill = squad(s, t).reduce((a, p) => a + (p.isUser ? 0 : p.wage || 0), 0);
    const due = Math.round((Math.min(bill, t.wageBudget || 0) * 52) / 12);
    if (!due) return;
    t.budget -= due;
    if (engine.pushLedger) engine.pushLedger(s, 'wages', -due, 'Wages');
  }

  const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : n);
  function sign(s, t, split, deal) {
    const mine = t.id === s.userTeamId && !player(s), grant = deal ? deal.grant : t.u64Grant || 0;
    t.orgless = false; t.signed = { season: s.season, split };
    if (deal) t.u64Deal = { id: deal.id, name: deal.name, level: deal.level, bonus: deal.bonus };
    t.budget = Math.max(0, t.budget) + grant;
    if (mine) {
      const bill = squad(s, t).reduce((a, p) => a + (p.wage || 0), 0);
      t.wageBudget = Math.max(t.wageBudget || 0, Math.ceil((bill * 1.5) / 100) * 100 + 600);
      s.boardPressure = 0;
      inbox(s, 'news', 'An organisation signs your roster', (deal ? 'You signed with: ' + deal.name + '. ' : 'An organisation has signed ' + t.name + '. ') + 'They bring ' + money(grant) +
        '. Staff, facilities and hosting are yours to run now.' + (deal ? ' Board target at two of the three Opens in each split: ' + goalText(deal.level) + '. Each split on target pays ' + money(deal.bonus) + '.' : ''));
      if (grant && engine.pushLedger) safe('ledger', () => engine.pushLedger(s, 'sponsor', grant, 'Organisation signing'));
    }
    const mt = me(s);
    if (mt && mt.region === t.region && typeof engine.pushNews === 'function') safe('news', () => engine.pushNews(s, () => 0.5, { category: 'transfer', teamId: t.id, data: { kind: 'u64-signed' }, headline: t.name + ' sign with an organisation', body: t.name + ' have earned an organisation after two Top 32 finishes this season.' }));
  }

  // once an Open is over: every Orgless club that was in its Top 32 (the Swiss field) counts it
  function countTop32(s) {
    for (const e of (s.uxMajors && s.uxMajors.events) || []) {
      if (!e.swiss || e.playin || e.counted || e.stage !== 'done' || e.season !== s.season) continue;
      const open = (s.events || []).find((o) => o.id === e.openId);
      if (!open || open.stage !== 'done') continue;
      e.counted = true;
      for (const id of e.field) {
        const t = engine.teamById(s, id);
        if (!t || !t.orgless) continue;
        const c = t.u64Top32 && t.u64Top32.season === s.season ? t.u64Top32 : (t.u64Top32 = { season: s.season, n: 0 });
        const row = (open.standings || []).find((x) => x.teamId === id);
        if (row && row.placement) c.best = Math.min(c.best || 99, row.placement);
        if (++c.n < 2) continue;
        if (id !== s.userTeamId || player(s)) sign(s, t, open.split);
        else if (c.n === 2 && s.u64.market !== false) makeOffers(s, c, plusDays(s.currentDate, MID_SEASON_DAYS));
        else if (c.n === 2) inbox(s, 'info', 'Sponsors are watching', 'Two Top 32 finishes this season. Sponsor offers arrive when the new season starts; better results bring more and richer offers.');
      }
    }
  }

  // ========================= sponsor offers =========================
  function makeOffers(s, results, until) {
    const t = me(s), list = t && t.orgless ? offersFor(results, t.u64Grant || 0) : [];
    if (!list.length) return;
    const first = (s.events || []).filter((e) => e.kind === 'open').map((e) => e.startDate).sort()[0];
    // a week before Open 1: the day before its Play-In is drawn
    const expires = until || (first ? plusDays(first, -7) : plusDays(s.currentDate, 45));
    s.u64.offers = { season: s.season, expires, list };
    inbox(s, 'info', 'Sponsor offers for ' + t.name + ': ' + list.length, list.map((o) => o.name + ' (' + '★'.repeat(o.stars) + '): ' + money(o.grant) + ' on signing, ' + money(o.bonus) + ' for each split on target. Target: ' + o.goal + '.').join('\n') +
      '\nOpen the Board window to sign one by ' + expires + ', or stay without an organisation.');
  }
  function expireOffers(s) {
    const d = s.u64.offers;
    if (!d || s.currentDate <= d.expires) return;
    s.u64.offers = null;
    inbox(s, 'info', 'The sponsor offers have expired', 'You stay without an organisation. Two Top 32 finishes in one season bring offers again when the next season starts.');
  }
  function answer(s, a) {
    const d = s.u64 && s.u64.offers, t = me(s);
    if (!d || !orgless(s) || s.currentDate > d.expires) return { ok: false, error: 'There is no open sponsor offer.' };
    if (a.a === 'decline') { s.u64.offers = null; return { ok: true }; }
    const o = a.a === 'accept' && d.list.find((x) => x.id === a.id);
    if (!o) return { ok: false, error: 'That offer is not available.' };
    s.u64.offers = null;
    // judged from the split after the last one that has started (before Open 1: from split 1)
    sign(s, t, Math.max(0, ...(s.events || []).filter((e) => e.kind === 'open' && e.startDate <= s.currentDate).map((e) => e.split)), o);
    before(s);
    return { ok: true };
  }

  // ========================= board =========================
  const strength = (s, t) => { try { return engine.teamStrength(s, engine.autoLineup(s, t)); } catch (e) { return 0; } };
  function level(s) {
    const t = me(s), b = brd(s);
    if (t.signed && s.season <= t.signed.season + 1) return t.u64Deal ? t.u64Deal.level : 'entry'; // newly signed
    if (b.levelSeason !== s.season || b.levelTeam !== t.id) {
      const rows = s.teams.filter((x) => !x.nation && x.region === t.region).map((x) => ({ id: x.id, v: strength(s, x) })).sort((a, c) => c.v - a.v || a.id - c.id);
      b.level = levelOfRank(rows.findIndex((x) => x.id === t.id) + 1); b.levelSeason = s.season; b.levelTeam = t.id;
    }
    return b.level;
  }
  const judgedSplit = (t, season, split) => !t.orgless && (!t.signed || season > t.signed.season || split > t.signed.split);

  // Keeps the game's own targets off: no Open target for anyone (ours replace it); the Major / Worlds target stays only for a top club.
  function ensure(s) {
    const t = me(s);
    if (!t || player(s)) return false;
    const b = brd(s), be = s.boardExpect || {};
    if (be.domestic > 0) b.stash = { continental: be.continental, domestic: be.domestic }; // the game set (or revised) its own
    const top = !t.orgless && judgedSplit(t, s.season, 2) && level(s) === 'top';
    s.boardExpect = Object.assign({}, be, { domestic: 0, continental: top && b.stash ? b.stash.continental : 1 });
    if (t.orgless) {
      s.boardPressure = 0; s.sacked = false; delete s.sackedReason;
      if ((s.inbox || []).some((m) => m.type === 'board')) s.inbox = s.inbox.filter((m) => m.type !== 'board');
    }
    return true;
  }

  // The user's targets for one split: [{name, done, placement, cupPlacement, met}]
  function splitRows(s, split, lv) {
    const t = me(s), cups = ((s.uxMajors && s.uxMajors.events) || []).filter((e) => e.kind === 'challenger' && e.season === s.season && e.region === t.region);
    return (s.events || []).filter((e) => e.kind === 'open' && e.split === split).map((o) => {
      const cup = cups.find((e) => e.openId === o.id);
      const row = (o.standings || []).find((x) => x.teamId === t.id), cc = cup && (cup.standings || []).find((x) => x.teamId === t.id);
      const done = o.stage === 'done' && !!o.swOut && (!cup || cup.stage === 'done');
      const goal = LEVELS[lv];
      return { name: o.name, split, done, placement: row ? row.placement : null, cupPlacement: cc ? cc.placement : null, met: !!(row && row.placement <= goal.open) || !!(goal.cup && cc && cc.placement <= goal.cup) };
    });
  }

  function judge(s) {
    const t = me(s);
    if (!t || player(s) || t.orgless || s.sacked) return;
    const b = brd(s);
    for (const split of [...new Set((s.events || []).filter((e) => e.kind === 'open').map((e) => e.split))]) {
      const key = t.id + ':' + s.season + ':' + split;
      if (b.judged[key] || !judgedSplit(t, s.season, split)) continue;
      const lv = level(s), rows = splitRows(s, split, lv);
      if (!rows.length || !rows.every((x) => x.done)) continue;
      b.judged[key] = true;
      const need = Math.min(2, rows.length), met = rows.filter((x) => x.met).length, add = pressureFor(met, need);
      const said = 'You met the target (' + goalText(lv) + ') at ' + met + ' of ' + rows.length + ' Opens in split ' + split + '; the board wanted ' + need + '.';
      s.boardPressure = Math.max(0, (s.boardPressure || 0) + add);
      if (add < 0) {
        const deal = t.signed && s.season <= t.signed.season + 1 ? t.u64Deal : null, bonus = deal ? deal.bonus : 0;
        if (bonus) { t.budget += bonus; if (engine.pushLedger) safe('ledger', () => engine.pushLedger(s, 'sponsor', bonus, deal.name + ' bonus')); }
        inbox(s, 'board', 'The board are pleased with split ' + split, said + (bonus ? ' Sponsor bonus: ' + money(bonus) + '.' : '')); continue;
      }
      if (s.boardPressure >= SACK) {
        s.sacked = true; s.sackedReason = said + ' The board have terminated your contract.';
        inbox(s, 'board', 'You have been sacked', s.sackedReason); return;
      }
      inbox(s, 'board', s.boardPressure >= WARN ? 'FINAL WARNING from the board' : 'The board expected more from split ' + split, said);
    }
  }

  function summary(s) {
    const t = me(s), p = s.boardPressure || 0, be = s.boardExpect || {};
    const events = t.orgless ? [] : [...new Set((s.events || []).filter((e) => e.kind === 'open').map((e) => e.split))].filter((sp) => judgedSplit(t, s.season, sp))
      .flatMap((sp) => splitRows(s, sp, level(s))).map((x) => ({ name: x.name, kind: 'open', split: x.split, target: LEVELS[level(s)].open, done: x.done, placement: x.placement, met: x.met }));
    const next = events.find((e) => !e.done);
    return { eventName: next ? next.name : null, target: next ? next.target : null, mood: p >= WARN ? 'warning' : p > 0 ? 'pressure' : 'ok', pressure: p, warnAt: WARN, sackAt: SACK, bySplit: true, splitNeed: 2, events,
      soft: !t.orgless && be.financial != null ? { financial: be.financial, brand: be.brand, youth: be.youth } : null, u64: { orgless: !!t.orgless, level: t.orgless ? null : level(s), goal: t.orgless ? null : goalText(level(s)), review: !t.orgless && s.u64.warned === s.season && s.u64.market !== false } };
  }

  // one entry per judged split, in the shape the game's Board window draws
  function domestic(events, lv) {
    if (!events.length) return { judged: false, target: null, need: 0, splits: [], status: 'none' };
    const splits = [...new Set(events.map((e) => e.split))].map((split) => {
      const rows = events.filter((e) => e.split === split), need = Math.min(2, rows.length);
      const met = rows.filter((e) => e.done && e.met).length, left = rows.filter((e) => !e.done).length;
      const status = met >= need ? 'met' : met + left < need ? 'missed' : left === rows.length ? 'later' : met < rows.length - left ? 'risk' : 'on';
      return { split, status, met, need, rows: rows.map((e) => ({ name: e.name, done: e.done, place: e.placement, met: e.done ? !!e.met : null })) };
    });
    const now = splits.find((x) => x.rows.some((r) => !r.done)) || splits[splits.length - 1];
    return { judged: true, target: LEVELS[lv].open, need: 2, splits, status: now.status === 'later' ? 'on' : now.status };
  }

  // ========================= hooks =========================
  const before = (s) => { if (!s || !s.u64) return; safe('orgless', () => enforce(s)); safe('board', () => ensure(s)); };
  const after = (s) => { if (!s || !s.u64) return; safe('signing', () => countTop32(s)); safe('judge', () => judge(s)); safe('offers', () => expireOffers(s)); before(s); };
  for (const name of ['advance', 'nextUserSeries', 'progressEvents']) {
    const fn = engine[name];
    if (typeof fn !== 'function') continue;
    engine[name] = function orglessAndBoard(s) { before(s); const paid = s && s.wagesPaid; const r = fn.apply(this, arguments); safe('own wages', () => ownWages(s, paid)); after(s); return r; };
  }
  const nxt = engine.startNextSeason;
  if (typeof nxt === 'function') engine.startNextSeason = function startNextSeasonOrgless(s) {
    before(s);
    const prev = s && s.season;
    const mt = s && me(s), results = mt && mt.orgless && mt.u64Top32 && mt.u64Top32.season === prev ? { ...mt.u64Top32 } : null;
    const r = nxt.apply(this, arguments);
    if (s && s.u64 && s.season !== prev) {
      // a fresh budget every season, nothing carried over
      safe('budgets', () => { for (const t of s.teams) if (t.orgless && t.u64Start != null) t.budget = t.u64Start; });
      safe('orgless', () => enforce(s)); safe('wages', () => { wageFloor(s); coverWages(s); });
      safe('offers', () => { s.u64.offers = null; makeOffers(s, results); });
    }
    before(s);
    return r;
  };

  // what an Orgless user cannot do
  const block = (name) => {
    const fn = engine[name];
    if (typeof fn !== 'function') return;
    engine[name] = function orglessGuard(s) {
      if (orgless(s)) return { ok: false, error: NO };
      const r = fn.apply(this, arguments);
      safe('orgless', () => enforce(s));
      return r;
    };
  };
  for (const name of ['buyFacility', 'setTransferBudget', 'buyDrill', 'startScouting', 'respondCoachOffer', 'dmOffer', 'dmAccept']) block(name);
  const HOSTING = new Set(['host', 'show', 'smatch', 'staffhire', 'stafffire']);
  const placeBet = engine.placeBet;
  if (typeof placeBet === 'function') engine.placeBet = function orglessActions(s, kind) {
    if (typeof kind === 'string' && kind.indexOf('u64:') === 0) return safe('answer', () => answer(s, JSON.parse(kind.slice(4)))) || { ok: false, error: 'That could not be done.' };
    if (orgless(s) && typeof kind === 'string' && /^ux\w*:\{/.test(kind)) {
      const a = safe('action', () => JSON.parse(kind.slice(kind.indexOf(':') + 1)));
      if (a && HOSTING.has(a.a)) return { ok: false, error: NO };
    }
    return placeBet.apply(this, arguments);
  };

  for (const [name, patch] of [['boardSummary', (s) => summary(s)], ['boardDetail', (s, d) => {
    const sm = summary(s), t = me(s);
    d.domestic = domestic(sm.events, sm.u64.level);
    // priority shown on the tile: 5 = critical (top clubs), 3 = medium (entry clubs)
    d.levels = Object.assign({}, d.levels, { domestic: d.domestic.judged ? { top: 5, high: 4, mid: 4, entry: 3 }[sm.u64.level] : 0, continental: sm.u64.level === 'top' && d.levels ? d.levels.continental : 0 });
    if (sm.u64.level !== 'top') d.continental = { judged: false, target: null, events: [], majorRace: null, worldsRace: { position: 1, direct: 1, lcqTo: 1 }, status: 'none' };
    d.u64 = { ...sm.u64, events: sm.events, orgless: !!t.orgless };
    return d;
  }]]) {
    const fn = engine[name];
    if (typeof fn !== 'function') continue;
    engine[name] = function unifiedBoard(s) {
      if (!me(s) || player(s)) return fn.apply(this, arguments);
      safe('sync', () => ensure(s));
      const d = fn.apply(this, arguments);
      return safe(name, () => patch(s, d)) || d;
    };
  }

  // called by u64-pool.js when a career is created
  function start(s, list) {
    for (const r of list) {
      const ref = Math.max(20000, Math.min(...r.clubs.filter((c) => !c.orgless).map((c) => c.budget)));
      for (const t of s.teams) if (!t.nation && t.region === r.id && t.orgless) { t.u64Start = t.budget; t.u64Grant = grantFor(t.u64Rank || 64, ref); t.u64Covered = true; }
    }
    if (orgless(s)) { s.staff = []; wageFloor(s); }
    before(s);
    const t = me(s);
    if (!t || player(s)) return;
    if (t.orgless) {
      inbox(s, 'info', 'You are on your own', t.name + ' have no organisation yet: no staff or facilities, and no board. You can sign, buy and sell players; wages come out of your money every week and a new budget arrives every season. Reach the Top 32 of an Open twice in one season and sponsors will make you offers.');
      return;
    }
    // the game's welcome mail states its own Open target
    for (const m of s.inbox) if (m.type === 'board') m.body = m.body.replace(/At the regional Opens we expect[^.]*\./, 'At the regional Opens we expect this at two of the three Opens in each split: ' + goalText(level(s)) + '.');
  }

  // a club that has just lost its organisation gets the Orgless rules and a season's wage room at once (u64-market.js)
  const settle = (s) => { enforce(s); wageFloor(s); coverWages(s); before(s); };

  const api = { settle, start, enforce, ensure, judge, countTop32, sign, makeOffers, summary, level, LEVELS };
  engine.u64Club = api;
  log('u64-club installed');
  return api;
}

module.exports = { install, levelOfRank, pressureFor, grantFor, offersFor, LEVELS, WAGE_ROOM };
