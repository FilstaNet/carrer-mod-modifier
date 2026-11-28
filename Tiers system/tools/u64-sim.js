'use strict';
// Long run of a unified 64-team career with save / load each season: errors, save size and speed. node tools/u64-sim.js [seasons=5] [rank=20] [old]   (old = the two-tier system, for comparison)
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const errors = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), log: (m) => { if (/fail|error/i.test(m)) errors.push(m); }, u64: process.argv[4] !== 'old' });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const seasons = Number(process.argv[2]) || 5, rank = Number(process.argv[3]) || 20;
let s = 17; const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
let st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[Math.min(rank, engine.clubPreview(real)[0].clubs.length) - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const MB = (x) => (JSON.stringify(x || null).length / 1048576).toFixed(1);
for (let n = 1; n <= seasons; n++) {
  let days = 0, ended = false, changed = false;
  const t0 = Date.now();
  for (; days < 900 && !ended; days++) {
    const r = engine.advance(st, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
    if (!changed && days === 100) { engine.editCareerSettings(st, { seriesLength: n % 2 ? 'authentic' : 'quick' }); changed = true; }
    if (st.sacked) { errors.push('note: sacked in season ' + n + ' (' + st.sackedReason + ')'); st.sacked = false; st.boardPressure = 0; }
    ended = r.stopped === 'season-end';
  }
  if (!ended) { errors.push('season ' + n + ' did not finish, date ' + st.currentDate); break; }
  const me = engine.teamById(st, st.userTeamId), ev = ((st.uxMajors || {}).events || []).filter((e) => e.season === st.season);
  const stuck = ev.filter((e) => e.stage !== 'done').map((e) => e.name), forced = ev.filter((e) => e.forced).map((e) => e.name);
  engine.startNextSeason(st, rand);
  const json = JSON.stringify(st);
  st = JSON.parse(json);
  console.log('season', n, '| days', days, '| ms/day', Math.round((Date.now() - t0) / days), '| save', (json.length / 1048576).toFixed(1), 'MB | budget', me.budget, '| orgless', !!me.orgless, '| clubs orgless', st.teams.filter((t) => t.orgless).length,
    '| stuck', stuck.length, '| forced', forced.length);
  console.log('   biggest:', Object.keys(st).map((k) => [k, +MB(st[k])]).sort((a, b) => b[1] - a[1]).slice(0, 7).map((x) => x.join(' ')).join(', '));
}
const real_ = errors.filter((e) => !e.startsWith('note:'));
console.log(errors.slice(0, 8).map((e) => e.split('\n').slice(0, 3).join(' | ').slice(0, 300)).join('\n'));
console.log('errors:', real_.length);
process.exit(real_.length ? 1 : 0);
