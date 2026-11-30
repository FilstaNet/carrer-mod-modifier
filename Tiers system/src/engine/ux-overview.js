'use strict';
// Modifier overview and settings (FEATURES_PLAN.md section 4): what every Modifier system is doing in this career, what a locked one
// still needs, and the career switches that are safe to flip while playing. Reads other modules' state; writes only the switches:
//   state.u64.market === false (organisation market) · state.uxDeals.off (sponsor contracts) · state.uxOff.betting (betting)
// Channel: placeBet 'uxo:{"a":"status"}' answers result.modOverview (not saved); 'uxo:{"a":"set","id":...,"on":...}' flips a switch.
const academy = require('./academy');

const MODE_NAMES = { relaxed: 'Relaxed', standard: 'Standard', ruthless: 'Ruthless' };

function install(engine, opts = {}) {
  const log = opts.log || (() => {});
  if (!engine || engine.uxOverview || typeof engine.placeBet !== 'function') return null;
  const num = (n) => Math.round(n || 0).toLocaleString('en-US');
  const money = (n) => (engine.fmtMoney ? engine.fmtMoney(n) : num(n));
  const bettingOff = (s) => !!(s && s.uxOff && s.uxOff.betting);

  const row = (id, name, state, detail, on) => ({ id, name, state, detail, ...(on === undefined ? {} : { switchOn: !!on }) });

  function status(s) {
    const t = engine.teamById(s, s.userTeamId) || {};
    const player = s.mode === 'player', u64 = !!s.u64, plain = player && !s.tierB && !u64, tierB = t.tier === 'B', orgless = !!t.orgless && !player;
    const groups = [], group = (title, rows) => { const list = rows.filter(Boolean); if (list.length) groups.push({ title, rows: list }); };
    const late = engine.uxLate, wins = (s.late && s.late.wins) || { major: 0, open: 0 };
    const unlocked = !!(late && !player && late.active(s));
    const frozen = orgless ? 'while your club has no organisation' : tierB ? 'while your club is in Tier B' : s.sacked ? 'after a dismissal' : null;

    // ---------- the world ----------
    const warned = u64 && s.u64.warned === s.season && s.u64.market !== false && !t.orgless;
    group('World', [
      u64 ? row('u64', '64 clubs per region', 'on', 'Play-In, Swiss, Open, Challenger Cups and the Winter Cup.') : !plain && row('tiers', 'Tier A and Tier B', 'on', 'The two-league system of this older save.'),
      !plain && row('majors', 'Kick-Off Weekend and Esports World Cup', 'on', 'Two extra international events each season.'),
      u64 && row('market', 'Organisation Market', s.u64.market === false ? 'off' : 'on',
        s.u64.market === false ? 'Off: nobody loses or buys an organisation, and Orgless clubs get offers at the season start only.'
          : warned ? 'Your organisation is reviewing its commitment: finish the season in the Top 48 and out of debt.' : 'Organisations leave, move and arrive at each season change.', s.u64.market !== false),
      ((s.customTournaments || {}).defs || []).length > 0 && row('custom', 'Custom tournaments', 'on', s.customTournaments.defs.length + ' from this career’s world.')
    ]);

    // ---------- your club ----------
    if (!player) {
      const deals = s.uxDeals || {}, d = deals.deal;
      const signing = t.u64Top32 && t.u64Top32.season === s.season ? t.u64Top32.n : 0;
      const host = engine.uxClubLimits || {};
      const canHost = !orgless && !tierB && (t.followers || 0) >= host.followers && t.budget >= host.budget;
      const academyRow = () => {
        if (orgless) return row('academy', 'Academy', 'locked', 'Not available while your club has no organisation.');
        const st = academy.status(s), a = s.academy || {};
        if (st === 'hidden') {
          return row('academy', 'Academy', 'locked', a.from != null && s.season < a.from ? 'Earned: it opens in season ' + a.from + '.' : 'Opens the season after a Major Top 8, your second Major Top 12, or reaching Worlds.');
        }
        if (st === 'closed') return row('academy', 'Academy', 'ready', 'Open to buy for ' + money(academy.price(s)) + ' (eligible until season ' + a.until + ').');
        return row('academy', 'Academy', 'on', st === 'training' ? 'A session is running.' : 'Bought for this season (eligible until season ' + a.until + ').');
      };
      const arena = (id, name, need) => {
        if (!unlocked) return row(id, name, 'locked', 'Needs the facility tree, then Arena level ' + need + '.');
        const lv = late.build.level(s, 'arena');
        return row(id, name, lv >= need ? 'on' : 'locked', lv >= need ? 'Open in Club → Hosting.' : 'Arena level ' + need + ' (now ' + lv + ').');
      };
      let offers = null;
      if (late) { const r = engine.placeBet(s, 'uxm:{"a":"status"}', 0, 0, 0); if (r && r.need != null) offers = r; }
      group('Your club', [
        u64 && row('org', 'Organisation', orgless ? 'locked' : 'on', orgless ? 'Orgless. Top 32 finishes this season: ' + Math.min(signing, 2) + ' of 2 for sponsor offers.' : 'Your club has an organisation.'),
        !tierB && row('deals', 'Sponsor contracts', deals.off ? 'off' : orgless ? 'locked' : 'on',
          deals.off ? (d && d.status === 'active' ? 'No new proposals. The contract with ' + d.name + ' runs on.' : 'Off: no new proposals.')
            : orgless ? 'Needs an organisation.' : d && d.status === 'active' ? 'Signed with ' + d.name + ': ' + money(d.paid) + ' paid so far.'
              : deals.offers ? deals.offers.list.length + ' proposals waiting on the Office’s Board card.' : 'Proposals arrive before each season’s first Open.', !deals.off),
        row('invitationals', 'Invitationals', canHost ? 'ready' : 'locked', canHost ? 'You can host one in Club → Events.'
          : orgless || tierB ? 'Needs a Tier A club with an organisation.' : 'Needs ' + num(host.followers) + ' followers (now ' + num(t.followers) + ') and ' + money(host.budget) + ' (now ' + money(t.budget) + ').'),
        row('club', 'Showmatches, showdowns, scrims, squad synergy', 'on', orgless ? 'Hosting is closed while your club has no organisation; scrims and synergy run.' : 'In the Club tab and on the Home screen.'),
        academyRow(),
        late && row('facilities', 'Facility tree', unlocked ? 'on' : 'locked', unlocked ? 'Open in Club → Facilities.'
          : s.late && s.late.unlocked ? 'Frozen ' + (frozen || 'for now') + '.' : 'Majors won ' + Math.min(wins.major, late.REQ.major) + '/' + late.REQ.major + ', Opens won ' + Math.min(wins.open, late.REQ.open) + '/' + late.REQ.open + (frozen ? ' (not counted ' + frozen + ')' : '') + '.'),
        late && arena('circuit', 'Own cup circuit', 2),
        late && arena('bids', 'Bids to host official events', 3),
        late && row('legacy', 'Legacy', unlocked ? 'on' : 'locked', unlocked ? 'Hall of Fame, records and rivals in Club → Legacy.' : 'Starts with the facility tree.'),
        offers && row('jobs', 'Job offers', orgless || tierB ? 'locked' : offers.reputation >= offers.need ? 'on' : 'locked',
          orgless || tierB ? 'None ' + frozen + '.' : 'Your manager reputation: ' + offers.reputation + ' of ' + offers.need + ' needed.')
      ]);
    } else if (!plain) {
      group('Your career', [row('player', 'Chats, relationships, duos, region moves, creators', 'on', 'In the game’s Chat window and on the Home screen.')]);
    }

    // ---------- history, ceremonies, social ----------
    const seasons = ((s.uxAlmanac || {}).seasons || []).length;
    group('History and ceremonies', [
      row('almanac', 'Season Almanac', 'on', seasons + (seasons === 1 ? ' finished season' : ' finished seasons') + ' recorded. Open it from Season history.'),
      row('ceremonies', 'Awards Night, Season Recap, live standings, bracket path, trophy cabinet', 'on', 'The Animations switch below stills them.')
    ]);
    const frozenUntil = s.uxBetting && s.uxBetting.freezeUntil && s.uxBetting.freezeUntil >= s.currentDate ? s.uxBetting.freezeUntil : null;
    group('Social and money', [
      row('y', 'Y threads, voices and reputation', 'on', 'In the Socials tab.'),
      row('betting', 'Betting', bettingOff(s) ? 'off' : frozenUntil ? 'locked' : 'on', bettingOff(s) ? 'Off: no new bets. Open bets still settle.' : frozenUntil ? 'Frozen by RLCS Integrity until ' + frozenUntil + '.' : 'Markets on the match cards.', !bettingOff(s))
    ]);

    const modes = [['Career', player ? (plain ? 'Player, Normal' : 'Player, Extended') : u64 ? 'Manager, 64 clubs per region' : 'Manager, Tier A and Tier B'], ['Series length', String(s.seriesLength || '')]];
    if (!player && s.late) modes.push(['Facility costs', (MODE_NAMES[s.late.mode] || 'Standard') + (s.late.modeChosen ? ' (locked)' : ' (chosen at the first build)')]);
    return { modes, groups };
  }

  function set(s, id, on) {
    if (id === 'market') { if (!s.u64) return { ok: false, error: 'This career has no Organisation Market.' }; s.u64.market = !!on; return { ok: true }; }
    if (id === 'deals') { if (!engine.uxDeals || s.mode === 'player') return { ok: false, error: 'This career has no sponsor contracts.' }; engine.uxDeals.setOn(s, !!on); return { ok: true }; }
    if (id === 'betting') { s.uxOff = Object.assign({}, s.uxOff, { betting: !on }); return { ok: true }; }
    return { ok: false, error: 'Unknown switch.' };
  }

  const isBet = (kind) => kind === 'match' || kind === 'event' || kind === 'mk' || (typeof kind === 'string' && (kind.indexOf('mk:') === 0 || kind.indexOf('mp:') === 0));
  const placeBet = engine.placeBet;
  engine.placeBet = function placeBetOrOverview(s, kind) {
    if (typeof kind === 'string' && kind.indexOf('uxo:') === 0) {
      try {
        const a = JSON.parse(kind.slice(4));
        if (a.a === 'status') return { ok: false, readOnly: true, modOverview: status(s) };
        return a.a === 'set' ? set(s, a.id, a.on) : { ok: false, error: 'Unknown action.' };
      } catch (e) { log('ux-overview: ' + e.stack); return { ok: false, error: 'That could not be done.' }; }
    }
    if (bettingOff(s) && isBet(kind)) return { ok: false, error: 'Betting is switched off for this career. The Modifier window in the career menu turns it back on.' };
    return placeBet.apply(this, arguments);
  };
  const betBook = engine.betBook;
  if (typeof betBook === 'function') engine.betBook = function betBookOrNone(s) {
    const book = betBook.apply(this, arguments);
    return bettingOff(s) && book ? { ...book, cards: [], off: true } : book;
  };

  engine.uxOverview = { status, set };
  log('ux-overview installed');
  return engine.uxOverview;
}

module.exports = { install };
