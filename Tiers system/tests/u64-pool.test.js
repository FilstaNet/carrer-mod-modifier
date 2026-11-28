'use strict';
// Unified 64-team pool: club list, new career (ranks, Orgless, budgets, residency, reserve) and two played seasons with save / load.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const REGIONS = ['eu', 'na', 'sam', 'oce', 'mena', 'apac', 'ssa'];
let seed = 7; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const gen = (teamName, extra) => engine.generateLeague({ teamName, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', ...extra }, rand);

// ---------- club list ----------
const list = engine.clubPreview(real);
assert.deepStrictEqual(list.map((r) => r.id).sort(), REGIONS.slice().sort(), 'no _b regions');
for (const r of list) {
  assert.strictEqual(r.clubs.length, 64, r.id);
  r.clubs.forEach((c, i) => {
    assert.strictEqual(c.u64Rank, i + 1);
    assert.strictEqual(c.orgless, i >= 40);
    if (i) assert(r.clubs[i - 1].strength >= c.strength, 'strongest first');
  });
  assert(r.clubs.slice(40).every((c) => c.budget >= 350 * 53), r.id + ': Orgless money covers a season of wages');
}

// ---------- new career as an Orgless club ----------
const eu = list.find((r) => r.id === 'eu');
const pick = eu.clubs[63];
const st = gen(pick.name);
const me = engine.teamById(st, st.userTeamId);
assert(st.u64 && !st.tierB, 'unified career');
assert.deepStrictEqual(st.regions.map((r) => r.id).sort(), REGIONS.slice().sort());
assert.strictEqual(me.name, pick.name);
assert.strictEqual(me.u64Rank, 64); assert.strictEqual(me.orgless, true);
assert.strictEqual(me.budget, pick.budget, 'card and career budget agree');
for (const r of list) {
  const teams = st.teams.filter((t) => t.region === r.id && !t.nation);
  assert.strictEqual(teams.length, 64, r.id);
  for (const c of r.clubs) {
    const t = teams.find((x) => x.name === c.name);
    assert(t && t.u64Rank === c.u64Rank && t.orgless === c.orgless, 'rank on the card = rank in the career: ' + c.name);
  }
}
const pool = require('../src/engine/u64-pool').poolReal(require('../src/engine/btier-state').withExtraA(real));
for (const d of pool.mods) {
  const t = st.teams.find((x) => x.name === d.name);
  for (const dp of d.players) {
    const p = t.playerIds.map((id) => engine.playerById(st, id)).find((x) => x.name === dp.name);
    assert(p, d.name + ' has ' + dp.name);
    assert.strictEqual(p.rating, dp.baseStrength, 'pinned rating ' + dp.name);
  }
  assert(t.playerIds.every((id) => engine.playerById(st, id).home === t.region), 'residents: ' + d.name);
}
assert.strictEqual(Object.keys(st.u64.reserve.orgs).length, 7);
assert(REGIONS.every((r) => st.u64.reserve.orgs[r].length === 4 && st.u64.reserve.youth[r].length >= 24), 'reserve filled');

// the player career is the unmodified game
const pc = gen(real.regions[0].teams[0].name, { mode: 'player' });
assert(!pc.u64 && !pc.tierB, 'player career untouched');

// ---------- the first Play-In, seen from the club ranked 64th ----------
{
  const s = JSON.parse(JSON.stringify(st));
  const mine = () => s.uxMajors.events.filter((e) => e.swiss && e.region === 'eu' && e.openId === s.events.find((o) => o.kind === 'open').id);
  const [pi, swiss] = mine();
  const open = s.events.find((o) => o.kind === 'open');
  const day = (n) => { const t = new Date(open.startDate + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };
  assert(pi.playin && !swiss.playin);
  assert.deepStrictEqual([pi.startDate, pi.endDate, swiss.startDate, swiss.endDate], [day(4), day(3), day(2), day(1)], 'Play-In D-4/D-3, Swiss D-2/D-1');
  const matches = [];
  const before = JSON.stringify(s.players.filter((p) => { const t = engine.teamById(s, p.teamId); return t && t.region === 'eu' && t.id !== s.userTeamId; }));
  for (let i = 0; i < 200 && open.stage !== 'done'; i++) {
    const r = engine.advance(s, rand, 'day');
    if (r.stopped === 'matchday') {
      let f = engine.fixtureById(s, r.fixtureId);
      if (!matches.length) assert(pi.sw[0].sw.seeds.every((id) => !pi.sw[0].sw.rec[id].w && !pi.sw[0].sw.rec[id].l), 'nothing is decided before your first Play-In match');
      for (let k = 0; f && !f.played && k < 12; k++) { const sx = f.xevId === swiss.id && swiss.sw.find((g) => g.pend); if (sx) assert(swiss.sw.every((g) => g.sw.round <= sx.sw.round) && sx.wait && sx.sw.seeds.every((id) => sx.sw.rec[id].w + sx.sw.rec[id].l === sx.sw.round || sx.sw.rec[id].w >= 3 || sx.sw.rec[id].l >= 3), 'both Swiss groups wait for your match'); matches.push({ date: f.date, ev: f.xevId, id: f.id }); engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); }
    }
  }
  assert.strictEqual(open.stage, 'done', 'the Open finishes');
  assert.strictEqual(pi.stage, 'done'); assert.strictEqual(pi.field.length, 64); assert.strictEqual(pi.qualified.length, 32);
  assert.deepStrictEqual(swiss.field, pi.qualified, 'the Swiss is played by the Play-In qualifiers');
  assert(open.field.every((id) => swiss.qualified.includes(id)), 'the Open by the Swiss qualifiers');
  const own = matches.filter((m) => m.ev === pi.id);
  assert(own.length >= 2 && own.length <= 3 && own.every((m) => m.date >= day(4) && m.date <= day(3)), 'the user plays 2-3 Play-In series: ' + own.length);
  const bands = {};
  for (const x of open.standings) bands[x.placement] = (bands[x.placement] || 0) + 1;
  assert.strictEqual(open.standings.filter((x) => x.placement === 48).length, 16, '33rd-48th in the Open table ' + JSON.stringify(bands));
  assert.strictEqual(open.standings.filter((x) => x.placement === 64).length, 16, '49th-64th in the Open table');
  assert(s.fixtures.filter((f) => f.xevId === pi.id || f.xevId === swiss.id).every((f) => f.compact && !f.games.length && engine.teamById(s, s.userTeamId) && (f.homeId === s.userTeamId || f.awayId === s.userTeamId)), 'only the user results are kept, without detail');
  // 17th-32nd: 1 point and 75% of the 16th-place prize, in every region, in both tables, and still there after the game rebuilds the split table
  engine.advance(s, rand, 'day');
  const events = require(path.join(APP, 'engine', 'events.js'));
  const exits = s.uxMajors.events.filter((e) => e.swiss && !e.playin && e.openId === open.id);
  assert.strictEqual(exits.length, 7);
  for (const e of exits) {
    const out16 = e.standings.filter((x) => !x.through);
    assert.strictEqual(out16.length, 16, e.region);
    const prize = Math.round(events.prizeFor('open', 16, { real: true, region: e.region }) * 0.75);
    assert(prize > 0 && out16.every((x) => x.points === 1 && x.prize === prize), e.region + ' pays ' + prize);
    for (const x of out16) assert((s.ranking[x.teamId] || 0) >= 1 && (s.splitRanking[open.split][x.teamId] || 0) >= 1, e.region + ' points banked');
  }
  assert.strictEqual(open.standings.filter((x) => x.placement > 16 && x.placement <= 32 && x.points === 1 && x.prize > 0).length, 16, 'the Open table shows them');
  assert(open.standings.filter((x) => x.placement > 32).every((x) => !x.points && !x.prize), '33rd-64th earn nothing');
  const snapshot = (t) => JSON.stringify(Object.keys(t).sort().map((k) => [k, Object.keys(t[k]).sort().filter((id) => t[k][id]).map((id) => id + ':' + t[k][id])]));
  const rebuilt = JSON.parse(JSON.stringify(s));
  engine.rebuildSplitRanking(rebuilt);
  assert.strictEqual(snapshot(rebuilt.splitRanking), snapshot(s.splitRanking), 'a rebuild keeps every point');
  const again = JSON.parse(JSON.stringify(s));
  engine.advance(again, rand, 'day');
  assert.strictEqual(snapshot(again.splitRanking), snapshot(s.splitRanking), 'paid once');

  // ---------- the Challenger Cup a week later ----------
  const cc = JSON.parse(JSON.stringify(s));
  const cups = () => cc.uxMajors.events.filter((e) => e.kind === 'challenger' && e.openId === open.id);
  assert.strictEqual(cups().length, 7);
  const plus = (n) => { const t = new Date(open.startDate + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  assert(cups().every((e) => e.startDate === plus(7) && e.endDate === plus(9)), 'D+7 to D+9');
  const budget0 = new Map(cc.teams.map((t) => [t.id, t.budget]));
  const points0 = JSON.stringify([cc.ranking, cc.splitRanking]);
  const ownCup = [];
  for (let i = 0; i < 30 && !cups().every((e) => e.stage === 'done'); i++) {
    const r = engine.advance(cc, rand, 'day');
    if (r.stopped === 'matchday') { let f = engine.fixtureById(cc, r.fixtureId); for (let k = 0; f && !f.played && k < 12; k++) { if (!ownCup.length) { const c = cups().find((x) => x.id === f.xevId); if (c) assert(c.slots.every((x) => x.winner == null), 'nothing in your Challenger Cup is decided before your first match'); } ownCup.push(f.xevId); engine.simulateFixture(cc, f, rand); f = engine.nextUserSeries(cc, rand, f.id); } }
  }
  for (const e of cups()) {
    assert(e.stage === 'done' && !e.skipped, e.name + ' ' + e.stage);
    const early = cc.uxMajors.events.find((x) => x.playin && x.openId === open.id && x.region === e.region);
    assert.deepStrictEqual(e.field.slice().sort(), early.field.filter((id) => !early.qualified.includes(id)).sort(), 'the Play-In losers: ' + e.name);
    assert(e.field.slice(0, 16).every((id) => early.standings.find((x) => x.teamId === id).band === 48), '33rd-48th are the top seeds');
    assert.strictEqual(e.groups.length, 8); assert.strictEqual(e.standings.length, 32);
    const p = engine.uxSwiss.exitPrize(cc, e.region);
    assert.deepStrictEqual([1, 2, 3, 5, 9, 17, 32].map((n) => e.standings[n - 1].prize), [1, 0.8, 0.6, 0.45, 0.3, 0.15, 0.15].map((x) => Math.round(p * x)), 'prizes ' + e.name);
    assert(e.standings.every((x) => x.points === 0), 'no points');
    if (e.region !== 'eu') assert(!cc.fixtures.some((f) => f.xevId === e.id), 'no stored matches abroad');
    if (e.region !== 'eu') assert(cc.teams.find((t) => t.id === e.championId).budget >= budget0.get(e.championId) + p, 'champion paid');
  }
  assert.strictEqual(JSON.stringify([cc.ranking, cc.splitRanking]), points0, 'the Challenger Cup changes no ranking');
  const euCup = cups().find((e) => e.region === 'eu');
  const inCup = euCup.field.includes(cc.userTeamId);
  assert.strictEqual(ownCup.filter((id) => id === euCup.id).length > 0, inCup, 'the user plays it only when knocked out of the Play-In');
  console.log('Challenger: user in it', inCup, '| own series', ownCup.length, '| EU winner prize', euCup.standings[0].prize);
  // the next Play-In waits for it, and is seeded with it as the tie-break
  const next = cc.events.filter((e) => e.kind === 'open')[1];
  const nextPi = () => cc.uxMajors.events.find((x) => x.playin && x.openId === next.id && x.region === 'na');
  for (let i = 0; i < 90 && nextPi().stage === 'pending'; i++) { const r = engine.advance(cc, rand, 'day'); if (r.stopped === 'matchday') { const f = engine.fixtureById(cc, r.fixtureId); if (f && !f.played) { engine.simulateFixture(cc, f, rand); engine.nextUserSeries(cc, rand, f.id); } } }
  const naCup = cups().find((e) => e.region === 'na');
  const zero = nextPi().field.filter((id) => !cc.ranking[id] && naCup.field.includes(id));
  const place = (id) => naCup.standings.find((x) => x.teamId === id).placement;
  assert(zero.length > 1 && zero.every((id, i) => !i || place(zero[i - 1]) < place(id)), 'clubs without points are seeded by their Challenger placing');

  // clubs that only play early stages still collect statistics
  const out = pi.standings.filter((x) => !x.through && x.teamId !== s.userTeamId).map((x) => engine.teamById(s, x.teamId));
  const old = new Map(JSON.parse(before).map((p) => [p.id, p]));
  const changed = out.filter((t) => t.playerIds.some((id) => { const a = old.get(id), b = engine.playerById(s, id); return a && JSON.stringify([a.season, a.career]) !== JSON.stringify([b.season, b.career]); }));
  console.log('Play-In: user series', own.length, '| knocked-out clubs with new statistics', changed.length, 'of', out.length, '| player stat keys', Object.keys(engine.playerById(s, out[0].playerIds[0])).filter((k) => /stat|career|season|goal|match/i.test(k)).join(','));
  assert.strictEqual(changed.length, out.length, 'every knocked-out club has statistics');
}

// ---------- two seasons, saved and loaded in between ----------
let state = st;
const t0 = Date.now();
let days = 0;
for (let season = 0; season < 2; season++) {
  const prev = state.season;
  let ended = false;
  for (let i = 0; i < 900 && !ended && !state.sacked; i++) {
    const r = engine.advance(state, rand, 'day'); days++;
    if (r.stopped === 'matchday') { const f = engine.fixtureById(state, r.fixtureId); if (f && !f.played) { engine.simulateFixture(state, f, rand); engine.nextUserSeries(state, rand, f.id); } }
    ended = r.stopped === 'season-end';
  }
  assert(ended || state.sacked, 'season ' + prev + ' finishes (date ' + state.currentDate + ')');
  const opens = state.events.filter((e) => e.kind === 'open');
  assert(opens.every((e) => e.stage === 'done' && e.field.length === 16), 'every Open played with 16 clubs');
  const early = state.uxMajors.events.filter((e) => e.playin && e.season === prev);
  for (const e of state.uxMajors.events.filter((x) => x.kind === 'challenger' && x.season === prev)) {
    const mineF = state.fixtures.filter((f) => f.xevId === e.id);
    assert(mineF.every((f) => f.date >= e.startDate && f.date <= e.endDate), 'played inside its 3 days: ' + e.name + ' ' + e.region + ' ' + mineF.map((f) => f.date).join());
  }
  assert(early.length >= 42 && early.every((e) => e.stage === 'done' && !e.forced && e.qualified.length === 32), 'a Play-In per Open and region: ' + early.length);
  const swiss = state.uxMajors.events.filter((e) => e.swiss && !e.playin && e.season === prev);
  assert(swiss.length && swiss.every((e) => e.stage === 'done' && !e.forced && e.field.length === 32 && e.sw.reduce((n, x) => n + x.sw.seeds.length, 0) === 32), 'Swiss takes the 32 Play-In qualifiers');
  const paid = swiss.filter((e) => e.paid);
  assert.strictEqual(paid.length, swiss.length, 'every Swiss of the season paid its 17th-32nd');
  for (const e of paid) for (const x of e.standings.filter((y) => !y.through)) assert((state.splitRanking[e.split][x.teamId] || 0) >= 1, 'points still there at season end: ' + e.name);
  const cc = state.uxMajors.events.filter((e) => e.kind === 'challenger' && e.season === prev);
  assert(cc.length >= 42 && cc.every((e) => e.stage === 'done' && !e.skipped), 'a Challenger Cup per Open and region: ' + cc.filter((e) => e.stage === 'done' && !e.skipped).length + '/' + cc.length);
  if (state.sacked) { console.log('sacked in season ' + prev + ' (expected until the Orgless board exists): ' + state.sackedReason); state.sacked = false; }
  engine.startNextSeason(state, rand);
  assert.strictEqual(state.season, prev + 1);
  const json = JSON.stringify(state);
  console.log(`season ${prev}: ${(json.length / 1048576).toFixed(1)} MB, ${state.players.length} players, ${((Date.now() - t0) / days).toFixed(0)} ms per day`);
  state = JSON.parse(json);
  assert(!state.uxMajors.events.some((e) => e.swiss && e.season === prev), 'a finished season keeps no early stages');
  assert(!state.uxMajors.events.some((e) => e.kind === 'challenger' && e.season < prev), 'and one season of Challenger tables');
  assert(state.uxMajors.events.filter((e) => e.kind === 'challenger' && e.season === prev).every((e) => !e.slots.length && e.standings.length === 32), 'old cups keep only their table');
  for (const r of REGIONS) assert.strictEqual(state.teams.filter((t) => t.region === r && !t.nation).length, 64, 'still 64 in ' + r);
}
const ev = state.u64.reserve.events;
assert(ev.some((e) => e.prospects), 'young free agents arrive');
for (const f of ev.filter((e) => e.joined)) { const t = engine.teamById(state, f.teamId); assert(t.orgless || t.signed, 'only Orgless clubs are replaced (a newcomer may be signed later)'); }
console.log('replacements', ev.filter((e) => e.joined).length, '| prospect intakes', ev.filter((e) => e.prospects).length);
const bad = logs.filter((m) => /failed|Error/.test(m));
assert.deepStrictEqual(bad.slice(0, 3), [], bad.length + ' errors logged');
console.log('u64-pool: ok');
