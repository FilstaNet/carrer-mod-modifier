// A career two seasons and a few weeks old for the Season Almanac: node gen-almanac.js -> $TEMP/h/state-u-alm.json
// serve.js: ?u=alm, then Season history > Season Almanac. The records travel beside the career, as the game's main process would hand them over.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const history = require(R + 'app_extracted/engine/season-history.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[2].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const day = () => {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  return r;
};
for (let n = 0; n < 2; n++) { for (let i = 0; i < 900 && day().stopped !== 'season-end'; i++); engine.startNextSeason(st, rand); }
for (let i = 0; i < 80; i++) day();
const records = [history.capture(st, engine.computeTable(st)), ...st.seasonHistory];
const snap = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
  starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {}, recapRecords: records };
fs.writeFileSync(out + 'state-u-alm.json', JSON.stringify(snap));
console.log('alm', st.currentDate, 'records', st.uxAlmanac.seasons.map((x) => x.season).join());
