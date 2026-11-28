'use strict';
// Unified 64-team system: pick the extra clubs per region (16; SSA 20, it only had 60) so every region holds 64 active + 16 reserve.
// Sources, in order: <region>-candidates.json (2025-26 Opens), then every other cached page of the region (older seasons).
// A club is skipped if its name or any player is already used (game data, free agents, Tier A extra, Tier B, earlier picks) or curation.json excludes it.
// usage: node select-u64.js  -> data-sources/<region>-u64.json
const fs = require('fs');
const path = require('path');
const L = require('../src/engine/btier-loader');
const { parse } = require('./wiki-cards');
const ds = path.join(__dirname, '..', 'data-sources');
const data = path.join(__dirname, '..', '..', 'app_extracted', 'data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ds, f), 'utf8'));
const handle = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, '') || String(n).toLowerCase();
const PAGE = { eu: 'Europe', na: 'North_America', sam: 'South_America', oce: 'Oceania', mena: 'Middle_East_and_North_Africa', apac: 'Asia-Pacific', ssa: 'Sub-Saharan_Africa' };
const NEED = { eu: 16, na: 16, sam: 16, oce: 16, mena: 16, apac: 16, ssa: 20 };

const usedP = new Set();
const usedT = new Set();
const useTeam = (name, players) => { L.nameKeys(name).forEach((k) => usedT.add(k)); players.forEach((p) => usedP.add(handle(p.name))); };
for (const f of ['rlcs.json', 'rlcs-2027.json']) for (const r of require(path.join(data, f)).regions) for (const t of r.teams) useTeam(t.name, t.players);
for (const f of ['free-agents.json', 'free-agents-2027.json']) { const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.name === 'string') usedP.add(handle(v.name)); Object.values(v).forEach(walk); } }; walk(require(path.join(data, f))); }
for (const f of [L.DEFAULT_FILE || path.join(__dirname, '..', 'src', 'engine', 'btier-teams.json'), L.EXTRA_FILE]) for (const r of L.loadRaw(f).regions) for (const t of r.teams) useTeam(t.name, t.players);

// older seasons: every cached page of the region, newest file name first so a club keeps its latest roster
function older(region) {
  const dir = path.join(ds, 'cache');
  const teams = new Map();
  const files = fs.readdirSync(dir).filter((f) => new RegExp('_' + PAGE[region] + '(_North|_South)?_').test(f)).sort().reverse();
  for (const f of files) {
    parse(fs.readFileSync(path.join(dir, f), 'utf8')).forEach((c, i) => {
      if (!c.name || /^(tbd|bye)$/i.test(c.name)) return;
      const key = L.nameKeys(c.name)[0];
      const t = teams.get(key) || { name: c.name, opens: 0, score: 0, bestRank: 999, latest: null };
      t.opens += 1; t.score += Math.max(0, 129 - i - 1); t.bestRank = Math.min(t.bestRank, i + 1);
      if (!t.latest && c.players.length >= 3) t.latest = { file: f, players: c.players.slice(0, 3) };
      teams.set(key, t);
    });
  }
  return [...teams.values()].filter((t) => t.latest).sort((a, b) => b.opens - a.opens || b.score - a.score);
}

for (const region of Object.keys(NEED)) {
  const cur = (read('curation.json')[region] || { exclude: {} }).exclude;
  const picked = [];
  for (const t of [...read(region + '-candidates.json'), ...older(region)]) {
    if (picked.length >= NEED[region]) break;
    t.name = t.name.replace(/\s*\([^)]*Team\)$/i, ''); // wiki disambiguation suffix, not part of the name
    const ps = t.latest.players;
    const hs = ps.map((p) => handle(p.name));
    if (ps.length !== 3 || cur[t.name] || /[{}<>\[\]=]/.test(t.name + ps.map((p) => p.name).join('')) || L.nameKeys(t.name).some((k) => usedT.has(k)) || hs.some((h) => usedP.has(h)) || new Set(hs).size !== 3 || ps.some((p) => !/[\p{L}\p{N}]/u.test(p.name))) continue;
    useTeam(t.name, ps);
    picked.push(t);
  }
  fs.writeFileSync(path.join(ds, `${region}-u64.json`), JSON.stringify(picked, null, 1));
  console.log(`${region} ${picked.length}/${NEED[region]}`);
  console.log(picked.map((t) => `${t.name} (${t.opens}o, best ${t.bestRank}, ${(t.latest.file.match(/(20\d\d(-\d\d)?)/) || [])[1]}) [${t.latest.players.map((p) => p.name).join(', ')}]`).join('\n'));
}
