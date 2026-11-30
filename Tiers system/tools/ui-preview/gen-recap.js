// Season-end snapshots for the Season Recap: node gen-recap.js -> $TEMP/h/state-u-recap.json (a top club) and state-u-recapb.json (a mid club)
// serve.js: ?u=recap, ?u=recapb. The finished season's record travels beside the career, as the game's main process would hand it over.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const history = require(R + 'app_extracted/engine/season-history.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
for (const [name, rank, seed0] of [['recap', 1, 21], ['recapb', 12, 5]]) {
  let seed = seed0; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
  for (let i = 0; i < 700; i++) {
    const r = engine.advance(st, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
    st.sacked = false; st.boardPressure = 0;
    if (r.stopped === 'season-end') break;
  }
  const record = history.capture(st, engine.computeTable(st));
  const snap = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {}, seasonComplete: true, recapRecords: [record] };
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(snap));
  console.log(name, st.currentDate, engine.teamById(st, st.userTeamId).name);
}
