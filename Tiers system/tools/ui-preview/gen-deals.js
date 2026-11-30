// Sponsor contracts for the UI preview: node gen-deals.js -> $TEMP/h/state-u-deals.json (proposals) and state-u-dealr.json (a running contract)
// serve.js: ?u=deals, ?u=dealr, then the Office tab's Board card.
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 9; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[2].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const snap = (name) => {
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify({ career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} }));
  console.log(name, st.currentDate);
};
snap('deals');
engine.placeBet(st, 'uxd:{"a":"sign","id":"bold"}', 0, 0, 0);
for (let i = 0; i < 60; i++) { const r = engine.advance(st, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } } st.sacked = false; }
snap('dealr');
