'use strict';
// Extract Tier B candidates for one region from cached Liquipedia Open pages.
// Handles both page layouts: {{TeamCard ...}} (older) and {{TeamParticipants|{{Opponent|...}}}} (newer).
// usage: node extract-region.js eu   (reads data-sources/cache/*, writes data-sources/<region>-candidates.json)
const fs = require('fs');
const path = require('path');
const L = require('../src/engine/btier-loader');
const { parse } = require('./wiki-cards');

const region = process.argv[2] || 'eu';
const REGION_PAGE = {
  eu: 'Europe', na: 'North_America', sam: 'South_America', oce: 'Oceania',
  mena: 'Middle_East_and_North_Africa', apac: 'Asia-Pacific', ssa: 'Sub-Saharan_Africa'
};
const cache = path.join(__dirname, '..', 'data-sources', 'cache');
const data = path.join(__dirname, '..', '..', 'app_extracted', 'data');
const tierA = L.tierANames(require(path.join(data, 'rlcs.json')), require(path.join(data, 'rlcs-2027.json')));

const files = fs.readdirSync(cache).filter((f) => f.includes(`_${REGION_PAGE[region]}_Open_`) && f.endsWith('.wiki')).sort();

const teams = new Map();
for (const f of files) {
  const text = fs.readFileSync(path.join(cache, f), 'utf8');
  const list = parse(text);
  list.forEach((c, i) => {
    const idx = i + 1;
    if (!c.name || /^(tbd|bye)$/i.test(c.name)) return;
    const key = L.nameKeys(c.name)[0];
    const t = teams.get(key) || { name: c.name, opens: 0, score: 0, bestRank: 999, latest: null };
    t.opens += 1; t.score += Math.max(0, 129 - idx); t.bestRank = Math.min(t.bestRank, idx);
    t.latest = { file: f, players: c.players.slice(0, 3) };
    teams.set(key, t);
  });
}

const all = [...teams.values()];
const out = all
  .filter((t) => !L.nameKeys(t.name).some((k) => tierA.has(k)))
  .filter((t) => t.latest.players.length === 3)
  .sort((a, b) => b.opens - a.opens || b.score - a.score);

fs.writeFileSync(path.join(__dirname, '..', 'data-sources', `${region}-candidates.json`), JSON.stringify(out, null, 1));
console.log(`${region}: files=${files.length} teams=${all.length} nonTierA(3 players)=${out.length}`);
if (process.argv[3] === 'list') console.log(out.map((t, i) => `${i + 1}. ${t.name} opens=${t.opens} best=${t.bestRank} [${t.latest.players.map((p) => p.name + (p.flag ? ':' + p.flag : '')).join(', ')}]`).join('\n'));
