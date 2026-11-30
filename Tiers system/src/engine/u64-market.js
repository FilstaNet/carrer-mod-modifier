'use strict';
// Organisation Market (FEATURES_PLAN.md section 1), 64-club careers. At each season change organisations leave clubs that finished
// outside the Top 48 or in debt, a leaving brand may buy an Orgless club's spot (it takes name, crest and colours along), and now
// and then an outside organisation buys one. Club ids never change; old names go to team.formerNames.
//   state.u64.market === false   switched off
//   state.u64.checked / warned   season in which your board looked at / warned you after the first split
// Your own club is never renamed. In a manager career its organisation leaves only after that warning; in a player career never.
const L = require('./btier-loader');

const TARGET = 22; // Orgless clubs per region the market steers towards (UNCONFIRMED)
const MAX_EXITS = 8; // per region and season (UNCONFIRMED)
const OUTSIDER = 0.25; // chance per region and season that an outside organisation buys an Orgless club (UNCONFIRMED)
const OUTSIDER_MONEY = 1.5; // its signing money, times the club's usual grant (UNCONFIRMED)
const TOP = 48;
const KEPT = 0.25; // share of your money you keep when your organisation leaves

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const keyOf = (name) => L.nameKeys(name)[0];
const clubsOf = (s, region) => s.teams.filter((t) => !t.nation && t.region === region);
// in its first season after signing an organisation stays; after a mid-season signing, through the next one too
const settled = (t, season) => !t.signed || season > t.signed.season + (t.signed.split ? 1 : 0);

// The season table of a region: points, then Challenger Cup runs (that is what separates the clubs without points).
function seasonTable(s, region) {
  const cup = new Map();
  for (const e of (s.uxMajors && s.uxMajors.events) || []) {
    if (e.kind !== 'challenger' || e.winter || e.season !== s.season || e.region !== region) continue;
    for (const x of e.standings || []) if (x.placement) cup.set(x.teamId, (cup.get(x.teamId) || 0) + 33 - x.placement);
  }
  const pts = s.ranking || {};
  return clubsOf(s, region).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0) || (cup.get(b.id) || 0) - (cup.get(a.id) || 0) || a.id - b.id);
}

