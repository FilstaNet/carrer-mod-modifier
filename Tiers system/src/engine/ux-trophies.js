'use strict';
// Trophy cabinet: every event your club wins is kept for the whole career (state.uxCabinet), because the game and the mod drop
// finished events at the season change. The page (ui/ux-cabinet-ui.js) uses collect() too, so a career opened before its first
// new day already shows what the save still knows.
const EVENTS = ['open', 'major', 'worlds', 'lcq', 'kickoff', 'ewc', 'challenger'];

function kindOf(e) {
  if (e.mode === 1 || e.mode === 2) return (e.kind === 'finals' ? 'worlds' : 'open') + e.mode + 'v' + e.mode; // 1v1 / 2v2 side events
  if (e.winter) return 'winter';
  return EVENTS.includes(e.kind) && !e.swiss ? e.kind : null;
}
// The club you were at on a date, from uxCabinet.clubs; null = nothing known about that season. A move not yet written down
// counts from today. A title decided on the day you arrive is not yours.
function clubAt(s, date, season) {
  const list = ((s.uxCabinet || {}).clubs || []).slice();
  if (!list.length || (season != null && season < list[0].season)) return null;
  if (list[list.length - 1].teamId !== s.userTeamId) list.push({ teamId: s.userTeamId, since: s.currentDate, season: s.season });
  let at = list[0].teamId;
  for (const c of list) if (c.since != null && c.since < date) at = c.teamId;
  return at;
}
// stored trophies first, then whatever the save still holds; one entry per season, kind and name
function collect(s) {
  const found = new Map();
  const add = (t) => { const key = t.season + ':' + t.k + ':' + t.name; if (!found.has(key)) found.set(key, Object.assign({ key }, t)); };
  for (const t of (s.uxCabinet || {}).items || []) add(t);
  const scan = (list, season, teamId) => {
    for (const e of list || []) {
      const k = e && e.stage !== 'cancelled' && !e.cancelled && (e.stage == null || e.stage === 'done') && kindOf(e);
      if (!k) continue;
      const year = e.season || season, date = e.endDate || e.startDate || '', at = clubAt(s, date, year), mine = at == null ? teamId : at;
      if (e.championId === mine) add({ k, name: e.name, season: year, date, teamId: mine });
    }
  };
  for (const h of s.seasonHistory || []) scan(h.events, h.season, h.userTeamId);
  scan(s.events, s.season, s.userTeamId);
  scan((s.uxMajors || {}).events, s.season, s.userTeamId);
  scan((s.duels || {}).events, s.season, s.userTeamId);
  // the manager's record also knows trophies of earlier clubs
  for (const h of (s.uxManager || {}).honours || []) if (EVENTS.includes(h.k)) add({ k: h.k, name: h.name, season: h.season, date: h.date || '', teamId: h.teamId });
  return [...found.values()].sort((a, b) => a.season - b.season || String(a.date).localeCompare(String(b.date)));
}

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxTrophies || typeof engine.advance !== 'function') return null;
  const eligible = (s) => !!(s && s.teams && s.userTeamId != null);
  const plain = (s) => s.mode === 'player' && !s.tierB && !s.u64; // a Normal Player Career: the awards module does not run for it
  function keep(s) {
    if (!eligible(s)) return;
    try {
      if (plain(s) && engine.uxAwards) engine.uxAwards.scan(s); // so your Tournament MVPs are crowned there too
      const cab = s.uxCabinet || (s.uxCabinet = { v: 1, items: [] }), clubs = cab.clubs || (cab.clubs = []);
      if (!clubs.length || clubs[clubs.length - 1].teamId !== s.userTeamId) clubs.push({ teamId: s.userTeamId, since: clubs.length ? s.currentDate : null, season: s.season });
      cab.items = collect(s);
      if (cab.looks == null) cab.looks = Math.floor(Math.random() * 1e9) + 1; // seeds the Season Recap's looks
    } catch (e) { log('ux-trophies: ' + e.stack); }
  }
  // a job taken or a contract signed moves you between two days: the old club is written down before, the new one right after
  const bet = engine.placeBet;
  if (typeof bet === 'function') engine.placeBet = function betWithTrophies(s) {
    if (s && !((s.uxCabinet || {}).clubs || []).length) keep(s);
    const was = s && s.userTeamId, out = bet.apply(this, arguments);
    if (s && s.userTeamId !== was) keep(s);
    return out;
  };
  const advance = engine.advance;
  engine.advance = function advanceWithTrophies(s) { const out = advance.apply(this, arguments); keep(s); return out; };
  const next = engine.startNextSeason;
  if (typeof next === 'function') engine.startNextSeason = function seasonWithTrophies(s) { keep(s); const out = next.apply(this, arguments); keep(s); return out; };
  engine.uxTrophies = { collect, clubAt, keep };
  log('ux-trophies installed');
  return engine.uxTrophies;
}
module.exports = { install, collect, clubAt, kindOf };
