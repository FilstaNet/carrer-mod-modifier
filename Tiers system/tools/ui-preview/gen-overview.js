// Modifier overview for the UI preview: node gen-overview.js -> $TEMP/h/state-u-mod.json (a top club) and state-u-modo.json (an Orgless one)
// serve.js: ?u=mod, ?u=modo, then the career menu > Modifier.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 13; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
for (const [name, rank] of [['mod', 3], ['modo', 60]]) {
  const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
  for (let i = 0; i < 20; i++) engine.advance(st, rand, 'day');
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify({ career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st), bets: engine.betBook(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} }));
  console.log(name, st.currentDate);
}
