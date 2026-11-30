'use strict';
// Sponsor contracts with clauses (FEATURES_PLAN.md section 3), manager careers with an organisation (not old Tier B). Up to three
// proposals before the season's first Open; sign at most one. The base is paid in three parts (signing, end of split 1, season end),
// each bonus clause pays once when met (together at most the base), a hard clause that fails ends the deal, and so does a scandal.
// Money already paid is never taken back. Paid on its own ledger lines, beside the game's follower-based sponsor income.
//   state.uxDeals = { v, season (proposals made for it), offers: { teamId, expires, list } | null, deal | null, past: [], off }
//   deal = { id, name, teamId, season, level, base, signed, paid, parts, status 'active'|'ended'|'done', reason, followers, audits,
//            replies: { 'YYYY-MM': n }, checked (last month judged), reminded, clauses: [{ t, hard, bonus, text, done, failed, now, ...target }] }
// state.uxDeals.off === true: no new proposals (a signed deal runs on).
const REF = 40000; // the weakest organisation's starting money in the real economy, when the career does not say
const SCALE = 35; // the game's other economy, as late-build.js does
const MULT = { entry: 1, mid: 2, high: 4, top: 8 }; // by board level (decided with the user)
const GOAL = { entry: 32, mid: 16, high: 8, top: 4 }; // Open placing a deal asks for (UNCONFIRMED)
const PARTS = [0.4, 0.3, 0.3];
const SCANDAL_REP = -5; // Y's own backlash line (ux-fx.js)
const REPLIES = 2;
const NAMES = ['Voltline Energy', 'Northpeak Hardware', 'Kickoff Gear', 'Orbit Telecom', 'Redshift Peripherals', 'Harbor Bank', 'Saltflat Apparel', 'Lumen Displays', 'Copperwire Audio', 'Tailwind Travel', 'Basecamp Chairs', 'Meridian Insurance'];

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const month = (d) => String(d).slice(0, 7);
const nextMonth = (m) => { const [y, n] = m.split('-').map(Number); return n === 12 ? (y + 1) + '-01' : y + '-' + String(n + 1).padStart(2, '0'); };
const dayBefore = (d) => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

