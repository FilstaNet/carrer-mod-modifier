'use strict';
// Tier B in the game's World editor. No game file is edited; the game's own world module (engine/world.js) is wrapped in memory.
//
// The game stores a world as a diff against its roster data: teams{name->new name/tag/colours/logo}, players[] (custom players),
// rosters{team->[refs]}. checkWorld() validates a world against the roster data, applyWorld() returns the roster data with the
// edits applied. Tier B teams are not in the game's roster data, so:
//  - checkWorld: Tier B teams are added to the roster data it validates against (edits to them are kept instead of dropped),
//  - applyWorld: Tier B teams are added before the game applies the world, then taken out again and returned as
//    result.tierBWorld (same shape as btier-teams.json). btier-loader.loadTeams() uses it instead of the shipped file,
//  - the editor page lists them as extra regions (editorRegions(), appended by src/ui/world-ui.js).
const L = require('./btier-loader');
const { withExtraA } = require('./btier-state');

const isB = (id) => /_b$/.test(String(id));

// Tier B database in the game's roster shape ({regions:[{id,name,short,teams:[{name,strength,players}]}]}), all teams (active and reserve)
function bRegions(file, tierA) {
  const keys = tierA || new Set();
  const out = [];
  const more = file ? [] : L.loadRaw(L.U64_FILE).regions; // the unified 64-team system's extra clubs (shipped data only)
  for (const r of (L.loadRaw(file).regions || [])) {
    const teams = (r.teams || []).concat((more.find((x) => x.id === r.id) || { teams: [] }).teams).filter((t) => t && t.name && Array.isArray(t.players) && t.players.length === L.PLAYERS_PER_TEAM && !L.nameKeys(t.name).some((k) => keys.has(k)));
    if (!teams.length) continue;
    out.push({
      id: r.id + '_b', name: L.NAMES[r.id] + ' B', short: r.id.toUpperCase() + ' B',
      teams: teams.map((t) => ({ name: t.name, strength: Math.round(t.players.reduce((a, p) => a + p.baseStrength, 0) / t.players.length), players: t.players.map((p) => ({ ...p })) }))
    });
  }
  return out;
}

// Tier A in the editor = the game's 16 clubs per region + the 16 extra ones (withExtraA), then the Tier B regions
const withB = (data, file) => {
  if (!data || !Array.isArray(data.regions)) return data;
  const a = withExtraA(data);
  return { ...a, regions: [...a.regions.filter((r) => !isB(r.id)), ...bRegions(file, L.tierANames(a))] };
};

// The editor page's own base shape (what the game's worldEditorBase returns for Tier A regions)
function editorRegions(file, clubStars, abbrevs = {}) {
  return bRegions(file).map((r) => ({
    id: r.id, name: r.name, short: r.short,
    teams: editorTeams(r.teams, clubStars, abbrevs)
  }));
}
const editorTeams = (teams, clubStars, abbrevs) => teams.map((t) => ({
  name: t.name, logo: null, colors: null, abbrev: abbrevs[t.name] || null, strength: t.strength,
  stars: typeof clubStars === 'function' ? clubStars(t.strength) : 0,
  players: t.players.map((p) => ({ ref: 'r:' + t.name + '|' + p.name, name: p.name, age: p.age || null, nation: p.nation || null, rating: p.baseStrength, face: null, x: 50, y: 34 }))
}));

// The extra Tier A clubs in the editor's base shape, per region id (the renderer appends them to the game's 16)
function editorExtraA(real, clubStars, abbrevs = {}) {
  const out = {};
  for (const r of withExtraA(real).regions) {
    const extra = L.loadExtraA(real).filter((t) => t.homeRegion === r.id).map((t) => t.name);
    if (extra.length) out[r.id] = editorTeams(r.teams.filter((t) => extra.includes(t.name)), clubStars, abbrevs);
  }
  return out;
}

// Applied Tier B regions -> btier-teams.json shape. Custom players have no baseStrength: their rating is used.
function toDb(regions) {
  return {
    version: 1,
    regions: regions.filter((r) => isB(r.id)).map((r) => ({
      id: r.id.slice(0, -2),
      teams: (r.teams || []).map((t) => ({ ...t, players: (t.players || []).map((p) => ({ ...p, baseStrength: p.baseStrength != null ? p.baseStrength : (p.rating != null ? p.rating : 60) })) }))
    }))
  };
}

