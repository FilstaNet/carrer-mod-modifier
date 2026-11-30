// Snapshots for the ceremonies outside a plain manager career: node gen-careers.js -> $TEMP/h/state-u-plg.json (a Normal Player Career on
// the evening of the Awards Night) and state-u-moved.json (a manager who changed clubs, with trophies at both). serve.js: ?u=plg, ?u=moved.
const path = require('path'), fs = require('fs'), Module = require('module');
const load = Module._load; Module._load = function (x) { if (x === './drill-maps') return new Proxy({}, { get: () => () => [] }); return load.apply(this, arguments); };
const R = path.resolve(__dirname, '../../..') + path.sep;
const ev = require(R + 'app_extracted/engine/events.js');
const engine = require(R + 'Tiers system/src/engine/btier-state').wrapEngine(require(R + 'app_extracted/engine/league.js'), { events: ev, u64: true });
const real = require(R + 'app_extracted/data/rlcs-2027.json');
const history = require(R + 'app_extracted/engine/season-history.js');
const out = process.env.TEMP + '/h/';
fs.mkdirSync(out, { recursive: true });
let seed = 7; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
// the parts of the game's own player view that its Home reads
const safe = (name, s) => { try { return engine[name](s) || {}; } catch (e) { console.log(name, e.message.slice(0, 80)); return {}; } };
const day = (st) => { const r = engine.advance(st, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(st, r.fixtureId); for (let k = 0; f && !f.played && k < 20; k++) { engine.simulateFixture(st, f, rand); f = engine.nextUserSeries(st, rand, f.id); } } st.sacked = false; st.boardPressure = 0; return r; };
const save = (name, st, extra) => {
  const snap = Object.assign({ career: st, appearance: {}, version: 'x', frameless: false, difficulties: engine.DIFFICULTIES, seriesLengths: engine.SERIES_LENGTHS, table: engine.computeTable(st), board: engine.boardSummary(st), boardDetail: engine.boardDetail(st),
    starters: engine.userLineup(st), logoLums: {}, econ: { window: engine.transferWindow(st), values: {}, wages: {}, release: {} }, eventSchedules: {}, groupTables: engine.groupTables(st), flags: {} }, extra);
  fs.writeFileSync(out + 'state-u-' + name + '.json', JSON.stringify(snap));
  console.log(name, st.currentDate);
};
const p = engine.generateLeague({ mode: 'player', playerName: 'Probe', playerRating: 85, real, teamName: engine.clubPreview(real)[0].clubs.filter((c) => c.game)[0].name, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
for (let i = 0; i < 600 && !((engine.uxGala.current(p) || {}).status === 'open'); i++) day(p);
save('plg', p, { player: { week: safe('drillWeek', p), objectives: safe('objectivesView', p), duels: safe('duelsView', p), contract: safe('careerContractView', p), standing: safe('careerStandingView', p), coaches: safe('coachesView', p), status: engine.squadStatus(p), rating: p.players.find((x) => x.isUser).rating, sponsors: { open: engine.sponsorsOpen(p), need: engine.SPONSOR_FOLLOWERS, followers: p.players.find((x) => x.isUser).followers || 0 } }, training: safe('drillTrainingView', p), careerChat: safe('careerChatView', p), mediaOffers: p.mediaOffers || [], recapRecords: [JSON.parse(JSON.stringify(history.capture(p, engine.computeTable(p))))], seasonComplete: false });
const m = engine.generateLeague({ teamName: engine.clubPreview(real)[0].clubs[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
for (let i = 0; i < 700; i++) { if (day(m).stopped === 'season-end') break; }
const other = engine.clubPreview(real)[0].clubs[1].name, nu = m.teams.find((t) => t.name === other).id;
m.uxManager.offers = [{ id: 1, teamId: nu, name: other, season: m.season, expires: '2099-01-01', status: 'open' }];
engine.startNextSeason(m, rand);
console.log(JSON.stringify(engine.placeBet(m, 'uxm:' + JSON.stringify({ a: 'accept', id: 1 }), 0, 0, 0).error || 'moved'));
for (let i = 0; i < 400 && !m.uxCabinet.items.some((t) => t.teamId === nu && t.season === 2); i++) day(m);
save('moved', m);