// the three kinds of proposal. share = base as a share of the reference money (times the level); bonus shares add up to the base.
function terms(level, followers) {
  const g = GOAL[level], hard = Math.max(2, g / 2), grown = (pct) => Math.ceil(followers * (1 + pct / 100));
  const top = level === 'top' || level === 'high';
  const open = (place, count, share) => ({ t: 'open', place, count, share, text: (place === 1 ? 'Win ' + (count > 1 ? count + ' Opens' : 'an Open') : 'Top ' + place + ' at ' + (count > 1 ? count + ' Opens' : 'an Open')) });
  const fans = (pct, share) => ({ t: 'followers', target: grown(pct), share, text: 'Reach ' + grown(pct).toLocaleString('en-US') + ' club followers (+' + pct + '%)' });
  const show = (share) => ({ t: 'showmatch', share, text: 'Play a showmatch (hosted or an accepted invitation)' });
  const rep = (min) => ({ t: 'rep', min, hard: true, text: 'Keep Y reputation at ' + min + ' or better' });
  return [
    { id: 'safe', title: 'Safe', share: 0.05, clauses: [rep(-4), open(g, 1, 0.5), fans(1, 0.25), show(0.25)] },
    { id: 'balanced', title: 'Balanced', share: 0.075, clauses: [rep(-3), { t: 'replies', n: REPLIES, hard: true, text: 'Reply in Y threads at least ' + REPLIES + ' times every full month' }, open(g, 2, 0.4), fans(2, 0.3), show(0.3)] },
    { id: 'bold', title: 'Ambitious', share: 0.1, clauses: [rep(-2), { t: 'split', place: g, hard: true, text: 'Top ' + g + ' at an Open in split 1' }, open(hard, 1, 0.35),
      top ? { t: 'major', place: 8, share: 0.35, text: 'Top 8 at a Major' } : open(g, 3, 0.35), fans(4, 0.15), show(0.15)] }
  ];
}

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxDeals || typeof engine.advance !== 'function') return null;
  const safe = (what, fn) => { try { return fn(); } catch (e) { log('ux-deals: ' + what + ' failed: ' + e.stack); return undefined; } };
  const me = (s) => (s && s.userTeamId != null && s.teams ? engine.teamById(s, s.userTeamId) : null);
  const eligible = (s) => { const t = me(s); return !!t && s.mode !== 'player' && !t.orgless && t.tier !== 'B' && !t.nation && !s.sacked; };
  const data = (s) => s.uxDeals || (s.uxDeals = { v: 1, season: 0, offers: null, deal: null, past: [] });
  const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : n);
  const inbox = (s, title, body) => { s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, resolved: false, type: 'info', title, link: 'inbox', body }); };
  const reputation = (s) => ((((s.social || {}).ux || {}).fx || {}).rep) || 0;
  const audits = (s) => ((s.uxBetting || {}).audits) || 0;
  const opens = (s) => (s.events || []).filter((e) => e.kind === 'open');
  const place = (s, e) => ((e.standings || []).find((x) => x.teamId === s.userTeamId) || {}).placement || null;
  const placings = (s, kind, split) => (s.events || []).filter((e) => e.kind === kind && e.stage === 'done' && (split == null || e.split === split)).map((e) => place(s, e)).filter(Boolean);

  function level(s) {
    if (s.u64 && engine.u64Club) return engine.u64Club.level(s);
    const t = me(s), strength = (x) => { try { return engine.teamStrength(s, engine.autoLineup(s, x)); } catch (e) { return 0; } };
    const rank = s.teams.filter((x) => !x.nation && x.region === t.region && x.tier !== 'B').map((x) => ({ id: x.id, v: strength(x) })).sort((a, b) => b.v - a.v || a.id - b.id).findIndex((x) => x.id === t.id) + 1;
    return rank <= 8 ? 'top' : rank <= 16 ? 'high' : rank <= 24 ? 'mid' : 'entry';
  }
  function reference(s) {
    // the career's own grants are in real money in both economies, so the other one is scaled from the fixed figure
    if (typeof engine.realMoney === 'function' && !engine.realMoney(s)) return REF * SCALE;
    const t = me(s), grants = s.teams.filter((x) => !x.nation && x.region === t.region && x.u64Grant > 0).map((x) => x.u64Grant);
    return grants.length ? Math.min(...grants) : REF;
  }

  // ---------- proposals ----------
  function propose(s) {
    if (!eligible(s)) return;
    const d = data(s);
    if (d.off || d.season === s.season) return;
    const first = opens(s).map((e) => e.startDate).sort()[0];
    if (!first) return;
    d.season = s.season; d.offers = null;
    if (s.currentDate >= first) return; // an older save in mid-season: proposals come with the next one
    const t = me(s), rep = reputation(s);
    if (rep <= SCANDAL_REP) { inbox(s, 'No sponsor proposals this season', 'Sponsors are keeping their distance while Y is turning on the club.'); return; }
    const lv = level(s), ref = reference(s) * MULT[lv], taken = new Set();
    const list = terms(lv, t.followers || 0).filter((o) => o.id === 'safe' || rep > (o.id === 'balanced' ? -3 : -2)).map((o, i) => {
      let n = hash((s.startDate || '') + '|' + s.season + '|' + t.id + '|' + o.id) % NAMES.length;
      while (taken.has(n)) n = (n + 1) % NAMES.length;
      taken.add(n);
      const base = Math.round((ref * o.share) / 100) * 100;
      return { id: o.id, title: o.title, name: NAMES[n], base, parts: PARTS.map((p) => Math.round(base * p)),
        clauses: o.clauses.map(({ share, ...c }) => ({ ...c, bonus: share ? Math.round((base * share) / 100) * 100 : 0 })) };
    });
    d.offers = { teamId: t.id, season: s.season, level: lv, expires: dayBefore(first), list };
    inbox(s, 'Sponsor proposals: ' + list.length, list.map((o) => o.name + ' (' + o.title.toLowerCase() + '): ' + money(o.base) + ', up to ' + money(o.clauses.reduce((a, c) => a + c.bonus, 0)) + ' more in bonuses.').join('\n') +
      '\nOpen the Board card in the Office to sign one by ' + d.offers.expires + '. Signing none is fine.');
  }

  function pay(s, deal, amount, what) {
    if (!(amount > 0)) return;
    me(s).budget += amount; deal.paid += amount;
    if (engine.pushLedger) safe('ledger', () => engine.pushLedger(s, 'sponsor', amount, deal.name + ': ' + what));
  }
  function end(s, deal, reason) {
    deal.status = 'ended'; deal.reason = reason;
    inbox(s, deal.name + ' end the contract', reason + ' No further payments. What they have paid, ' + money(deal.paid) + ', stays with the club.');
  }

  function answer(s, a) {
    const d = data(s), o = d.offers;
    if (!o || !eligible(s) || o.teamId !== s.userTeamId || s.currentDate > o.expires) return { ok: false, error: 'There is no open sponsor proposal.' };
    if (a.a === 'decline') { d.offers = null; return { ok: true }; }
    const pick = a.a === 'sign' && o.list.find((x) => x.id === a.id);
    if (!pick) return { ok: false, error: 'That proposal is not available.' };
    d.offers = null;
    d.deal = { id: pick.id, title: pick.title, name: pick.name, teamId: s.userTeamId, season: s.season, level: o.level, base: pick.base, parts: pick.parts, signed: s.currentDate, paid: 0, partsPaid: 0, status: 'active',
      followers: me(s).followers || 0, audits: audits(s), replies: {}, checked: month(s.currentDate), reminded: '', clauses: pick.clauses.map((c) => ({ ...c, done: false, failed: false, now: '' })) };
    part(s, d.deal, 'signing payment');
    progress(s, d.deal);
    return { ok: true };
  }
  function part(s, deal, what) { pay(s, deal, deal.parts[deal.partsPaid] || 0, what); deal.partsPaid++; }

  // the short "where it stands" line of every clause
  function progress(s, deal) {
    const t = me(s);
    for (const c of deal.clauses) {
      if (c.t === 'rep') c.now = 'now ' + reputation(s);
      else if (c.t === 'replies') c.now = (deal.replies[month(s.currentDate)] || 0) + ' of ' + c.n + ' this month';
      else if (c.t === 'followers') c.now = 'now ' + Math.round(t.followers || 0).toLocaleString('en-US');
      else if (c.t === 'open') c.now = placings(s, 'open').filter((p) => p <= c.place).length + ' of ' + c.count;
      else if (c.t === 'major') { const p = placings(s, 'major'); c.now = p.length ? 'best ' + Math.min(...p) : 'not played'; }
      else if (c.t === 'split') { const p = placings(s, 'open', 1); c.now = p.length ? 'best ' + Math.min(...p) : 'not played'; }
      else if (c.t === 'showmatch') c.now = c.done ? 'played' : 'none yet';
    }
  }
  const met = (s, deal, c) => {
    if (c.t === 'followers') return (me(s).followers || 0) >= c.target;
    if (c.t === 'open') return placings(s, 'open').filter((p) => p <= c.place).length >= c.count;
    if (c.t === 'major') return placings(s, 'major').some((p) => p <= c.place);
    if (c.t === 'showmatch') return (((s.uxClub || {}).smatch) || []).some((x) => x.done && !x.cancelled && x.start >= deal.signed);
    return false;
  };

  // once a day (and at the season's end): scandal, hard clauses, bonuses, the second payment
  function check(s) {
    const d = s.uxDeals; if (!d) return;
    if (d.offers && (s.currentDate > d.offers.expires || d.offers.teamId !== s.userTeamId || !eligible(s))) d.offers = null;
    const deal = d.deal;
    if (!deal || deal.status !== 'active' || deal.season !== s.season) return;
    if (deal.teamId !== s.userTeamId) return void end(s, deal, 'You have left the club.');
    if (me(s).orgless) return void end(s, deal, 'Your organisation has left.');
    if (audits(s) > deal.audits) return void end(s, deal, 'RLCS Integrity has ruled against you, and the sponsor walks away.');
    if (reputation(s) <= SCANDAL_REP) return void end(s, deal, 'Y has turned on the club, and the sponsor walks away.');
    const now = month(s.currentDate);
    for (const c of deal.clauses) {
      if (c.t === 'rep' && reputation(s) < c.min) { c.failed = true; return void end(s, deal, 'Your Y reputation fell below ' + c.min + '.'); }
      if (c.t === 'replies') {
        // every month after the signing one counts once it is over
        for (let m = nextMonth(deal.checked); m < now; m = nextMonth(m)) {
          deal.checked = m;
          if ((deal.replies[m] || 0) < c.n) { c.failed = true; progress(s, deal); return void end(s, deal, 'Fewer than ' + c.n + ' replies in Y threads in ' + m + '.'); }
        }
        if (now > month(deal.signed) && Number(s.currentDate.slice(8)) >= 20 && deal.reminded !== now && (deal.replies[now] || 0) < c.n) {
          deal.reminded = now;
          inbox(s, deal.name + ': replies due this month', 'Reply in Y threads ' + c.n + ' times before the month ends (' + (deal.replies[now] || 0) + ' so far), or the contract ends.');
        }
      }
      if (c.t === 'split' && !c.done) {
        const first = opens(s).filter((e) => e.split === 1);
        if (first.length && first.every((e) => e.stage === 'done' && (!s.u64 || e.swOut))) {
          if (placings(s, 'open', 1).some((p) => p <= c.place)) c.done = true;
          else { c.failed = true; progress(s, deal); return void end(s, deal, 'No Top ' + c.place + ' at an Open in split 1.'); }
        }
      }
      if (!c.hard && !c.done && met(s, deal, c)) { c.done = true; pay(s, deal, c.bonus, 'bonus'); inbox(s, deal.name + ' bonus: ' + money(c.bonus), c.text + '.'); }
    }
    const first = opens(s).filter((e) => e.split === 1);
    if (deal.partsPaid === 1 && first.length && first.every((e) => e.stage === 'done')) part(s, deal, 'mid-season payment');
    progress(s, deal);
  }

  function close(s) {
    const d = s.uxDeals; if (!d) return;
    d.offers = null;
    const deal = d.deal; if (!deal) return;
    check(s);
    if (deal.status === 'active' && deal.teamId === s.userTeamId) {
      while (deal.partsPaid < deal.parts.length) part(s, deal, 'season payment');
      deal.status = 'done';
      inbox(s, deal.name + ': contract complete', 'The season is over. They paid ' + money(deal.paid) + ' in total; ' + deal.clauses.filter((c) => !c.hard && c.done).length + ' of ' + deal.clauses.filter((c) => !c.hard).length + ' bonus clauses were met.');
    }
    d.past.push({ season: deal.season, name: deal.name, id: deal.id, status: deal.status, paid: deal.paid });
    d.past.splice(0, d.past.length - 20);
    d.deal = null;
  }

  const advance = engine.advance;
  engine.advance = function advanceWithDeals(s) { const r = advance.apply(this, arguments); safe('proposals', () => propose(s)); safe('check', () => check(s)); return r; };
  const next = engine.startNextSeason;
  if (typeof next === 'function') engine.startNextSeason = function startNextSeasonWithDeals(s) {
    safe('season end', () => close(s));
    const prev = s && s.season;
    const r = next.apply(this, arguments);
    if (s && s.season !== prev) safe('proposals', () => propose(s));
    return r;
  };
  const generate = engine.generateLeague;
  if (typeof generate === 'function') engine.generateLeague = function generateLeagueWithDeals() { const s = generate.apply(this, arguments); safe('proposals', () => propose(s)); return s; };
  const placeBet = engine.placeBet;
  if (typeof placeBet === 'function') engine.placeBet = function placeBetOrDeal(s, kind) {
    if (typeof kind === 'string' && kind.indexOf('uxd:') === 0) return safe('answer', () => answer(s, JSON.parse(kind.slice(4)))) || { ok: false, error: 'That could not be done.' };
    return placeBet.apply(this, arguments);
  };
  // replies in Y threads (the thread actions travel through postTweet, ux-thread.js)
  const tweet = engine.postTweet;
  if (typeof tweet === 'function') engine.postTweet = function postTweetWithDeals(s, text) {
    const r = tweet.apply(this, arguments);
    safe('reply', () => {
      const deal = s && s.uxDeals && s.uxDeals.deal;
      if (!deal || deal.status !== 'active' || !r || r.ok === false || typeof text !== 'string' || text.indexOf('\u0001uxy:') !== 0) return;
      const a = JSON.parse(text.slice(5)).a;
      if (a !== 'reply' && a !== 'quote') return;
      deal.replies[month(s.currentDate)] = (deal.replies[month(s.currentDate)] || 0) + 1;
      progress(s, deal);
    });
    return r;
  };

  // the Modifier overview's switch: off drops open proposals; on again before the first Open brings this season's back
  function setOn(s, on) {
    const d = data(s);
    d.off = !on;
    if (!on) { d.offers = null; return; }
    if (!d.deal && d.season === s.season) d.season = 0;
    propose(s);
  }

  engine.uxDeals = { propose, check, close, answer, level, reference, setOn };
  log('ux-deals installed');
  return engine.uxDeals;
}

module.exports = { install, terms, MULT, GOAL, PARTS, SCANDAL_REP };
