'use strict';
// Modifier overview: what each career type lists, what locked systems still need, and the three career switches.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const logs = [];
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: require(path.join(APP, 'engine', 'events.js')), u64: true, log: (m) => logs.push(String(m)) });
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
let seed = 51; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const eu = engine.clubPreview(real).find((r) => r.id === 'eu');
const gen = (rank, extra) => engine.generateLeague({ teamName: eu.clubs[rank - 1].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real', ...extra }, rand);
const me = (s) => engine.teamById(s, s.userTeamId);
const day = (s) => { const r = engine.advance(s, rand, 'day'); if (r.stopped === 'matchday') { let f = engine.fixtureById(s, r.fixtureId); for (let k = 0; f && !f.played && k < 15; k++) { engine.simulateFixture(s, f, rand); f = engine.nextUserSeries(s, rand, f.id); } } return r; };
const send = (s, m) => engine.placeBet(s, 'uxo:' + JSON.stringify(m), 0, 0, 0);
const status = (s) => { const r = send(s, { a: 'status' }); assert(r.ok === false && r.readOnly && r.modOverview, JSON.stringify(r).slice(0, 200)); return r.modOverview; };
const rows = (s) => Object.fromEntries(status(s).groups.flatMap((g) => g.rows).map((r) => [r.id, r]));
const set = (s, id, on) => { const r = send(s, { a: 'set', id, on }); assert(r.ok, id + ' ' + JSON.stringify(r)); };

// ---------- an organisation ----------
const s = gen(3);
day(s);
let r = rows(s);
for (const id of ['u64', 'majors', 'market', 'org', 'deals', 'invitationals', 'club', 'academy', 'facilities', 'circuit', 'bids', 'legacy', 'jobs', 'almanac', 'ceremonies', 'y', 'betting']) assert(r[id], 'row ' + id);
assert(/Majors won 0\/2, Opens won 0\/5/.test(r.facilities.detail) && r.facilities.state === 'locked', r.facilities.detail);
assert(/Arena level 2/.test(r.circuit.detail) && /of 20 needed/.test(r.jobs.detail) && /Major Top 8/.test(r.academy.detail));
assert(r.invitationals.state === 'ready' || /followers \(now/.test(r.invitationals.detail), r.invitationals.detail);
assert.deepStrictEqual([r.market.switchOn, r.deals.switchOn, r.betting.switchOn, r.y.switchOn], [true, true, true, undefined]);
assert(status(s).modes.some(([n, v]) => n === 'Career' && v === 'Manager, 64 clubs per region'));

// ---------- switches ----------
set(s, 'market', false);
assert(s.u64.market === false && rows(s).market.state === 'off');
set(s, 'market', true);
assert(s.u64.market === true && rows(s).market.switchOn);
const offered = s.uxDeals.offers.list.map((x) => x.name);
set(s, 'deals', false);
assert(s.uxDeals.off && !s.uxDeals.offers && rows(s).deals.state === 'off');
set(s, 'deals', true);
assert.deepStrictEqual(s.uxDeals.offers.list.map((x) => x.name), offered, 'the same proposals come back before the first Open');
assert(engine.placeBet(s, 'uxd:{"a":"sign","id":"safe"}', 0, 0, 0).ok);
set(s, 'deals', false); set(s, 'deals', true);
assert(s.uxDeals.deal && !s.uxDeals.offers, 'a signed deal runs on, no second one');
assert.strictEqual(send(s, { a: 'set', id: 'nothing', on: true }).ok, false);
assert.strictEqual(engine.placeBet(s, 'uxo:not json', 0, 0, 0).ok, false);
// betting
// a match of the game's own events: the plain winner bet takes no other
const gameCard = () => engine.betBook(s).cards.find((c) => c.kind === 'match' && engine.fixtureById(s, c.ref).xevId == null);
for (let i = 0; i < 80 && !gameCard(); i++) day(s);
const card = gameCard();
assert(card, 'a match to bet on');
set(s, 'betting', false);
const off = engine.betBook(s);
assert(off.off && off.cards.length === 0 && off.min > 0);
const had = me(s).budget;
for (const kind of ['match', 'event', 'mk', 'mk:1', 'mp:' + card.ref + '.1']) {
  const x = engine.placeBet(s, kind, card.ref, card.homeId, off.min);
  assert(x.ok === false && /switched off/.test(x.error), kind + ': ' + JSON.stringify(x));
}
assert.strictEqual(me(s).budget, had);
assert(engine.placeBet(s, 'mkh', 0, 0, 0).history, 'history still readable');
set(s, 'betting', true);
const again = engine.placeBet(s, 'match', card.ref, card.homeId, engine.betBook(s).min);
assert(again.ok, 'betting again: ' + JSON.stringify(again));

// the market switched off over the first split's end, then on: no warning at short notice
{
  const c = JSON.parse(JSON.stringify(s));
  set(c, 'market', false); delete c.u64.checked; delete c.u64.warned; me(c).budget = -1;
  for (const e of c.events.filter((q) => q.kind === 'open' && q.split === 1)) e.stage = 'done';
  for (const e of c.uxMajors.events) if (e.kind === 'challenger') e.stage = 'done';
  engine.u64Market.warn(c);
  set(c, 'market', true); engine.u64Market.warn(c);
  assert(c.u64.checked === c.season && !c.u64.warned);
}

// ---------- the other career types ----------
const low = gen(60); day(low); r = rows(low);
assert(r.org.state === 'locked' && /0 of 2/.test(r.org.detail) && r.deals.state === 'locked' && r.academy.state === 'locked' && r.facilities.state === 'locked' && /None while/.test(r.jobs.detail), JSON.stringify([r.org, r.jobs]));
const ext = gen(3, { mode: 'player', playerName: 'P', playerRating: 70, extended: true });
r = rows(ext);
assert(r.player && r.market && r.betting && !r.deals && !r.facilities && !ext.uxManager, 'player career: ' + Object.keys(r));
const plain = gen(3, { mode: 'player', playerName: 'P', playerRating: 70 });
r = rows(plain);
assert(!plain.u64 && r.betting && r.almanac && !r.market && !r.u64 && !r.majors && !r.deals && !plain.uxManager && !plain.late && !plain.academy, 'normal player career: ' + Object.keys(r));
set(plain, 'betting', false);
assert(engine.placeBet(plain, 'match', 1, 1, 100).error.includes('switched off') && engine.betBook(plain).cards.length === 0);
assert.strictEqual(send(plain, { a: 'set', id: 'market', on: true }).ok, false);

// ---------- the window ----------
const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ux-overview-ui.js'), 'utf8'), { window, console });
for (const st of [s, low, ext, plain]) {
  const html = window.__overview.body(status(st), { fast: false, animations: true });
  assert(!/undefined|NaN|\[object/.test(html), (html.match(/.{80}(undefined|NaN|\[object).{20}/) || [])[0]);
  assert((html.match(/role="switch"/g) || []).length >= 3);
}
const looks = window.__overview.body(status(s), { fast: false, animations: true, music: { style: 'mono', styles: [['midnight', 'Midnight Gloss'], ['mono', 'Mono Minimal']] } });
assert(looks.includes('aria-pressed="false" data-mo="music" data-id="midnight">Midnight Gloss<') && looks.includes('aria-pressed="true" data-mo="music" data-id="mono">Mono Minimal<'), 'the music bar looks, the chosen one pressed');
// the start menu, as the game writes it
const menu = '<div class="pm"><div class="pm-wrap pm-three"><div class="pm-crumb"><span class="pm-crumb-b">RL Career Hub</span></div><div class="pm-tiles three"></div><div class="pre-foot pm-foot"><button class="btn ghost" data-action="tab" data-tab="setup">Setup &amp; community bots</button><button>EN</button></div></div></div>';
const door = window.__overview.door(menu);
assert(door.includes('RL Career Hub</span></div><div class="pm-crumb mo-crumb">Modifier</div></div><div class="pm-tiles three">'), 'the Modifier tab beside the game\'s own');
assert(door.includes('community bots</button><button type="button" class="btn ghost" data-mo="open">Modifier Settings</button><button>EN'), 'the settings button beside Setup');
assert.strictEqual(window.__overview.door('<div class="pre"></div>'), '<div class="pre"></div>', 'another screen is left alone');
assert(!window.__overview.body({ modes: [], groups: [] }, { fast: false, animations: true }).includes('mo-chips'), 'no career, no career chips');
assert.deepStrictEqual(logs.filter((m) => /failed|ux-overview:/.test(m) && !/not json/.test(m)).slice(0, 3), []); // the one bad request above is logged on purpose
console.log('ux-overview: ok');