// Club names of the data files that no club of the career carries (names never used here come first).
function spareNames(s, region) {
  const used = new Set(s.teams.map((t) => keyOf(t.name)));
  for (const o of ((s.u64.reserve || {}).orgs || {})[region] || []) used.add(keyOf(o.name)); // kept for the clubs that fold
  const old = new Set(s.teams.flatMap((t) => (t.formerNames || []).map((f) => keyOf(f.name))));
  const all = [];
  for (const file of [L.U64_FILE, L.DEFAULT_FILE, L.EXTRA_FILE]) {
    const r = require(file).regions.find((x) => x.id === region);
    for (const t of (r && r.teams) || []) if (!used.has(keyOf(t.name))) { used.add(keyOf(t.name)); all.push(t.name); }
  }
  return all.sort((a, b) => old.has(keyOf(a)) - old.has(keyOf(b)));
}

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.u64Market || !engine.u64Club) return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('u64-market: ' + what + ' failed: ' + e.stack); return undefined; } };
  const on = (s) => !!(s && s.u64 && s.u64.market !== false);
  const me = (s) => engine.teamById(s, s.userTeamId);
  const manager = (s) => s.mode !== 'player';
  const inbox = (s, type, title, body) => { s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type, title, link: 'inbox', body }); };
  const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : n);
  const news = (s, t, headline, body) => {
    const mine = me(s);
    if (mine && mine.region === t.region && typeof engine.pushNews === 'function') safe('news', () => engine.pushNews(s, () => 0.5, { category: 'transfer', teamId: t.id, data: { kind: 'u64-market' }, headline, body }));
  };

  // ---------- the warning, once, when the first split (its Opens and Challenger Cups) is over ----------
  function warn(s) {
    const t = me(s);
    if (!s || !s.u64 || !t || !manager(s) || s.u64.checked === s.season) return;
    const opens = (s.events || []).filter((e) => e.kind === 'open');
    const last = Math.max(...opens.map((e) => e.split));
    const early = opens.filter((e) => e.split < last);
    if (!early.length || !early.every((e) => e.stage === 'done')) return;
    const ids = new Set(early.map((e) => e.id));
    if (((s.uxMajors && s.uxMajors.events) || []).some((e) => e.kind === 'challenger' && e.season === s.season && e.region === t.region && ids.has(e.openId) && e.stage !== 'done')) return;
    s.u64.checked = s.season; // also with the market off: switched on later in the season, it can not warn with less than a split's notice
    if (!on(s) || t.orgless || s.sacked || !settled(t, s.season)) return;
    const place = seasonTable(s, t.region).findIndex((x) => x.id === t.id) + 1;
    if (place <= TOP && !(t.budget < 0)) return;
    s.u64.warned = s.season;
    inbox(s, 'board', 'Your organisation is reviewing its esports commitment', (t.budget < 0 ? 'The club is in debt.' : 'The club is ' + place + ' in the season table.') +
      ' If the season ends outside the Top ' + TOP + ' or in debt, the organisation leaves: you keep your players, the club name and a quarter of the money, and the club has no organisation.');
  }

  // ---------- the season change ----------
  // read before the game rolls the season over: tables, money and events are those of the season that ends
  function survey(s) {
    const regions = s.regions.map((r) => {
      const table = seasonTable(s, r.id);
      const out = table.map((t, i) => ({ t, i })).filter(({ t, i }) => !t.orgless && t.id !== s.userTeamId && settled(t, s.season) && (i >= TOP || t.budget < 0))
        .sort((a, b) => (b.t.budget < 0) - (a.t.budget < 0) || b.i - a.i).map(({ t }) => t.id);
      return { id: r.id, out, order: table.map((t) => t.id) };
    });
    const t = me(s);
    let user = null;
    if (t && manager(s) && !t.orgless && !s.sacked && s.u64.warned === s.season && settled(t, s.season)) {
      const place = seasonTable(s, t.region).findIndex((x) => x.id === t.id) + 1;
      if (place > TOP || t.budget < 0) user = { had: t.budget };
    }
    return { season: s.season, regions, user };
  }

  // what a club without organisation starts a season with: its own old figures, else the middle of its region's
  function baseFor(s, t) {
    const mid = (key) => { const v = clubsOf(s, t.region).map((x) => x[key]).filter((x) => x != null).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    const { SEASON_WAGES } = require('./u64-pool');
    return { start: t.u64Start != null ? t.u64Start : mid('u64Start') || SEASON_WAGES, grant: t.u64Grant != null ? t.u64Grant : mid('u64Grant') || SEASON_WAGES };
  }
  function leave(s, t) {
    const b = baseFor(s, t);
    t.orgless = true; delete t.signed; delete t.u64Deal; delete t.u64Top32;
    t.u64Start = b.start; t.u64Grant = b.grant; t.u64Covered = true; t.budget = b.start;
  }
  function userLeaves(s, had) {
    const t = me(s), before = t.budget, kept = Math.round(KEPT * Math.max(0, had));
    leave(s, t);
    t.budget += kept; t.wageBudget = 0;
    engine.u64Club.settle(s);
    if (engine.pushLedger) safe('ledger', () => engine.pushLedger(s, 'sponsor', t.budget - before, 'Your organisation leaves'));
    for (const o of (s.uxManager && s.uxManager.offers) || []) if (o.status === 'open') o.status = 'expired';
    inbox(s, 'info', 'Your organisation has left', t.name + ' have no organisation any more. You keep your players, your name and ' + money(kept) + ' of your money, on top of the season’s budget. ' +
      'Staff, facilities and hosting stop until a new organisation signs you: two Top 32 finishes in one season bring offers.');
    news(s, t, 'The organisation behind ' + t.name + ' leaves', t.name + ' will play on without an organisation.');
  }

  const identity = (t) => ({ name: t.name, abbrev: t.abbrev, logo: t.logo, colors: t.colors, colorHex: t.colorHex, custom: t.custom });
  function rename(s, t, to) {
    (t.formerNames = t.formerNames || []).push({ name: t.name, season: s.season - 1 });
    Object.assign(t, to);
  }
  function fresh(s, t, name) {
    const taken = new Set(s.teams.filter((x) => x !== t).map((x) => x.abbrev));
    const letters = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    let abbrev = letters.slice(0, 3) || 'CLB';
    for (let i = 3; taken.has(abbrev) && i < letters.length; i++) abbrev = letters.slice(0, 2) + letters[i];
    return { name, abbrev, logo: null, colors: engine.clubColors(name), colorHex: undefined, custom: undefined };
  }
  function buy(s, t, grant) {
    t.orgless = false; t.signed = { season: s.season, split: 0 }; delete t.u64Deal; delete t.u64Top32;
    t.budget = Math.max(0, t.budget) + Math.round(grant);
  }

  function roll(s, snap) {
    if (snap.user) userLeaves(s, snap.user.had);
    for (const r of snap.regions) safe(r.id, () => {
      const rand = rng(hash((s.startDate || '') + '|' + s.season + '|' + r.id + '|market'));
      const team = (id) => engine.teamById(s, id);
      const orgless = () => clubsOf(s, r.id).filter((t) => t.orgless).length;
      const need = Math.max(0, TARGET - orgless()), moves = 1 + Math.floor(rand() * 2);
      const out = r.out.map(team).filter((t) => t && !t.orgless).slice(0, Math.min(MAX_EXITS, Math.max(0, TARGET - orgless() + moves)));
      // buyers: the Orgless clubs that did best in the season (never yours)
      const buyers = r.order.map(team).filter((t) => t && t.orgless && t.id !== s.userTeamId && !out.includes(t));
      // a brand that moves leaves the region's Orgless count unchanged: still one when two or more leave a region that is short of them
      const spareExits = out.length > need ? out.length - need : out.length >= 2 ? 1 : 0;
      const moving = out.slice().sort((a, b) => (b.followers || 0) - (a.followers || 0)).slice(0, Math.min(moves, spareExits, buyers.length));
      for (const t of out) {
        const squad = t.playerIds.map((id) => engine.playerById(s, id)).filter((p) => p && !p.retired).sort((a, b) => b.rating - a.rating);
        leave(s, t);
        if (squad[0]) squad[0].transferListed = true; // a club that just lost its money sells
        if (!moving.includes(t)) news(s, t, t.name + ' lose their organisation', t.name + ' will play on without an organisation' + (squad[0] ? ', and ' + squad[0].name + ' is up for sale.' : '.'));
      }
      for (const a of moving) {
        const spare = spareNames(s, r.id);
        if (!spare.length) break;
        const x = buyers.shift(), brand = identity(a), was = x.name, grant = x.u64Grant != null ? x.u64Grant : baseFor(s, x).grant;
        rename(s, a, fresh(s, a, spare[Math.floor(rand() * Math.min(3, spare.length))]));
        rename(s, x, brand);
        buy(s, x, grant);
        const moved = Math.round((a.followers || 0) / 2); // half of the fans follow the brand
        a.followers = (a.followers || 0) - moved; x.followers = (x.followers || 0) + moved;
        news(s, x, brand.name + ' buy the spot of ' + was, brand.name + ' leave their old roster, now playing as ' + a.name + ', and take over ' + was + '.');
      }
      if (rand() < OUTSIDER && buyers.length && orgless() > TARGET - 4) {
        const spare = spareNames(s, r.id);
        if (!spare.length) return;
        const x = buyers.shift(), was = x.name, grant = baseFor(s, x).grant;
        rename(s, x, fresh(s, x, spare[Math.floor(rand() * Math.min(3, spare.length))]));
        buy(s, x, grant * OUTSIDER_MONEY);
        news(s, x, x.name + ' enter the scene', x.name + ', a new organisation, buy the roster of ' + was + '.');
      }
    });
  }

  const advance = engine.advance;
  if (typeof advance === 'function') engine.advance = function advanceWithMarket(s) { const r = advance.apply(this, arguments); safe('warning', () => warn(s)); return r; };
  const next = engine.startNextSeason;
  if (typeof next === 'function') engine.startNextSeason = function startNextSeasonWithMarket(s) {
    const prev = s && s.season;
    const snap = on(s) ? safe('survey', () => survey(s)) : null;
    const r = next.apply(this, arguments);
    if (snap && s.season !== prev) safe('roll', () => roll(s, snap));
    return r;
  };

  engine.u64Market = { warn, survey, roll, seasonTable, spareNames, TARGET };
  log('u64-market installed');
  return engine.u64Market;
}

module.exports = { install, seasonTable, spareNames, settled, TARGET, TOP, KEPT };
