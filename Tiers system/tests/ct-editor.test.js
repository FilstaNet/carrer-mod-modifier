'use strict';
// The World editor's Tournaments tab (ct-editor-ui.js) without a browser: the game's functions and the document are stand-ins; clicks and
// field changes go through the screen's own listeners. Also the calendar dates it is given and the world list's summary.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const F = require('../src/engine/ct-format');

// ---------- official dates from the real game, per roster year ----------
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const ev = require(path.join(APP, 'engine', 'events.js'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
const calendar = require('../src/engine/ct-engine').officialCalendar(engine, real, [2026, 2027]);
for (const y of [2026, 2027]) {
  const c = calendar[y], names = c.events.map((e) => e[2]);
  assert(c.start.startsWith((y - 1) + '-') && names.includes('Open 1') && names.includes('World Championship') && names.includes('Challenger Cup 1'), 'dates of ' + y);
  assert.strictEqual(names.filter((n) => n === 'Challenger Cup 1').length, 1, 'one line for all regions');
}
const worldRules = require(path.join(APP, 'engine', 'world.js'));
F.wrapWorld(worldRules, {});
assert.strictEqual(worldRules.summary({ name: 'x', tournaments: [{}, {}] }).tournaments, 2);
assert(!('tournaments' in worldRules.summary({ name: 'x' })));

// ---------- the screen ----------
const listeners = {};
let saves = 0;
const page = {
  window: { __ctFormat: F, __ctCalendar: calendar },
  document: { head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null, querySelector: () => null, activeElement: null, addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn) },
  wEd: { world: { rosterYear: 2027 }, base: [{ id: 'eu', name: 'Europe' }, { id: 'eu_b', name: 'Europe B' }, { id: 'na', name: 'North America' }] },
  wTab: 'tournaments', wPick: null,
  worldEdHtml: () => '<div class="wed-tabs"></div><div id="w-status"></div>', wLeftHtml: () => 'clubs', wRightHtml: () => 'club', worldChangesText: () => 'The official league, so far',
  wSaveSoon: () => { saves++; }, render() {}, setTimeout: (fn) => fn(),
  esc: (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
};
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ct-editor-ui.js'), 'utf8'), page);
const click = (tn, data) => { const el = { dataset: { tn, ...data } }; for (const fn of listeners.click) fn({ target: { closest: () => el } }); };
const field = (tnf, value, type) => { const el = { dataset: { tnf }, value: String(value), checked: value === true, type: type || 'number', min: '0', max: '1000000000' }; for (const fn of listeners[type === 'text' ? 'input' : 'change']) fn({ target: el }); };
const list = () => page.wEd.world.tournaments;
const ok = () => assert.deepStrictEqual(F.cleanTournaments(list()).errors, []);
const pool = (t) => { let prev = 0; return t.rewards.reduce((a, r) => { const n = Math.min(r.upTo, t.teams) - prev; prev = r.upTo; return a + n * r.prize; }, 0); };

assert(page.worldEdHtml().includes('data-tn="tab"'), 'the tab is there');
click('new');
ok(); // a new tournament is playable as it is
assert(page.wRightHtml().includes('No clashes'), 'its dates avoid official events');
assert(!/undefined|NaN|\[object/.test(page.wRightHtml()));
const a = list()[0];
field('name', '<b>Cup', 'text');
assert(!page.wRightHtml().includes('value="<b>') && !page.wLeftHtml().includes('<b><b>'), 'names are escaped');
field('name', 'Spring Open', 'text');

// formats and sizes: the number going on always stays possible
field('teams', 16);
click('stage-add');
field('stages.0.type', 'groups', 'select-one'); field('stages.0.groups', 4); ok();
for (const n of [24, 9, 12, 64, 16]) { field('teams', n); assert(F.advances(a.stages[0], n).includes(a.stages[0].advance) || !F.advances(a.stages[0], n).some((x) => x > 1), 'clubs going on after ' + n); }
ok();

for (const total of [100000, 777, 1000000]) { field('pool', total); assert.strictEqual(pool(a), total, 'pool ' + total); }
a.rewards.forEach((r) => { r.prize = 0; });
field('pool', 12345); assert.strictEqual(pool(a), 12345, 'pool over empty places');

// auto-fill, awards and amounts
field('fill.style', 'heavy', 'select-one'); field('fill.paid', 8, 'select-one'); field('pool', 50000); click('auto-fill');
assert(a.rewards.map((r) => r.upTo).join() === '1,2,4,8' && pool(a) === 50000, 'auto-filled places');
a.rewards = []; click('auto-fill'); assert.strictEqual(pool(a), 50000, 'the typed pool is kept');
field('pool', 0); a.rewards = []; click('auto-fill'); assert.strictEqual(pool(a), a.teams * 10000, 'an empty pool is suggested');
// money is typed with separators; the footer says when the places pay something else than the pool
for (const fn of listeners.change) fn({ target: { dataset: { tnf: 'rewards.0.prize', num: '1', max: '1000000000' }, value: '101,800', type: 'text' } });
assert(a.rewards[0].prize === 101800 && page.wRightHtml().includes('value="101,800"') && page.wRightHtml().includes('class="off">Paid out'), 'money fields');
field('rewards.0.followers@mode', 'range', 'select-one'); field('rewards.0.followers@v', 300); field('rewards.0.followers@spread', 200);
assert.strictEqual(JSON.stringify(a.rewards[0].followers), '{"v":300,"spread":200}');
assert(page.wRightHtml().includes('Each gets 100 to 500'));
field('rewards.0.morale@mode', 'pct', 'select-one'); field('rewards.0.morale@v', 5); assert.strictEqual(a.rewards[0].morale.pct, 5);
field('rewards.0.morale@mode', 'fixed', 'select-one'); assert.strictEqual(a.rewards[0].morale, 5);
field('add.award', 'scorer', 'select-one'); click('award-add'); field('add.award', 'custom', 'select-one'); click('award-add');
assert.strictEqual(a.awards.map((x) => x.type).join(), 'scorer,custom');
assert(F.cleanTournaments(list()).errors.some((m) => /name/.test(m)), 'an own award needs a name');
field('awards.1.name', 'Wall', 'text'); field('awards.1.stat', 'saves', 'select-one'); field('awards.1.rating@mode', 'range', 'select-one');
assert(a.awards[1].name === 'Wall' && a.awards[1].rating.spread === 0.5);
click('award-del', { i: '0' }); assert.strictEqual(a.awards.length, 1);
// who plays
field('mine', true, 'checkbox'); field('defending', 2); click('official-add'); click('ranking-add'); field('wildcards', 1); field('limits.skipTop', 3); field('limits.orgless', 'none', 'select-one');
click('region-auto');
assert.strictEqual(F.promised(F.cleanTournaments(list()).tournaments[0]), a.teams, 'the regions take the places left');
ok();
click('rule-del', { k: 'official', i: '0' }); click('rule-del', { k: 'ranking', i: '0' }); assert(!a.official.length && !a.ranking.length);
a.regions = []; field('wildcards', 0); field('defending', 0); field('mine', false, 'checkbox');


// dates: two clicks make a range, and an official event on it is said
click('cal', { i: '0' });
assert(page.wRightHtml().includes('tn-month'));
click('day', { d: '2026-11-14' }); click('day', { d: '2026-11-16' });
assert(a.stages[0].start === '2026-11-14' && a.stages[0].end === '2026-11-16');
click('day', { d: '2026-11-20' }); click('day', { d: '2026-11-18' }); // an earlier second day starts again
assert(a.stages[0].start === '2026-11-18' && a.stages[0].end === '2026-11-18');
click('day', { d: '2026-11-18' });
click('day', { d: '2027-11-14' }); click('day', { d: '2027-11-14' }); // a later season is checked against the first one's dates
assert(/same days as Open 1[^<]*going by the first season/.test(page.wRightHtml()));
click('day', { d: '2026-11-14' }); click('day', { d: '2026-11-16' });

// a second one: qualifier, overlap, delete takes its qualifiers with it
click('new');
const b = list()[1];
click('qualify-add');
assert.strictEqual(b.qualify[0].from, a.id);
assert(F.cleanTournaments(list()).errors.some((m) => /must end before/.test(m)) && page.wLeftHtml().includes('Fix'));
click('cal', { i: '0' }); click('day', { d: '2026-12-15' }); click('day', { d: '2026-12-17' });
a.stages[1].start = '2026-11-17'; a.stages[1].end = '2026-11-18';
ok();
click('day', { d: '2026-11-15' }); click('day', { d: '2026-11-15' });
assert(page.wRightHtml().includes('overlaps &#34;Spring Open&#34;'));
click('pick', { id: a.id }); click('copy');
assert(list().length === 3 && new Set(list().map((t) => t.id)).size === 3);
click('pick', { id: a.id }); click('delete'); assert.strictEqual(list().length, 3, 'one press only asks'); click('delete');
assert(list().length === 2 && !list()[0].qualify.length, 'its qualifiers go with it');
assert(saves > 10);
// a circuit made in one go: stops, then a Finals fed by them, all playable
const had = list().length;
click('wiz'); assert(page.wRightHtml().includes('New circuit'));
field('wiz.stops', 3); field('wiz.clubs', 16); field('wiz.finals', 12); field('wiz.name', 'Tour', 'text'); click('wiz-create');
const made = list().slice(had), finals = made[3];
assert(made.length === 4 && finals.name === 'Tour · Finals' && finals.teams === 12 && finals.circuit.from.join() === made.slice(0, 3).map((t) => t.id).join());
ok();
assert(page.wRightHtml().includes('Circuit · best on points'));
click('pick', { id: made[0].id }); click('delete'); click('delete');
assert.strictEqual(list().find((t) => t.id === finals.id).circuit.from.length, 2, 'a deleted stop leaves the circuit');
assert.strictEqual(page.worldChangesText({ tournaments: 1, clubs: 0, players: 0, squads: 0 }), '1 tournament');
// step by step: every step shows its own controls, the review shows what was set and lets it be changed
const clean = () => assert(!/undefined|NaN|\[object/.test(page.wRightHtml() + page.wLeftHtml()), 'clean text');
const before = list().length;
click('guide'); clean();
const g = list()[before];
assert(page.wLeftHtml().includes('aria-current="step"') && !page.wLeftHtml().includes('data-tn="new"'), 'the steps replace the list');
const own = ['data-tnf="name"', 'data-tn="stage-add"', 'data-tnf="mine"', 'data-tn="qualify-add"', 'data-tnf="wildcards"', 'data-tnf="pool"', 'data-tnf="add.award"'];
own.forEach((mark, i) => {
  click('g-step', { i: String(i) }); clean();
  own.forEach((other, k) => assert.strictEqual(page.wRightHtml().includes(other), k === i, 'step ' + i + ' and ' + other));
});
click('g-step', { i: '0' }); field('name', 'Guided <Cup>', 'text'); field('teams', 16);
click('g-step', { i: '2' }); field('mine', true, 'checkbox'); click('official-add');
click('g-step', { i: '3' }); click('circuit-add'); click('ranking-add');
click('g-step', { i: '4' }); click('region-add');
click('g-step', { i: '6' }); field('add.award', 'custom', 'select-one'); click('award-add'); field('awards.0.name', 'Wall', 'text');
click('g-step', { i: '7' }); clean();
const review = page.wRightHtml();
assert(review.includes('Guided &#60;Cup&#62;') && review.includes('Always plays') && review.includes('Wall') && !review.includes('data-tnf='), 'the review is a summary');
click('g-open', { i: '0' }); assert(page.wRightHtml().includes('data-tnf="name"') && !page.wRightHtml().includes('data-tnf="mine"'), 'one part opens');
field('teams', 8); click('g-open', { i: '0' }); assert(g.teams === 8 && !page.wRightHtml().includes('data-tnf='), 'and closes with the change kept');
click('g-done'); assert(page.wLeftHtml().includes('data-tn="guide"') && page.wRightHtml().includes('data-tn="delete"') && list().length === before + 1, 'finished: the full page');
click('guide'); click('g-cancel'); assert.strictEqual(list().length, before + 2, 'one press only asks'); click('g-cancel');
assert(list().length === before + 1 && page.wLeftHtml().includes('data-tn="guide"'), 'cancel removes it');
page.wTab = 'clubs'; assert.strictEqual(page.wLeftHtml(), 'clubs', 'the game tabs are untouched');
console.log('ct-editor ok');
