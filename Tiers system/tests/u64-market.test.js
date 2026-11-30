'use strict';
// Organisation Market: the warning, the season change (exits, brand moves, your club), mid-season offers and the off switch.
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const M = require('../src/engine/u64-market');
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 23; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const eu = engine.clubPreview(real).find((r) => r.id === 'eu');
const me = (s) => engine.teamById(s, s.userTeamId);
const day = (s) => { const r = engine.advance(s, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(s, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); } } return r; };
const copy = (x) => JSON.parse(JSON.stringify(x));
const orgless = (s, region) => s.teams.filter((t) => !t.nation && t.region === region && t.orgless).length;

assert.deepStrictEqual([M.settled({}, 3), M.settled({ signed: { season: 3, split: 0 } }, 3), M.settled({ signed: { season: 3, split: 0 } }, 4), M.settled({ signed: { season: 3, split: 1 } }, 4), M.settled({ signed: { season: 3, split: 1 } }, 5)],
  [true, false, true, false, true], 'safe in the first season after signing');

// ---------- one whole season of an organisation (rank 30) ----------
const s = engine.generateLeague({ teamName: eu.clubs[29].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
assert(!me(s).orgless);
let ended = false;
for (let i = 0; i < 900 && !ended; i++) { ended = day(s).stopped === 'season-end'; s.sacked = false; s.boardPressure = 0; }
assert(ended && s.u64.checked === s.season, 'the board looked after split 1');
const table = M.seasonTable(s, 'eu');
assert(table.length === 64 && M.spareNames(s, 'eu').length > 0);

// ---------- the warning ----------
{
  const c = copy(s); delete c.u64.checked; delete c.u64.warned; c.inbox = [];
  me(c).budget = -1;
  engine.u64Market.warn(c);
  assert(c.u64.warned === c.season && c.inbox.some((m) => /reviewing/.test(m.title)), 'debt after split 1 warns');
  assert.strictEqual(engine.boardSummary(c).u64.review, true);
  const young = copy(s); delete young.u64.checked; delete young.u64.warned; me(young).budget = -1; me(young).signed = { season: young.season, split: 0 };
  engine.u64Market.warn(young);
  assert(!young.u64.warned, 'not in the first season after signing');
}

// ---------- the season change, computer clubs ----------
const start = copy(s); delete start.u64.warned;
const before = new Map(start.teams.map((t) => [t.id, { name: t.name, orgless: !!t.orgless }]));
const mineName = me(start).name;
engine.startNextSeason(start, rand);
const clubs = start.teams.filter((t) => !t.nation);
assert.strictEqual(new Set(clubs.map((t) => t.name)).size, clubs.length, 'no two clubs share a name');
assert.strictEqual(new Set(clubs.map((t) => t.abbrev)).size >= clubs.length - 2, true, 'abbreviations stay distinct');
assert.strictEqual(start.teams.length, before.size, 'ids stable');
assert(me(start).name === mineName && !me(start).orgless, 'not warned: your organisation stays');
const lost = clubs.filter((t) => t.orgless && !before.get(t.id).orgless), renamed = clubs.filter((t) => t.name !== before.get(t.id).name);
assert(lost.length > 0 && lost.every((t) => t.u64Start > 0 && t.u64Grant > 0 && t.budget === t.u64Start && !t.signed), 'clubs lost their organisation: ' + lost.length);
assert(renamed.length > 0 && renamed.every((t) => (t.formerNames || []).some((f) => f.name === before.get(t.id).name)), 'old names kept: ' + renamed.length);
const moved = renamed.filter((t) => !t.orgless && [...before.values()].some((b) => b.name === t.name));
assert(moved.length > 0, 'a brand moved to another club');
assert(start.news.some((n) => n.data && n.data.kind === 'u64-market'), 'news');
for (const r of start.regions) assert(orgless(start, r.id) >= 8 && orgless(start, r.id) <= 30, r.id + ' orgless ' + orgless(start, r.id));
console.log('market: lost', lost.length, 'renamed', renamed.length, 'brands moved', moved.length, 'orgless', start.regions.map((r) => r.id + ' ' + orgless(start, r.id)).join(', '));

// ---------- switched off ----------
{
  const c = copy(s); c.u64.market = false; delete c.u64.warned;
  const names = c.teams.map((t) => t.name).join();
  const had = c.teams.filter((t) => !t.orgless).map((t) => t.id);
  engine.startNextSeason(c, rand);
  assert(had.every((id) => !engine.teamById(c, id).orgless), 'nobody loses an organisation');
  assert(!c.news.some((n) => n.data && n.data.kind === 'u64-market') && c.teams.filter((t) => t.name !== names.split(',')[c.teams.indexOf(t)]).length <= 7, 'only the reserve folds rename');
}

// ---------- your organisation leaves ----------
{
  const c = copy(s); c.u64.warned = c.season; me(c).budget = -1;
  engine.startNextSeason(c, rand);
  const t = me(c);
  assert(t.orgless && t.name === mineName && t.budget === t.u64Start && !c.staff.length && t.wageBudget < 5000 && !c.sacked, 'in debt: orgless, same name, nothing kept');
  assert(c.inbox.some((m) => m.title === 'Your organisation has left'));
  const rich = copy(s); rich.u64.warned = rich.season; me(rich).budget = 400000;
  const snap = engine.u64Market.survey(rich);
  assert.strictEqual(!!snap.user, M.seasonTable(rich, 'eu').findIndex((x) => x.id === rich.userTeamId) >= M.TOP, 'money in hand: only the table decides');
  engine.startNextSeason(rich, rand);
  rich.u64.market = true;
  engine.u64Market.roll(rich, { season: rich.season - 1, regions: [], user: { had: 400000 } });
  assert(me(rich).orgless && me(rich).budget >= me(rich).u64Start + 400000 * M.KEPT, 'a quarter kept');
  assert.strictEqual(engine.boardSummary(rich).u64.orgless, true);
}

// ---------- offers right after the second Top 32 ----------
{
  const c = engine.generateLeague({ teamName: eu.clubs[63].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);
  const opens = c.events.filter((e) => e.kind === 'open');
  for (const o of opens.slice(0, 2)) {
    const e = c.uxMajors.events.find((x) => x.swiss && !x.playin && x.openId === o.id && x.region === 'eu');
    e.stage = 'done'; e.field = [c.userTeamId]; e.counted = false; o.stage = 'done'; c.currentDate = o.startDate;
    engine.u64Club.countTop32(c);
  }
  const d = c.u64.offers;
  assert(d && d.list.length && Date.parse(d.expires) - Date.parse(c.currentDate) === 14 * 864e5, '14 days to answer');
  assert(engine.placeBet(c, 'u64:' + JSON.stringify({ a: 'accept', id: d.list[0].id }), 0, 0, 0).ok);
  assert(!me(c).orgless && me(c).signed.split === opens[1].split, 'judged from the next split');
  assert.strictEqual(engine.boardSummary(c).events.filter((e) => e.split === opens[1].split).length, 0);
}

assert.deepStrictEqual(logs.filter((m) => /failed/.test(m)).slice(0, 3), []);
console.log('u64-market: ok');
