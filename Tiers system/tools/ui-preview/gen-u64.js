// Snapshots of a unified 64-team career for the UI preview: node gen-u64.js -> $TEMP/h/state-u-*.json and clubs-u.json
// serve.js: ?u=pi (Play-In), ?u=sw (Swiss), ?u=open (Open playoffs), ?u=cc (Challenger Cup), ?u=org (Orgless, first day), ?u=offers (sponsor offers), ?u=review (organisation under review), ?pre&u=1 (club select)
const path = require('path'), fs = require('fs');
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
const clubs = engine.clubPreview(real);
fs.writeFileSync(out + 'clubs-u.json', JSON.stringify({ regions: clubs })); // the shape main.js sends
let seed = 5; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const gen = (rank) => engine.generateLeague({ teamName: clubs.find((r) => r.id === 'eu').clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
const snap = (st, name) => {
  const s = { career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st) }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} };
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(s));
  console.log(name, st.currentDate);
};
const day = (st) => { const r = engine.advance(st, rand, 'day'); if (r.stopped === 'matchday') { const f = engine.fixtureById(st, r.fixtureId); if (f && !f.played) { engine.simulateFixture(st, f, rand); engine.nextUserSeries(st, rand, f.id); } } };
const until = (st, cond) => { for (let i = 0; i < 400 && !cond(); i++) day(st); };
snap(gen(60), 'org');
{ const o = gen(60); engine.u64Club.makeOffers(o, { n: 3, best: 8 }); snap(o, 'offers'); } // the four sponsor offers (Board window)
const st = gen(45);
const open = st.events.find((e) => e.kind === 'open');
const sub = (f) => st.uxMajors.events.find((e) => e.openId === open.id && e.region === 'eu' && f(e));
const pi = sub((e) => e.playin), sw = sub((e) => e.swiss && !e.playin), cc = sub((e) => e.kind === 'challenger');
const copy = () => JSON.parse(JSON.stringify(st));
until(st, () => st.currentDate >= pi.startDate); snap(copy(), 'pi');
until(st, () => st.currentDate >= sw.startDate); snap(copy(), 'sw');
until(st, () => st.uxMajors.events.find((e) => e.id === sw.id).stage === 'done' && st.events.find((e) => e.id === open.id).stage === 'playoffs'); snap(copy(), 'open');
until(st, () => st.currentDate > cc.startDate); snap(copy(), 'cc');
{ const org = gen(20), o1 = org.events.find((e) => e.kind === 'open'); until(org, () => o1.swOut && org.uxMajors.events.some((e) => e.kind === 'challenger' && e.openId === o1.id && e.region === 'eu' && e.stage === 'done')); snap(org, 'board'); } // an organisation after its first Open (board screen)
{ const w = gen(20); w.u64.warned = w.season; snap(w, 'review'); } // the Organisation Market warning on the Home board tile
