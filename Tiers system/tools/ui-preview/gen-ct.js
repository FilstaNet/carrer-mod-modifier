// Snapshots of a career with its world's own tournaments: node gen-ct.js -> $TEMP/h/state-u-ct*.json. serve.js: ?u=ctm (your match is due),
// ?u=ctg (group stage), ?u=ctp (double elimination), ?u=ctd (finished). Needs gen-u64.js to have run once (club list).
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 5; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const stage = (type, start, end, extra) => ({ type, bestOf: 5, start, end, advance: 1, ...extra });
const customTournaments = [
  { id: 't1', name: 'Filip Winter Invitational', teams: 16, repeat: true, regions: [{ id: 'eu', count: 16 }],
    stages: [stage('groups', '2026-12-12', '2026-12-14', { groups: 4, advance: 8 }), stage('double', '2026-12-15', '2026-12-18', { finalBestOf: 7 })],
    rewards: [{ upTo: 1, prize: 60000, points: 20 }, { upTo: 2, prize: 30000 }, { upTo: 4, prize: 15000 }, { upTo: 8, prize: 5000 }], awards: [{ type: 'mvp', prize: 3000 }, { type: 'finalsMvp', prize: 1000 }, { type: 'scorer', prize: 500 }, { type: 'young' }, { type: 'underdog' }, { type: 'custom', name: 'Golden Wall', stat: 'saves' }] },
  { id: 't2', name: 'Swiss Masters', teams: 16, repeat: false, circuit: { from: ['t1'], places: 8 }, stages: [stage('swiss', '2027-03-02', '2027-03-05', { wins: 3, advance: 8 }), stage('single', '2027-03-06', '2027-03-08')], rewards: [{ upTo: 1, prize: 10000 }] }
];
const st = engine.generateLeague({ teamName: engine.clubPreview(real).find((r) => r.id === 'eu').clubs[0].name, real: { ...real, customTournaments }, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const snap = (name) => {
  const s = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st) }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} };
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(s));
  console.log(name, st.currentDate);
};
const t1 = () => st.customTournaments.events.find((e) => e.defId === 't1');
const done = {};
for (let i = 0; i < 200 && !done.ctd; i++) {
  const r = engine.advance(st, rand, 'day');
  st.sacked = false; st.boardPressure = 0;
  const e = t1();
  if (r.stopped === 'matchday') {
    let f = engine.fixtureById(st, r.fixtureId);
    for (let k = 0; f && !f.played && k < 20; k++) {
      if (f.ctId != null && !done.ctm) { snap('ctm'); done.ctm = true; }
      if (f.ctId != null && f.ctStage === 0 && f.date >= '2026-12-13' && !done.ctg) { snap('ctg'); done.ctg = true; }
      engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id);
    }
  }
  if (!done.ctp && e && e.at === 1 && st.currentDate >= '2026-12-16') { snap('ctp'); done.ctp = true; }
  if (e && e.status === 'done' && !done.ctd) { snap('ctd'); done.ctd = true; }
}
console.log(Object.keys(done).join(' '));