// A mod club the world leaves alone gives way when the world gives its name to another club: `full` (withB of `data`) without it.
function withoutClaimed(full, data, teams, rosters) {
  const low = (s) => String(s).toLowerCase();
  const own = new Set(data.regions.flatMap((r) => (r.teams || []).map((t) => t.name))); // the game's clubs never give way
  const claimed = new Set(Object.entries(teams || {}).filter(([k, e]) => e && e.name && low(e.name) !== low(k)).map(([, e]) => low(e.name)));
  const used = new Set(Object.values(rosters || {}).flat().map(String).filter((r) => r.startsWith('r:')).map((r) => r.slice(2).split('|')[0]));
  const gone = (t) => !own.has(t.name) && claimed.has(low(t.name)) && !(teams || {})[t.name] && !(rosters || {})[t.name] && !used.has(t.name);
  return { ...full, regions: full.regions.map((r) => ({ ...r, teams: r.teams.filter((t) => !gone(t)) })) };
}

// A world from an older game version can list more players than a club has places for now: the last ones are left out.
// Players the game would ignore anyway are not counted, so a squad it accepts stays as it is.
function trimSquads(rules, world, ctx) {
  if (!world || !world.rosters || typeof rules.baseIndex !== 'function') return world;
  const year = rules.rosterYearOf(world);
  const idx = rules.baseIndex((ctx.bases && ctx.bases[year]) || ctx.base, ctx.market);
  const custom = new Set((Array.isArray(world.players) ? world.players : []).map((p) => 'c:' + (p && p.id)));
  const known = (r) => custom.has(r) || (r.startsWith('r:') && idx.players.has(r.slice(2))) || (r.startsWith('f:') && idx.freeAgents.has(r.slice(2)));
  const rosters = Object.fromEntries(Object.entries(world.rosters).map(([club, refs]) => {
    const team = idx.teams.get(club);
    if (!team || !Array.isArray(refs)) return [club, refs];
    const places = (team.src.players || []).length, ok = refs.map(String).filter(known);
    return [club, ok.length > places ? ok.slice(0, places) : refs];
  }));
  return { ...world, rosters };
}

function wrapWorld(worldRules, opts = {}) {
  const log = opts.log || (() => {});
  if (!worldRules || worldRules.__btierWorld || typeof worldRules.checkWorld !== 'function' || typeof worldRules.applyWorld !== 'function') return worldRules;
  const check = worldRules.checkWorld;
  worldRules.checkWorld = function checkWorldWithTierB(world, ctx) {
    // the same ctx with every roster database (base and each year's) passed through fn
    const mapped = (x, fn) => {
      const out = { ...x, base: fn(x.base, ctx.base) };
      if (x.bases && typeof x.bases === 'object') out.bases = Object.fromEntries(Object.entries(x.bases).map(([y, d]) => [y, fn(d, ctx.bases[y])]));
      return out;
    };
    let c = ctx, w = world;
    try {
      if (ctx && ctx.base) {
        c = mapped(ctx, (d) => withB(d, opts.file));
        w = trimSquads(worldRules, world, c);
      }
    } catch (e) { log('btier-world: checkWorld without Tier B: ' + e.stack); c = ctx; w = world; }
    const out = check.call(this, w, c);
    if (c === ctx || !out.errors.length) return out;
    try {
      return check.call(this, w, mapped(c, (full, data) => withoutClaimed(full, data, out.world.teams, w && w.rosters)));
    } catch (e) { log('btier-world: mod clubs kept in the check: ' + e.stack); return out; }
  };
  const apply = worldRules.applyWorld;
  worldRules.applyWorld = function applyWorldWithTierB(real, world) {
    if (!world || !real || !Array.isArray(real.regions)) return apply.apply(this, arguments);
    let withTierB;
    try { withTierB = withoutClaimed(withB(real, opts.file), real, world.teams, world.rosters); }catch (e) { log('btier-world: applyWorld without Tier B: ' + e.stack); return apply.apply(this, arguments); }
    const out = apply.call(this, withTierB, world);
    const b = out.regions.filter((r) => isB(r.id));
    out.regions = out.regions.filter((r) => !isB(r.id));
    out.__extraA = true; // the extra Tier A clubs are already in (edited); the engine must not add the shipped ones again
    // marked so the 64-club pool keeps them active (loadU64); a renamed club carries origName, a squad-only edit just its roster
    for (const r of b) for (const t of r.teams || []) if (t.origName || (world.rosters || {})[t.name]) t.worldEdited = true;
    if (b.length) out.tierBWorld = toDb(b);
    return out;
  };
  worldRules.__btierWorld = true;
  return worldRules;
}

module.exports = { wrapWorld, editorRegions, editorExtraA, bRegions };
