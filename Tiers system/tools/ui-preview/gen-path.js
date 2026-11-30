// Snapshots for Bracket path: node gen-path.js -> $TEMP/h/state-u-path.json (a finished run in an Open) and state-u-pathw.json
// (a finished run at a bigger event, ideally won). serve.js: ?u=path, ?u=pathw.
const path = require('path'), fs = require('fs'), vm = require('vm');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const page = { window: {}, console };
vm.runInNewContext(fs.readFileSync(R + 'Tiers system/src/ui/ux-bracket-path-ui.js', 'utf8'), page);
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
const want = { path: (p) => /Open/.test(p.name) && p.steps.length >= 4, pathw: (p) => p.champion && !/Open/.test(p.name) && p.steps.length >= 4 };
for (const [name, rank] of [['path', 5], ['pathw', 0]]) {
  let seed = 21; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const st = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[rank].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
  let found = null;
  for (let i = 0; i < 700 && !found; i++) {
    const r = engine.advance(st, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } }
    st.sacked = false; st.boardPressure = 0;
    const p = page.window.__bpath.current(st);
    if (p && want[name](p)) found = p;
    if (r.stopped === 'season-end') break;
  }
  if (!found) throw new Error('no snapshot for ' + name);
  const snap = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} };
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(snap));
  console.log(name, st.currentDate, found.name, found.verdict, found.steps.map((s) => s.round + (s.won ? ' W' : ' L')).join(', '));
}
