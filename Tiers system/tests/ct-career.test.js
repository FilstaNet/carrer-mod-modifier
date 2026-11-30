'use strict';
// The career screens of a world's own tournaments (ct-career-ui.js) without a browser: a real career plays one tournament per stage type,
// and every day its screens are drawn through the wrapped game functions (stand-ins here).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', '..', 'app_extracted');
const F = require('../src/engine/ct-format');
const ev = require(path.join(APP, 'engine', 'events.js'));
const real = require(path.join(APP, 'data', 'rlcs-2027.json'));
const engine = require('../src/engine/btier-state').wrapEngine(require(path.join(APP, 'engine', 'league.js')), { events: ev, u64: true });
let seed = 3; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

const stage = (type, start, end, extra) => ({ type, bestOf: 3, start, end, advance: 1, ...extra });
const tour = (id, name, teams, stages) => ({ id, name, teams, stages, rewards: [{ upTo: 1, prize: 1000 }], awards: [{ type: 'mvp', prize: 1 }, { type: 'underdog' }, { type: 'custom', name: 'Wall', stat: 'saves' }], ...(id === 't2' ? { circuit: { from: ['t1'], places: 4 } } : {}) });
const customTournaments = [
  tour('t1', 'Group & Cup', 12, [stage('groups', '2026-10-05', '2026-10-06', { groups: 3, advance: 6 }), stage('double', '2026-10-07', '2026-10-09')]),
  tour('t2', 'Swiss', 16, [stage('swiss', '2026-10-12', '2026-10-14', { wins: 2, advance: 8 }), stage('gsl', '2026-10-15', '2026-10-16', { groupSize: 4, advance: 4 }), stage('single', '2026-10-17', '2026-10-18')])
];
assert.deepStrictEqual(F.cleanTournaments(customTournaments.map((t) => ({ ...t, name: 'x' + t.id }))).errors, []);
const state = engine.generateLeague({ teamName: engine.clubPreview(real).find((r) => r.id === 'eu').clubs[0].name, real: { ...real, customTournaments }, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rand);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
const page = {
  window: { __ctFormat: F }, document: { head: { appendChild() {} }, createElement: () => ({}) }, render() {},
  C: () => state, tl: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m)), esc,
  teamById: (id) => engine.teamById(state, id), crest: () => '', fmtMoney: (n) => '$' + n, fmtDateShort: (d) => d, ordinal: (n) => n + '.',
  calEvent: null, STAND_VIEWS: [['table', 'Table']],
  calEventList: () => state.events.slice(), calEventById: () => null, calEventNow: () => null, eventDayMap: () => ({ '2026-10-05': { id: -1, name: 'Official' } }),
  shortEventName: () => 'O', eventColour: () => 'red', eventMeaningHtml: () => 'game', eventPanelHtml: () => 'game', groupsArtHtml: () => 'game', bracketArtHtml: () => 'game',
  eventsViewHtml() { return page.C().events.map((e) => page.eventPanelHtml(e)).join(''); }, compOf: () => null,
  liveEvent: () => null, standViewsNow: () => [], standViewNow: () => 'event', standEvent: () => page.liveEvent(), standLeftHtml: () => 'game', standBodyHtml: () => 'game'
};
vm.createContext(page);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'ct-career-ui.js'), 'utf8'), page);

assert.strictEqual(page.calEventList().length, state.events.length + 2, 'both on the calendar');
assert(page.eventDayMap()['2026-10-06'].name === 'Group & Cup' && page.eventsViewHtml().includes('Group &#38; Cup'), 'named and escaped');
assert.strictEqual(state.events.some((e) => e.ctEv), false, 'the career’s own events are left as they were');
const seen = new Set();
for (let i = 0; i < 25; i++) {
  const r = engine.advance(state, rand, 'day');
  const draw = () => {
    for (const e of state.customTournaments.events) {
      const x = page.calEventById(e.id), live = e.status === 'live' ? e.plan[e.at].type : e.status;
      seen.add(live);
      const html = page.eventPanelHtml(x) + page.groupsArtHtml(x) + page.bracketArtHtml(x) + page.eventMeaningHtml(x);
      assert(!/undefined|NaN|\[object/.test(html), e.name + ' ' + live + ': ' + (html.match(/.{60}(undefined|NaN|\[object).{20}/) || [])[0]);
      assert(!html.includes('game'), 'drawn by us');
      if (e.status === 'live' && e.startDate <= state.currentDate && e.field.includes(state.userTeamId)) { // the Home shows it
        assert(page.liveEvent().id === e.id && page.standViewsNow()[0][1] === e.name && page.standViewsNow().map((v) => v[0]).join() === 'event,table,ctcircuit' && page.standLeftHtml().includes('ct-view'), 'on the Home');
        seen.add('home');
      }
    }
  };
  draw();
  if (r.stopped === 'matchday') {
    let f = engine.fixtureById(state, r.fixtureId);
    for (let k = 0; f && !f.played && k < 20; k++) {
      if (f.ctId != null) { assert(page.compOf(f).name.startsWith(state.customTournaments.events.find((e) => e.id === f.ctId).name), 'your match carries the name'); seen.add('mine'); draw(); }
      engine.simulateFixture(state, f, rand); f = engine.nextUserSeries(state, rand, f.id);
    }
  }
}
for (const k of ['pending', 'groups', 'double', 'swiss', 'gsl', 'single', 'done', 'mine', 'home']) assert(seen.has(k), 'seen ' + k + ' (' + [...seen] + ')');
const first = state.customTournaments.events.find((e) => e.defId === 't1');
const done = page.eventPanelHtml(page.calEventById(first.id));
assert(done.includes('Final standings') && done.includes(engine.teamById(state, first.championId).name) && done.includes('Tournament MVP') && done.includes('Wall'));
assert(page.eventPanelHtml(page.calEventById(state.customTournaments.events.find((e) => e.defId === 't2').id)).includes('the best 4 qualify'));
assert(first.stages.every((s) => s.slots.every((x) => x.winner < 0 || x.fixtureId == null || x.score)), 'scores are kept on the matches');
// the Circuit tab of Standings: points stop by stop, a total, your own place
assert(page.standViewsNow().some((v) => v[0] === 'ctcircuit'));
page.standViewNow = () => 'ctcircuit';
const tab = page.standLeftHtml(), card = page.standBodyHtml(5);
assert(tab.includes('Total') && tab.includes('ct-in') && /Your club/.test(tab) && !/undefined|NaN|\[object/.test(tab) && card.includes('stand-event'), 'circuit standings');
// brackets are trees: boxes at fixed places, lines between them, named rounds
const tree = page.eventPanelHtml(page.calEventById(first.id));
assert(tree.includes('ct-tree') && tree.includes('<path d="M') && tree.includes('Grand final') && tree.includes('Upper final') && tree.includes('Lower final'));
const boxes = [...tree.split('ct-scroll')[1].matchAll(/ct-match[^"]*" style="left:(\d+)px;top:(\d+)px/g)].map((m) => m[1] + ':' + m[2]);
assert(boxes.length > 3 && new Set(boxes).size === boxes.length, 'no two matches on one spot');
// an official event is passed to the game's own screens
assert.strictEqual(page.eventPanelHtml(state.events[0]), 'game');
console.log('ct-career ok');
