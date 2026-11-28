'use strict';
// Player Career: betting and content creators as in a manager career, paid from the player's own wallet. The manager rules
// work on the club budget and wage budget, so for the length of one call those are swapped for the wallet figures and the
// difference is moved back. Not on your own club: no bet on a match or event your club is in.

// weekly followers a signed creator brings the player, as a share of the creator's own following. UNCONFIRMED placeholder
const CREATOR_FOLLOW = 0.002;
const MONDAY = (date) => new Date(date + 'T12:00:00Z').getUTCDay() === 1;
const nextDay = (date) => new Date(Date.parse(date + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);

// engine: the final engine; apiFor(state): the engine the state plays on (the game's own, or the mod's), with ux-bets on it
function install(engine, apiFor, log = () => {}) {
  const isPlayer = (s) => !!s && s.mode === 'player' && Array.isArray(s.teams);
  const club = (s) => engine.teamById(s, s.userTeamId);
  const wallet = (s) => (s.wallet && Number.isFinite(s.wallet.balance) ? s.wallet : (s.wallet = { balance: 0 }));
  const safe = (what, fn) => { try { fn(); } catch (e) { log('player extras: ' + what + ' failed: ' + e.stack); } };

  // ---------- betting ----------
  // winnings the book paid into the club budget move to the wallet; the club's ledger keeps no trace of the player's bets
  function collect(s) {
    const t = club(s);
    for (const b of (s.bets || []).concat(s.uxBets || [])) {
      if (!b.settled || b.paid) continue;
      b.paid = true;
      if (t && b.returned) { t.budget -= b.returned; wallet(s).balance += b.returned; }
    }
    if (s.ledger) s.ledger = s.ledger.filter((x) => !/^bet/.test(x.kind));
  }
  // the player's own matches: the club's, and any 1v1 / 2v2 side the player is in
  const inSide = (s, id) => id === s.userTeamId || ((engine.teamById(s, id) || {}).playerIds || []).includes(s.userPlayerId);
  function ownMatch(s, ref) {
    const f = engine.fixtureById(s, ref);
    return !!f && (inSide(s, f.homeId) || inSide(s, f.awayId));
  }
  function ownEvent(s, ref) {
    const e = (s.events || []).find((x) => x.id === ref);
    if (!e) return false;
    const ids = (e.field || []).concat((e.standings || []).map((x) => x.teamId));
    const region = (club(s) || {}).region;
    // no field yet: the club may still get in, if it is its region's event or an international one
    return ids.length ? ids.includes(s.userTeamId) : !e.regionId || e.regionId === region || !!e.international;
  }
  const ownCard = (s, c) => (c.kind === 'match' ? ownMatch(s, c.ref) : c.kind === 'event' && ownEvent(s, c.ref));
  function refsOf(kind, ref) {
    if (kind === 'event') return { events: [Number(ref)], matches: [] };
    const pairs = /^mp[q]?:/.test(kind) ? kind.slice(kind.indexOf(':') + 1).split(',').map((x) => Number(x.split('.')[0])) : [];
    return { events: [], matches: pairs.length ? pairs : [Number(ref)] };
  }
  function bet(s, kind, args, self) {
    const api = apiFor(s), t = club(s);
    if (!t) return { ok: false, error: 'You have no club.' };
    if (kind !== 'mkh') {
      const r = refsOf(kind, args[2]);
      if (r.events.some((id) => ownEvent(s, id)) || r.matches.some((id) => ownMatch(s, id))) return { ok: false, error: 'You can not bet on your own club.' };
    }
    api.betBook(s); collect(s); // settle first: a payout must not land while the budget is swapped
    const own = t.budget, money = wallet(s).balance;
    t.budget = money;
    try { return api.placeBet.apply(self, args); } finally {
      wallet(s).balance = t.budget; t.budget = own;
      if (s.ledger) s.ledger = s.ledger.filter((x) => !/^bet/.test(x.kind));
    }
  }
  const placeBet = engine.placeBet;
  engine.placeBet = function playerBet(s, kind) {
    if (!isPlayer(s) || typeof kind !== 'string') return placeBet.apply(this, arguments);
    if (kind.indexOf('uxc:') === 0) {
      // of the mod's own commands only the inbox one is a player's; the rest are the manager's
      return kind.indexOf('uxc:{"a":"inboxonly"') === 0 ? placeBet.apply(this, arguments) : { ok: false, error: 'That is the manager\'s job.' };
    }
    return bet(s, kind, arguments, this);
  };
  const betBook = engine.betBook;
  if (typeof betBook === 'function') engine.betBook = function playerBook(s) {
    if (!isPlayer(s) || !club(s)) return betBook.apply(this, arguments);
    const api = apiFor(s), t = club(s);
    api.betBook(s); collect(s);
    const own = t.budget;
    t.budget = wallet(s).balance;
    try {
      const book = api.betBook(s);
      return { ...book, cards: (book.cards || []).filter((c) => !ownCard(s, c)) };
    } finally { t.budget = own; }
  };

  // ---------- content creators ----------
  // what the player can still promise a week: a week's worth of salary, less the creators already signed
  const creatorRoom = (s) => Math.max(0, Math.floor((engine.drillShop(s).salary || 0) * 12 / 52) - engine.creatorWageBill(s));
  engine.playerCreatorRoom = creatorRoom;
  for (const name of ['dmOffer', 'dmAccept']) {
    const fn = engine[name];
    if (typeof fn !== 'function') continue;
    engine[name] = function playerCreators(s) {
      const t = isPlayer(s) && club(s);
      if (!t) return fn.apply(this, arguments);
      const own = t.wageBudget;
      t.wageBudget = engine.wageBill(s).total + creatorRoom(s);
      try { return fn.apply(this, arguments); } finally {
        t.wageBudget = own;
        if (engine.signedCreators(s).length && !s.playerCreatorPaid) s.playerCreatorPaid = s.currentDate;
      }
    };
  }
  // the first message is the player's own, not a club's
  const openDm = engine.openDm;
  if (typeof openDm === 'function') engine.openDm = function playerHello(s, id) {
    const out = openDm.apply(this, arguments);
    const dm = out && out.ok && isPlayer(s) && engine.dmFor(s, Number(id));
    if (dm && dm.msgs[0]) dm.msgs[0].text = 'Hey! I would love to work with you. Any interest in talking?';
    return out;
  };
  // every Monday: the creators are paid from the wallet; whoever can not be paid leaves, the dearest first
  function week(s) {
    const me = engine.playerById(s, s.userPlayerId);
    const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : n);
    while (engine.creatorWageBill(s) > wallet(s).balance) {
      const gone = engine.signedCreators(s).slice().sort((a, b) => b.wage - a.wage)[0];
      const name = (engine.creatorById(gone.id) || {}).name || '';
      engine.releaseCreator(s, gone.id);
      s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'news', title: name + ' has left', link: 'inbox',
        body: 'You could not cover ' + money(gone.wage) + ' this week, so ' + name + ' has stopped making content for you.' });
    }
    wallet(s).balance -= engine.creatorWageBill(s);
    const reach = engine.signedCreators(s).reduce((a, c) => a + ((engine.creatorById(c.id) || {}).followers || 0), 0);
    if (me && reach) me.followers = (me.followers || 0) + Math.round(reach * CREATOR_FOLLOW);
  }
  function payCreators(s) {
    if (!engine.signedCreators(s).length) { delete s.playerCreatorPaid; return; }
    for (let d = nextDay(s.playerCreatorPaid || s.currentDate); d <= s.currentDate; d = nextDay(d)) if (MONDAY(d)) week(s);
    s.playerCreatorPaid = s.currentDate;
  }
  for (const name of ['advance', 'startNextSeason']) {
    const fn = engine[name];
    engine[name] = function playerExtrasDay(s) {
      const out = fn.apply(this, arguments);
      if (isPlayer(s)) { safe('bets', () => { apiFor(s).betBook(s); collect(s); }); safe('creators', () => payCreators(s)); }
      return out;
    };
  }

  // ---------- the game's main process refuses these calls for a player: let exactly its next check pass ----------
  let pass = false;
  const isPlayerCareer = engine.isPlayerCareer;
  engine.isPlayerCareer = function (s) {
    if (pass) { pass = false; return false; }
    return isPlayerCareer.apply(this, arguments);
  };
  engine.openToPlayer = function (handler) {
    return function openedToPlayer(event, arg) {
      // new-career screen: Normal or Extended. There is no career yet, so the game's handler is not asked.
      const kind = arg && typeof arg.kind === 'string' ? arg.kind : '';
      if (kind.indexOf('uxc:{"a":"newmode"') === 0) { engine.playerExtended = kind.indexOf('"ext":1') > 0; return { ok: true }; }
      pass = true;
      try { return handler.apply(this, arguments); } finally { pass = false; }
    };
  };
  return engine;
}

// the channels of the main process that open to a player
const CHANNELS = ['place-bet', 'creator-message', 'creator-offer', 'creator-accept', 'creator-release'];

module.exports = { install, CHANNELS, CREATOR_FOLLOW };
