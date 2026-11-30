'use strict';
// Smaller saves for long careers. The game archives every season in full (state.seasonHistory): every match with each player's line of
// every game, and an entry for every player. Measured in a 64-club career: about 1.6-2 MB a season, half of it those per-game lines.
// Seasons older than the newest KEEP_FULL lose them for matches that are not yours. Kept: every series and game score, shots, saves,
// scorers and replays (all Season history shows), and the whole of any match of your club or one you played in (your Career story
// reads those). Players who played no game that season lose their empty stat block (Season history lists only players with games).
const KEEP_FULL = 2;

function compactSeason(h) {
  if (!h || h.uxLite) return false;
  const me = h.userTeamId, pid = h.userPlayerId;
  const entry = new Set((h.teams || []).filter((t) => t.entry).map((t) => t.id)); // your side in a 1v1 / 2v2 event
  const yours = (f) => f.homeId === me || f.awayId === me || entry.has(f.homeId) || entry.has(f.awayId) ||
    (pid != null && (f.games || []).some((g) => (g.homeLines || []).concat(g.awayLines || []).some((l) => l && l.id === pid)));
  for (const f of h.fixtures || []) {
    if (yours(f)) continue;
    for (const g of f.games || []) { delete g.homeLines; delete g.awayLines; }
  }
  for (const p of h.players || []) if (p.season && !p.season.games) delete p.season;
  h.uxLite = true;
  return true;
}

// returns how many seasons were made smaller now
function compactHistory(state) {
  const list = state && state.seasonHistory;
  if (!Array.isArray(list) || list.length <= KEEP_FULL) return 0;
  const newest = new Set(list.slice().sort((a, b) => b.season - a.season).slice(0, KEEP_FULL));
  let n = 0;
  for (const h of list) if (!newest.has(h) && compactSeason(h)) n++;
  return n;
}

// After each season change, and on the first day of a loaded career (older saves): a season already done is skipped by its flag.
function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxCompact) return null;
  const run = (state) => { try { const n = compactHistory(state); if (n) log('compact: ' + n + ' old season(s) made smaller'); } catch (e) { log('compact failed: ' + e.stack); } };
  for (const name of ['advance', 'startNextSeason']) {
    const fn = engine[name];
    if (typeof fn !== 'function') continue;
    engine[name] = function withCompactHistory(state) { const r = fn.apply(this, arguments); run(state); return r; };
  }
  engine.uxCompact = { compactHistory, compactSeason, KEEP_FULL };
  return engine.uxCompact;
}

module.exports = { install, compactHistory, compactSeason, KEEP_FULL };
