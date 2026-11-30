// Snapshots for Live standings: node gen-live.js -> $TEMP/h/state-u-live.json (the day after an Open), state-u-liveb.json (mid Swiss) and
// state-u-livec.json (an older two-tier career, Tier B manager, after a B-Tier Cup). serve.js: ?u=live, ?u=liveb, ?u=livec.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const old = process.argv[2] === 'old';
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: !old });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 5; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const clubs = engine.clubPreview(real), pick = old ? clubs.find((r) => /_b$/.test(r.id || r.region)).clubs[7] : clubs[0].clubs[11];
const st = engine.generateLeague({ teamName: pick.name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const save = (name) => {
  const snap = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} };
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(snap));
  console.log(name, st.currentDate);
};
const mySwiss = () => st.uxMajors.events.find((e) => e.swiss && !e.playin && e.stage === 'running' && (e.sw || []).some((g) => g.sw.round >= 2 && g.sw.seeds.includes(st.userTeamId)));
if (old) {
  for (let i = 0; i < 300; i++) {
    const r = engine.advance(st, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
    st.sacked = false; st.boardPressure = 0;
    if ((st.tierB.history || []).filter((h) => h.region === st.userRegion && h.season === st.tierB.season).length >= 2) return save('livec');
  }
  throw new Error('no second B-Tier Cup');
}
let season = false, swiss = false;
for (let i = 0; i < 300 && !(season && swiss); i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') {
    let f = engine.fixtureById(st, r.fixtureId);
    for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); if (!swiss && mySwiss()) { save('liveb'); swiss = true; } f = engine.nextUserSeries(st, rand, f.id); }
  }
  st.sacked = false; st.boardPressure = 0;
  const m = st.uxStand && st.uxStand.moment;
  // the third Open: enough points on the table for rows to travel
  if (!season && m && st.events.filter((e) => e.kind === 'open' && e.stage === 'done').length >= 3) { save('live'); season = true; }
}
if (!season || !swiss) throw new Error('missing snapshot: season ' + season + ', swiss ' + swiss);

