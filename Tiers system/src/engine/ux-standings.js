'use strict';
// Live standings: remembers the home region's season points as they were before the last event that moved them, so the page
// (ui/ux-standings-ui.js) can play the table from then to now. Tier B tables need nothing: they follow from tierB.history.
function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxStandings || typeof engine.advance !== 'function') return null;
  const eligible = (s) => !!(s && s.teams && s.userRegion && !/_b$/.test(s.userRegion));
  // season points (r) and the points of each split (s): the game's table shows one or the other
  const points = (s) => {
    const ids = s.teams.filter((t) => t.tier !== 'B' && !t.nation && t.region === s.userRegion).map((t) => t.id);
    const of = (table) => Object.fromEntries(ids.map((id) => [id, (table || {})[id] || 0]));
    return { r: of(s.ranking), s: Object.fromEntries(Object.entries(s.splitRanking || {}).map(([k, v]) => [k, of(v)])) };
  };
  const done = (s) => (s.events || []).concat((s.uxMajors || {}).events || []).filter((e) => e.stage === 'done' && !e.skipped && (!e.region || e.region === s.userRegion));
  const fresh = (s) => ({ season: s.season, region: s.userRegion, base: points(s), done: done(s).map((e) => e.id), moment: null });

  function ensure(s) {
    const u = s.uxStand;
    if (!u || u.season !== s.season || u.region !== s.userRegion) s.uxStand = fresh(s);
    return s.uxStand;
  }
  function check(s) {
    const u = ensure(s), now = points(s);
    if (JSON.stringify(now) === JSON.stringify(u.base)) return;
    const seen = new Set(u.done), ended = done(s), news = ended.filter((e) => !seen.has(e.id));
    // points without a newly finished event (the Swiss exits are paid a day later) belong to the moment already open
    const last = news.sort((a, b) => String(a.endDate).localeCompare(String(b.endDate))).pop();
    if (last) u.moment = { key: s.season + ':' + last.id, date: s.currentDate, name: last.name, before: u.base };
    u.base = now; u.done = ended.map((e) => e.id);
  }

  const advance = engine.advance;
  engine.advance = function advanceWithStandings(s) {
    if (!eligible(s)) return advance.apply(this, arguments);
    try { ensure(s); } catch (e) { log('ux-standings: ' + e.stack); }
    const out = advance.apply(this, arguments);
    try { check(s); } catch (e) { log('ux-standings: ' + e.stack); }
    return out;
  };
  engine.uxStandings = { check };
  log('ux-standings installed');
  return engine.uxStandings;
}
module.exports = { install };
