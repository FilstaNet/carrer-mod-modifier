'use strict';
// Unified 64-team system, phase 2 (UNIFIED64_PLAN.md): every region is one pool of 64 clubs in the game's own region (no Tier A / B split).
// New careers only: the career carries state.u64, old saves never do. Off unless wrapEngine gets { u64: true } (until the later phases exist).
//   state.u64 = { v, reserve }   team.u64Rank = 1..64 by starting strength   team.orgless = started at rank 41-64
const L = require('./btier-loader');

const ORGLESS_FROM = 41;
// an Orgless club pays its starting three itself (measured: 300-350 a week): its money covers a season of that on top of what is left to spend
const SEASON_WAGES = 19000; // 53 weeks x 350, rounded up

// A copy of `base` (the game data with the 16 extra clubs) where every region is filled to 64 clubs.
function poolReal(base) {
  const { active, reserve } = L.loadU64(base, [L.EXTRA_FILE, base.tierBWorld || L.DEFAULT_FILE, L.U64_FILE]);
  const toGame = ({ players, homeRegion, region, needsVerification, source, ...extra }) => ({
    ...extra, // World-editor edits (tag, colours, logo ...) ride along
    strength: Math.round(players.reduce((a, p) => a + p.baseStrength, 0) / players.length),
    players: players.map((p) => (p.custom ? { ...p } : { name: p.name, age: p.age, born: p.born, nation: p.nation, baseStrength: p.baseStrength }))
  });
  const real = { ...base, __u64: true, regions: base.regions.map((r) => ({ ...r, teams: [...r.teams, ...active.filter((t) => t.homeRegion === r.id).map(toGame)] })) };
  return { real, mods: active, reserve };
}

// h: helpers of btier-state.js (passed in, it requires this module)
function install(engine, h, { log = () => {}, reserve } = {}) {
  const safe = (what, fn) => { try { fn(); } catch (e) { log('u64: ' + what + ' failed: ' + e.stack); } };
  const preview = engine.clubPreview;
  const generate = engine.generateLeague;
  if (typeof preview !== 'function' || typeof generate !== 'function') return;

  // The new-career club list, strongest first, with rank, Orgless tag and the budget / worth the career will really use.
  function clubList(pool) {
    const mod = new Set([...pool.mods, ...L.loadExtraA(pool.real)].map((t) => t.name));
    return preview.call(engine, pool.real).map((r) => {
      const clubs = r.clubs.slice().sort((a, b) => b.strength - a.strength || a.name.localeCompare(b.name))
        .map((c, i) => ({ ...c, u64Rank: i + 1, orgless: i + 1 >= ORGLESS_FROM, logo: c.logo || (mod.has(c.name) ? 'btier:' + c.name : c.logo) }));
      // Orgless money: a share of the weakest organisation's (that is what it can spend) plus the season's wages
      const orgs = clubs.filter((c) => !c.orgless);
      const refBudget = Math.max(20000, Math.min(...orgs.map((c) => c.budget)));
      const refWorth = Math.min(...orgs.map((c) => c.worth));
      return { ...r, clubs: clubs.map((c) => (c.orgless ? { ...c, budget: h.tierBBudget(c.name, c.strength, refBudget) + SEASON_WAGES, worth: h.tierBWorth(c.name, c.strength, refWorth) } : c)) };
    });
  }
  const poolOf = (real) => poolReal(h.withExtraA(real));
  // Player Career starts a game without the mod, so each club of the game's own list carries the game's figures: the screen
  // shows only those clubs there (src/ui/player-vanilla-ui.js).
  function markGameClubs(list, real) {
    if (!h.gamePreview) return list;
    const own = new Map(h.gamePreview.call(engine, real).flatMap((r) => r.clubs.map((c) => [r.id + '|' + c.name, c])));
    return list.map((r) => ({ ...r, clubs: r.clubs.map((c) => {
      const g = own.get(r.id + '|' + c.name);
      return g ? { ...c, game: { logo: g.logo, strength: g.strength, stars: g.stars, budget: g.budget, worth: g.worth, expectations: g.expectations } } : c;
    }) }));
  }

  engine.clubPreview = function clubPreviewUnified(real) {
    if (!real || !Array.isArray(real.regions)) return preview.apply(this, arguments);
    try { return markGameClubs(clubList(poolOf(real)), real); } catch (e) { log('u64: club list failed, game list used: ' + e.stack); return preview.apply(this, arguments); }
  };

  function setUp(state, pool) {
    state.u64 = { v: 1, reserve: null, slots: engine.MAJOR_SLOTS || {} }; // Major places per region, for the standings screen
    safe('ratings', () => { const extra = L.loadExtraA(pool.real); h.pinRatings(state, engine, [...pool.mods, ...extra], extra); });
    const byName = new Map(clubList(pool).flatMap((r) => r.clubs).map((c) => [c.name, c]));
    for (const t of state.teams) {
      const c = !t.nation && byName.get(t.name);
      if (!c) continue;
      t.u64Rank = c.u64Rank; t.orgless = c.orgless;
      if (c.orgless) { t.budget = c.budget; if (t.id === state.userTeamId && state.seasonStart) state.seasonStart.budget = c.budget; }
    }
    // clubs the mod adds sign players from abroad as residents of their region, or the one-import rule would count them as imports
    const modNames = new Set(pool.mods.map((t) => t.name));
    const mine = new Map(state.teams.filter((t) => modNames.has(t.name)).map((t) => [t.id, t.region]));
    for (const p of state.players) if (mine.has(p.teamId)) p.home = mine.get(p.teamId);
    safe('reserve', () => { if (reserve) reserve.init(state, pool.reserve); });
    safe('orgless', () => { if (engine.u64Club) engine.u64Club.start(state, clubList(pool)); });
    safe('staff', () => { if (engine.uxClub) engine.uxClub.staff.fixStart(state); }); // organisations too small for the game's three scouts
  }

  // Player Career: Normal (default) plays the game's own clubs and events, Extended plays the 64-club pool and our events.
  engine.generateLeague = function generateLeagueUnified(config, rand) {
    if (!config || (config.mode === 'player' && !config.extended && !engine.playerExtended) || !config.real || !Array.isArray(config.real.regions)) return generate.apply(this, arguments);
    let pool;
    try { pool = poolOf(config.real); } catch (e) { log('u64: could not build the pool, old system used: ' + e.stack); return generate.apply(this, arguments); }
    const state = generate.call(this, { ...config, real: pool.real }, rand); // real.__u64: the Tier B wrapper passes it through
    safe('set-up', () => setUp(state, pool));
    return state;
  };

  // one day at a time, so the mid-season prospects are never skipped by a long jump
  const advance = engine.advance;
  if (reserve && typeof advance === 'function') engine.advance = function advanceUnified(state, rand, mode) {
    if (!state || !state.u64) return advance.apply(this, arguments);
    let r = { stopped: 'day' };
    for (let i = 0, days = mode === 'next' ? 200 : 1; i < days && r.stopped === 'day'; i++) {
      r = advance.call(this, state, rand, 'day');
      safe('mid-season prospects', () => reserve.midSeason(state));
    }
    return r;
  };
  const next = engine.startNextSeason;
  if (reserve && typeof next === 'function') engine.startNextSeason = function startNextSeasonUnified(state) {
    const prev = state && state.season;
    const r = next.apply(this, arguments);
    safe('reserve pool', () => { if (state.u64 && state.season !== prev) reserve.seasonEnd(state); });
    return r;
  };
}

module.exports = { install, poolReal, ORGLESS_FROM, SEASON_WAGES };
