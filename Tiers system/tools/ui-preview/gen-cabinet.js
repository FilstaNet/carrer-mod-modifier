// Snapshot for the Trophy cabinet: node gen-cabinet.js -> $TEMP/h/state-u-cab.json (a top club in its second season, just after a title,
// with Awards Night awards). serve.js: ?u=cab.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
let count = 0;
for (let i = 0; i < 1400; i++) {
  const r = engine.advance(st, rand, 'day');
  if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
  st.sacked = false; st.boardPressure = 0;
  const night = engine.uxGala.current(st);
  if (night && night.status === 'open') engine.uxGala.finish(st, { arrival: 'suits', speech: null });
  const items = (st.uxCabinet || {}).items || [];
  if (st.season >= 2 && items.length > count && items.some((t) => t.season === 2)) break;
  count = items.length;
  if (r.stopped === 'season-end') engine.startNextSeason(st, rand);
}
const snap = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
  starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} };
fs.writeFileSync(out + 'state-u-cab.json', JSON.stringify(snap));
const by = {}; for (const t of st.uxCabinet.items) by[t.k] = (by[t.k] || 0) + 1;
console.log(st.currentDate, 'season', st.season, JSON.stringify(by), 'nights', (st.uxGala.nights || []).filter((n) => n.status === 'done').length);
