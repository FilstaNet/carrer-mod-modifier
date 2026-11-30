// The redrawn Agency tab (ui/player-agency-ui.js): every panel renders locked, open and clubless, with the game's page functions stubbed.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const echo = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));
const text = (v) => String(v == null ? '' : v);
const page = {
  window: {}, S: {}, agencyHtml: () => '', tl: echo, tln: (a, b, n) => echo(n === 1 ? a : b, { n }), esc: text,
  fifaPanelHtml: (o) => '<div class="' + o.cls + '"' + o.attrs + '>' + o.title + o.body + '</div>', agentNeedText: () => 'Rating 72+', standingCls: () => '', standingWords: () => ({ secure: 'Secure' }),
  fmtDateShort: text, fmtMoney: (n) => '$' + n, fmtFullMoney: (n) => '$' + n, fmtFollowers: text, mediaOffers: () => page.offers, offers: [], brandMarkHtml: () => '<i></i>', mediaAwayText: () => '<b>2 days</b>', mediaLeftText: () => '1 day left'
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'player-agency-ui.js'), 'utf8'), page);
const all = () => ['Agents', 'Coach', 'Contract', 'Sponsors'].map((n) => page['agency' + n + 'PanelHtml']()).join('');
const clean = (h) => { assert(!/undefined|NaN|\[object|\{\w+\}/.test(h), h); return h; };

// a new career: no agent data, coach and sponsors shut, no club
page.S = { player: { rating: 60, coaches: { open: false, need: 65 }, sponsors: { open: false, need: 50000, followers: 1200 }, contract: { clubId: null } } };
let h = clean(all());
assert(h.includes('Reach rating 65') && h.includes('--p:92%') && h.includes('--p:2%') && h.includes('You have no club') && !h.includes('contract-open'));

// everything open
page.offers = [{ id: 4, short: 'Kit', fee: 900 }, { id: 5, short: 'Stream', accepted: true }];
page.S = {
  careerChat: { agent: null, agents: [{ tier: 'a', name: 'A', agency: 'AA', cut: 0.04, willTake: true }, { tier: 'b', name: 'B', agency: 'BB', cut: 0.12, willTake: false }] },
  player: {
    status: 'Sub', standing: { level: 'secure' },
    coaches: { open: true, balance: 100, current: { name: 'Tom', title: 'Coach', xp: 1.25 }, coaches: [{ tier: 't', name: 'Tom', title: 'Coach', xp: 1.25, current: true }] },
    sponsors: { open: true },
    contract: { clubId: 1, club: 'GM', wage: 250, seasons: 1, clauses: { goal: 50, assist: 0, mvp: 0 }, bonusOpen: { mvp: { open: false, at: 75 } }, talks: { status: 'countered', expires: '2027-01-01' } }
  }
};
h = clean(all());
['data-agy-agent="a"', 'Will take you', 'Rating 72+', 'data-agy-coach="t"', 'data-action="contract-open"', '$250', '$50', 'Rating 75', 'counter offer', 'Answer the offer', 'data-agy-media="4"', 'Bid accepted', 'title="Kit - 2 days"'].forEach((x) => assert(h.includes(x), x));
console.log('player-agency-ui ok');
