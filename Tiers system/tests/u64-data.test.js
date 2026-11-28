'use strict';
// Unified 64-team data: with both of the game's roster years every region fills 64 places and keeps a reserve, with no club or player twice.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const L = require('../src/engine/btier-loader');

// the new file passes the same roster / rating / duplicate checks as the Tier B database
const v = L.validate(L.loadRaw(L.U64_FILE));
assert.deepStrictEqual(v.errors.filter((e) => !/max 32|has \d+ teams/.test(e)), []);

const data = path.join(__dirname, '..', '..', 'app_extracted', 'data');
for (const file of ['rlcs.json', 'rlcs-2027.json']) {
  if (!fs.existsSync(path.join(data, file))) { console.log('u64-data: game data not available, skipped ' + file); continue; }
  const real = require(path.join(data, file));
  const { active, reserve } = L.loadU64(real);
  const names = new Set();
  const players = new Set();
  for (const r of real.regions) for (const t of r.teams) { names.add(t.name); t.players.forEach((p) => players.add(p.name.toLowerCase())); }
  for (const t of [...active, ...reserve]) {
    assert(!names.has(t.name), `${file}: club twice: ${t.name}`); names.add(t.name);
    for (const p of t.players) { assert(!players.has(p.name.toLowerCase()), `${file}: player twice: ${p.name}`); players.add(p.name.toLowerCase()); }
  }
  for (const id of L.REGIONS) {
    const game = real.regions.find((r) => r.id === id).teams.length;
    const a = active.filter((t) => t.homeRegion === id).length;
    const b = reserve.filter((t) => t.homeRegion === id).length;
    console.log(`${file} ${id}: game ${game} + mod ${a} = ${game + a}, reserve ${b}`);
    assert.strictEqual(game + a, L.U64_ACTIVE, `${file} ${id} active`);
    assert(b >= 8, `${file} ${id} reserve too small: ${b}`);
  }
}
console.log('u64-data: ok');
