// Season Almanac window (FEATURES_PLAN.md section 2), opened by a button at the top of Season history. Five views: Season, Region,
// Clubs, Players, Records. Finished seasons come from state.uxAlmanac (engine/ux-almanac.js, injected as window.__almanacRules);
// the season in progress, and any season not written down yet, are read through the game's own getSeasonHistory.
// Drawn in the "Broadcast" look (ux-broadcast-ui.js).
(function () {
  'use strict';
  if (window.__almanac) return;
  const R = window.__almanacRules;
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const money = (n) => (typeof fmtMoney === 'function' ? fmtMoney(n) : n);
  const KIND = { worlds: 'World Championship', major: 'Major', ewc: 'Esports World Cup', kickoff: 'Kick-Off Weekend', lcq: 'Last Chance Qualifier', open: 'Open', challenger: 'Challenger Cup', winter: 'Winter Cup', custom: 'Custom event', open1v1: '1v1 Open', open2v2: '2v2 Open', finals1v1: '1v1 World title', finals2v2: '2v2 World title' };
  const STAT = { goals: 'Goals', assists: 'Assists', saves: 'Saves', mvps: 'MVPs' };
  const VIEWS = [['season', 'Season'], ['region', 'Region'], ['clubs', 'Clubs'], ['players', 'Players'], ['records', 'Records']];
  const BIG = ['worlds', 'major', 'ewc', 'open'];
  const SIDE = /\dv\d$/; // 1v1 / 2v2 side events
  const TROPHY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M16 6h3a3 3 0 0 1-3 4M8 6H5a3 3 0 0 0 3 4M12 13v4M8 20h8"/></svg>';

  // ---------- pieces (pure: data in, HTML out) ----------
  const none = (text) => '<p class="alm-none">' + h(T(text || 'Nothing yet.')) + '</p>';
  // a column is its heading, or [heading, class]: 'num' right-aligned, 'ev' an event name
  const table = (heads, rows, empty) => {
    if (!rows.length) return none(empty);
    const cols = heads.map((x) => (Array.isArray(x) ? x : [x, '']));
    const cls = (i) => (cols[i][1] ? ' class="' + cols[i][1] + '"' : '');
    return '<table class="alm-tbl"><thead><tr>' + cols.map(([n], i) => '<th scope="col"' + cls(i) + '>' + (n ? h(T(n)) : '') + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map((r) => '<tr>' + r.map((x, i) => '<td' + cls(i) + '>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  };
  const card = (title, body, extra) => '<section class="bc-card' + (extra && extra.cls ? ' ' + extra.cls : '') + '">' + (title ? '<div class="alm-cardhead"><h3>' + h(title) + '</h3>' + (extra && extra.code ? '<span class="alm-code">' + h(extra.code) + '</span>' : '') + '</div>' : '') + body + '</section>';
  // a card whose title is a small label, for a single fact or a short list
  const fact = (label, body) => '<section class="bc-card alm-pad"><span class="bc-caps">' + h(label) + '</span>' + body + '</section>';
  const link = (view, id, text) => '<button type="button" class="alm-link" data-alm="go" data-view="' + view + '" data-id="' + h(id) + '">' + h(text) + '</button>';
  const club = (c) => (c && c.id != null ? link('clubs', c.id, c.name) : h(c ? c.name : ''));
  const won = (name) => '<span class="alm-champ"><i>' + TROPHY + '</i>' + name + '</span>';
  // a 1v1 / 2v2 winner is not a club: plain text
  const champion = (e) => won(SIDE.test(e.k) ? '<span>' + h(e.champ.name) + '</span>' : club(e.champ));
  const player = (id, name) => link('players', id, name);
  const code = (id) => String(id || '').toUpperCase();
  // inside a region's own card "EU Winter Cup" is just "Winter Cup"
  const short = (e, id) => (id && String(e.name).toUpperCase().startsWith(code(id) + ' ') ? e.name.slice(code(id).length + 1) : e.name);
  const select = (what, options, value) => { const label = T(what === 'season' ? 'Season' : 'Region');
    return '<label class="alm-field"><span class="bc-caps">' + h(label) + '</span><select class="alm-sel" data-alm-sel="' + what + '">' + options.map(([v, n]) => '<option value="' + h(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + h(n) + '</option>').join('') + '</select></label>'; };
  const champions = (list, region) => table([['Event', 'ev'], 'Champion', ['Runner-up', 'dim']], list.map((e) => [h(short(e, region)), champion(e), h(e.second || '')]), 'No event finished yet.');
  const picked = (d, st) => d.records.find((r) => r.season === st.season) || d.records[d.records.length - 1];

  function awards(d, season) {
    const rows = [];
    const poty = d.poty.find((x) => x.season === season);
    if (poty) rows.push([h(T('Player of the Year')), player(poty.playerId, poty.name), h(poty.teamName)]);
    for (const n of d.nights.filter((x) => x.season === season && x.status === 'done')) for (const a of n.awards || []) {
      const w = a.kind === 'team' ? null : (a.nominees || [])[a.winner];
      if (w && a.id !== 'poty') rows.push([h(T(d.awardName(a.id))), w.playerId != null ? player(w.playerId, w.name) : h(w.name), h(w.club || '')]);
    }
    return table([['Award', 'ev'], 'Winner', ['Club', 'dim']], rows, season === d.now ? 'No awards yet. They are handed out at Awards Night when the season ends.' : 'No awards this season.');
  }
  function seasonView(d, st) {
    const rec = picked(d, st);
    const regions = Object.keys(rec.regions).sort((a, b) => (b === rec.userRegion) - (a === rec.userRegion)).filter((id) => rec.events.some((e) => e.r === id));
    const fresh = R.bestSeasons(d.records.filter((r) => r.season <= rec.season)).fresh[rec.season] || [];
    const world = rec.events.filter((e) => !e.r), main = world.filter((e) => !SIDE.test(e.k));
    const top = main.find((e) => e.k === 'worlds') || main[main.length - 1]; // the headline: the World Championship, else the latest
    const rest = world.filter((e) => e !== top);
    const hero = !top ? '' : '<div class="alm-hero"><span class="bc-caps">' + h(T('World stage') + ' · ' + top.name) + '</span>' + champion(top) + (top.second ? '<span class="bc-dim">' + h(T('beat {club}', { club: top.second })) + '</span>' : '') + '</div>';
    const leaders = '<div class="alm-leaders">' + R.STATS.map((k) => { const x = (rec.scorers[k] || [])[0];
      return '<div><span class="bc-caps">' + h(T(STAT[k])) + (fresh.includes(k) ? ' <em>' + h(T('new record')) + '</em>' : '') + '</span><span class="alm-big">' + (x ? h(x[3]) : '–') + '</span>' + (x ? '<span class="alm-who">' + player(x[0], x[1]) + '</span><span class="alm-small">' + h(x[2]) + '</span>' : '') + '</div>'; }).join('') + '</div>';
    return '<div class="alm-top">' + select('season', d.records.map((r) => [r.season, T('Season {n}', { n: r.season }) + (r.season === d.now ? ' · ' + T('in progress') : '')]).reverse(), rec.season) + hero + '</div>' +
      (rest.length ? card(T('World stage'), champions(rest)) : '') +
      '<div class="alm-grid3">' + regions.map((id) => card(rec.regions[id], champions(rec.events.filter((e) => e.r === id), id), { code: code(id) })).join('') +
      card(T('Season leaders'), leaders, { cls: 'alm-span2' }) + '</div>' +
      card(T('Awards'), awards(d, rec.season), { cls: 'alm-pad' }) +
      card(T('Biggest transfers'), table(['Player', ['From', 'dim'], 'To', ['Fee', 'num']], (rec.moves || []).map((m) => [h(m[0]), h(m[1]), h(m[2]), h(money(m[3]))]), 'No transfer fee noted this season.'), { cls: 'alm-pad' });
  }
  const points = (rows) => {
    if (!rows.length) return none('Points for this region appear here as events finish.');
    const max = rows[0][2] || 1;
    return table([['#', 'rank'], 'Club', ['', 'share'], ['Pts', 'num strong']], rows.map((x, i) => [String(i + 1), club({ id: x[0], name: x[1] }), '<div class="alm-track" aria-hidden="true"><div style="width:' + Math.round((x[2] / max) * 100) + '%"></div></div>', h(x[2])]));
  };
  function regionView(d, st) {
    const all = {}; for (const r of d.records) Object.assign(all, r.regions);
    const id = all[st.region] ? st.region : d.records[d.records.length - 1].userRegion;
    const streak = R.streaks(d.records)[id], last = R.lastWorldTitle(d.records)[id];
    return select('region', Object.entries(all), id) + '<div class="alm-grid2">' +
      fact(T('Longest run of Opens'), streak ? '<div class="alm-line">' + won(club(streak)) + '<span class="bc-dim">' + h(T('{n} in a row', { n: streak.n })) + '</span></div>' : none('Nothing yet.')) +
      fact(T('Last Major or Worlds winner'), last ? '<div class="alm-line">' + won(club(last)) + '<span class="bc-dim">' + h(last.event + ', ' + T('Season {n}', { n: last.season })) + '</span></div>' : none('None so far.')) +
      d.records.slice().reverse().map((r) => { const name = T('Season {n}', { n: r.season }) + (r.season === d.now ? ' · ' + T('so far') : '');
        return card(name, champions(r.events.filter((e) => e.r === id), id)) + card(T('Points table') + (d.records.length > 1 ? ' · ' + T('Season {n}', { n: r.season }) : ''), points(((r.tables || {})[id] || []).slice(0, 8))); }).join('') + '</div>';
  }
  // every club or player with a title: by all titles, then Opens
  function ranking(d, st, kind) {
    const list = (kind === 'clubs' ? R.clubs : R.people)(d.records).slice().sort((a, b) => b.wins.length - a.wins.length || (b.n.open || 0) - (a.n.open || 0) || String(a.name).localeCompare(String(b.name)));
    const clubsList = kind === 'clubs';
    const rows = list.map((x, i) => [String(i + 1), link(kind, x.id, x.name) + (!clubsList && x.id === d.you ? '<span class="alm-you">' + h(T('You')) + '</span>' : '')]
      .concat(clubsList ? [h(code(x.region))] : [], BIG.map((k) => (x.n[k] ? '<b>' + h(x.n[k]) + '</b>' : '<span class="bc-dim">–</span>')), '<span class="alm-pill">' + h(x.wins.length) + '</span>'));
    return '<p class="alm-none">' + h(T(clubsList ? 'Every club with at least one title. Sorted by total titles, then Opens.' : 'Every player with at least one title. Your own row is marked.')) + '</p>' +
      card('', table([['#', 'rank'], clubsList ? 'Club' : 'Player'].concat(clubsList ? [['Region', 'dim']] : [], [['Worlds', 'num'], ['Majors', 'num'], ['EWC', 'num'], ['Opens', 'num'], ['All titles', 'num']]), rows, 'No title won yet.'), { cls: 'alm-flush' });
  }
  const back = (kind) => '<button type="button" class="alm-btn" data-alm="go" data-view="' + kind + '" data-id="">' + h(T('Back to the list')) + '</button>';
  function honours(d, st, kind) {
    const one = (kind === 'clubs' ? R.clubs : R.people)(d.records).find((x) => String(x.id) === String(st.id));
    if (!one) return ranking(d, st, kind);
    let extra = '';
    if (kind === 'players') {
      const mine = d.mvp.filter((m) => m.playerId === one.id), poty = d.poty.filter((x) => x.playerId === one.id);
      extra = '<p class="alm-none">' + h(T('Tournament MVPs: {m} · Player of the Year: {p}', { m: mine.length, p: poty.length })) + '</p>';
    }
    return back(kind) + card(one.name, extra + table([['Season', 'rank'], 'Event', ['Kind', 'dim'], kind === 'clubs' ? 'Region' : 'Club'],
      one.wins.slice().reverse().map((w) => [String(w.season), won('<span>' + h(w.event) + '</span>'), h(T(KIND[w.k] || w.k)), h(kind === 'clubs' ? (d.regionName(w.r) || T('International')) : w.club)])));
  }
  // a player who won nothing still has a page when an award or a scoring line links to them
  function playersView(d, st) {
    if (st.id !== '' && st.id != null && !R.people(d.records).some((x) => String(x.id) === String(st.id))) {
      const mine = d.mvp.filter((m) => String(m.playerId) === String(st.id));
      return back('players') + card('', '<p class="alm-none">' + h(T('No title yet. Tournament MVPs: {m}', { m: mine.length })) + '</p>' +
        table([['Season', 'rank'], 'Event', 'Club'], mine.map((m) => [String(m.season), h(m.event), h(m.teamName)])), { cls: 'alm-flush' });
    }
    return honours(d, st, 'players');
  }
  function recordsView(d) {
    const cl = R.clubs(d.records), pl = R.people(d.records), regions = {}; for (const r of d.records) Object.assign(regions, r.regions);
    const most = (list, view, k) => { const top = list.filter((x) => x.n[k]).sort((a, b) => b.n[k] - a.n[k]).slice(0, 5);
      return top.length ? '<ol class="alm-most">' + top.map((x) => '<li>' + link(view, x.id, x.name) + '<b>' + h(x.n[k]) + '</b></li>').join('') + '</ol>' : none('No title won yet'); };
    const streak = R.streaks(d.records), last = R.lastWorldTitle(d.records), best = R.bestSeasons(d.records).best;
    const count = (c, n) => club(c) + ' <span class="bc-dim">(' + h(n) + ')</span>';
    return '<div class="alm-grid4">' + fact(T('Most world titles · clubs'), most(cl, 'clubs', 'worlds')) + fact(T('Most world titles · players'), most(pl, 'players', 'worlds')) +
      fact(T('Most Majors · clubs'), most(cl, 'clubs', 'major')) + fact(T('Most Majors · players'), most(pl, 'players', 'major')) + '</div>' +
      card(T('Best single season'), table([['Statistic', 'dim'], 'Player', 'Club', ['Total', 'num acc'], ['Season', 'num']], R.STATS.filter((k) => best[k]).map((k) => [h(T(STAT[k])), player(best[k].id, best[k].name), h(best[k].club), h(best[k].value), String(best[k].season)]))) +
      card(T('By region'), table(['Region', 'Most Opens', 'Longest run of Opens', 'Last Major or Worlds winner'], Object.entries(regions).map(([id, name]) => {
        const top = cl.filter((x) => x.region === id && x.n.open).sort((a, b) => b.n.open - a.n.open)[0], s = streak[id], l = last[id];
        return ['<b>' + h(name) + '</b>', top ? count(top, top.n.open) : '', s ? count(s, s.n) : '', l ? club(l) + ' <span class="bc-dim">' + h(l.event + ', S' + l.season) + '</span>' : '<span class="bc-dim">' + h(T('None so far.')) + '</span>'];
      })));
  }
  function body(d, st) {
    if (!d.records.length) return none('Nothing to show yet.');
    return '<div class="alm-view">' + (st.view === 'region' ? regionView(d, st) : st.view === 'clubs' ? honours(d, st, 'clubs') : st.view === 'players' ? playersView(d, st) : st.view === 'records' ? recordsView(d) : seasonView(d, st)) + '</div>';
  }
  // the line under the title: the season on screen, and how much of it is played
  function subtitle(d, st) {
    if (!d.records.length) return '';
    const rec = picked(d, st);
    return [T('Season {n}', { n: rec.season }), T(rec.season === d.now ? 'in progress' : 'finished'), T(rec.events.length === 1 ? '{n} event finished' : '{n} events finished', { n: rec.events.length })].join(' · ');
  }
  const tabs = (st) => VIEWS.map(([k, n]) => '<button type="button" class="alm-tab' + (st.view === k ? ' on' : '') + '" data-alm="tab" data-view="' + k + '"' + (st.view === k ? ' aria-current="page"' : '') + '>' + h(T(n)) + '</button>').join('');

  // ---------- the data of the open career ----------
  async function gather(c) {
    const stored = (c.uxAlmanac && c.uxAlmanac.seasons) || [], have = new Set(stored.map((r) => r.season)), records = stored.slice();
    const past = c.seasonHistory || [];
    for (let n = 1; n <= c.season; n++) {
      if (have.has(n)) continue;
      const r = await window.hub.getSeasonHistory(n).catch(() => null);
      if (!r || !r.ok || !r.record) continue;
      const prev = past.find((x) => x.season === n - 1), end = r.record.endDate;
      const custom = ((c.customTournaments || {}).events || []).filter((e) => e.endDate && e.endDate <= end && (!prev || e.endDate > prev.endDate));
      records.push(R.seasonRecord(r.record, R.majorsOf(c, n).concat(custom), ((c.uxAlmanac || {}).moves || {})[n]));
    }
    records.sort((a, b) => a.season - b.season);
    const names = {}; for (const r of records) Object.assign(names, r.regions);
    return { records, now: c.season, you: c.userPlayerId, mvp: (c.uxAwards || {}).mvp || [], poty: (c.uxAwards || {}).poty || [], nights: (c.uxGala || {}).nights || [],
      regionName: (id) => names[id], awardName: (id) => ((((window.__gala || {}).AWARDS || {})[id]) || [id])[0] };
  }

  window.__almanac = { body, tabs, subtitle, gather };

  // ---------- the window ----------
  if (typeof document === 'undefined' || !R) return;
  const css = document.createElement('style');
  css.textContent = '.overlay .modal.alm-modal{width:1280px;height:min(1040px,94vh)}' +
    '.alm-tabs{display:flex;flex:none;gap:28px;padding:0 28px;overflow-x:auto;background:var(--bc-panel);border-bottom:1px solid var(--bc-line)}.alm-tab{height:48px;padding:0 4px;border:0;border-bottom:3px solid transparent;background:transparent;color:var(--bc-dim);font:inherit;font-size:15px;font-weight:600;cursor:pointer}.alm-tab:hover{color:var(--bc-text)}.alm-tab.on{border-bottom-color:var(--bc-acc);color:var(--bc-text);font-weight:700}' +
    '.alm-view{display:flex;flex-direction:column;gap:22px}.alm-view>*{flex:none}.alm-top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap}.alm-field{display:flex;flex-direction:column;align-items:flex-start;gap:6px}' +
    '.alm-sel{height:44px;min-width:220px;padding:0 14px;border:1px solid var(--bc-line);border-radius:12px;background:var(--bc-panel);color:var(--bc-text);font:inherit;font-size:15px;font-weight:600}' +
    '.alm-hero{display:flex;align-items:center;flex-wrap:wrap;gap:20px;padding:14px 20px;border-radius:12px;background:var(--bc-soft)}' +
    '.alm-grid2,.alm-grid3,.alm-grid4{display:grid;gap:18px;align-items:stretch}.alm-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}.alm-grid3{grid-template-columns:repeat(3,minmax(0,1fr))}.alm-grid4{grid-template-columns:repeat(4,minmax(0,1fr))}.alm-span2{grid-column:span 2;align-self:start}' +
    '@media (max-width:1150px){.alm-grid3,.alm-grid4{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:820px){.alm-grid2,.alm-grid3,.alm-grid4{grid-template-columns:minmax(0,1fr)}.alm-span2{grid-column:auto}}' +
    '.alm-modal .bc-card{overflow-x:auto}.alm-modal .bc-card.alm-pad{padding-bottom:18px}.alm-modal .bc-card.alm-flush{padding-bottom:4px}.alm-cardhead{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.alm-modal .alm-cardhead h3{font-size:18px}.alm-code{font-size:12px;font-weight:600;letter-spacing:.06em;color:var(--bc-dim)}' +
    '.alm-tbl{width:100%;border-collapse:collapse}.alm-tbl th,.alm-tbl td{padding:11px 12px;border-bottom:1px solid var(--bc-line);text-align:left;vertical-align:top;font-size:15px}.alm-tbl th{padding-top:10px;padding-bottom:10px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--bc-dim)}' +
    '.alm-tbl th:first-child,.alm-tbl td:first-child{padding-left:0}.alm-tbl th:last-child,.alm-tbl td:last-child{padding-right:0}.alm-tbl td.ev{font-size:14px;color:var(--bc-dim);white-space:nowrap}.alm-tbl td.dim,.alm-tbl td.rank{color:var(--bc-dim)}.alm-tbl .rank{width:48px}.alm-tbl .num{text-align:right;font-variant-numeric:tabular-nums}.alm-tbl td.strong{font-weight:700}.alm-tbl td.acc{color:var(--bc-acc);font-weight:700}.alm-tbl .share{width:40%}.alm-tbl td.share{vertical-align:middle}' +
    '.alm-champ{display:flex;align-items:flex-start;gap:6px;font-weight:600}.alm-champ i{color:var(--bc-acc);padding-top:3px;line-height:0}.alm-champ svg{flex:none}.alm-line{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px}.alm-line .alm-champ i{padding-top:0}' +
    '.alm-link{padding:0;border:0;background:none;color:var(--bc-text);font:inherit;font-weight:600;text-align:left;text-decoration:underline;text-decoration-color:var(--bc-line);text-underline-offset:3px;cursor:pointer}.alm-link:hover{color:var(--bc-acc)}' +
    '.alm-pill{display:inline-flex;justify-content:center;min-width:32px;padding:2px 8px;border-radius:12px;background:var(--bc-soft);color:var(--bc-acc);font-weight:700}.alm-you{margin-left:8px;padding:2px 8px;border-radius:12px;background:var(--bc-acc);color:var(--bc-bg);font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}' +
    '.alm-track,.alm-track div{height:8px;border-radius:4px;background:var(--bc-track)}.alm-track div{background:var(--bc-acc)}' +
    '.alm-leaders{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;padding-bottom:12px}.alm-leaders>div{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}.alm-leaders em{font-style:normal;color:var(--bc-acc)}.alm-big{font-size:34px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;color:var(--bc-acc)}.alm-who{font-size:15px}.alm-small{font-size:13px;color:var(--bc-dim)}' +
    '.alm-most{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}.alm-most li{display:flex;justify-content:space-between;gap:12px;font-size:15px}.alm-modal p.alm-none{font-size:14px;color:var(--bc-dim)}' +
    '.alm-btn{align-self:flex-start;height:40px;padding:0 18px;border:1px solid var(--bc-line);border-radius:12px;background:transparent;color:var(--bc-text);font:inherit;font-weight:600;cursor:pointer}.alm-btn:hover{border-color:var(--bc-dim)}' +
    '.alm-bar{display:flex;justify-content:flex-end;padding:0 0 8px}';
  document.head.appendChild(css);

  let data = null, st = null, loading = false;
  const draw = () => {
    const el = document.querySelector('.alm-modal'); if (!el) return;
    el.querySelector('.alm-tabs').innerHTML = tabs(st);
    el.querySelector('.bc-sub').textContent = subtitle(data, st);
    const b = el.querySelector('.alm-body'); b.innerHTML = body(data, st); b.scrollTop = 0;
  };
  async function open() {
    if (loading || typeof showModal !== 'function') return;
    loading = true;
    try {
      data = await gather(C());
      st = { view: 'season', season: C().season, region: C().userRegion, id: '' };
      const past = data.records.filter((r) => r.season < data.now);
      if (past.length) st.season = past[past.length - 1].season; // the last finished season first
      showModal('<div class="modal bc-modal alm-modal" role="dialog" aria-label="' + h(T('Season Almanac')) + '">' + window.__broadcast.head(T('Season Almanac')) +
        '<nav class="alm-tabs" aria-label="' + h(T('Almanac sections')) + '"></nav><div class="bc-main alm-body" tabindex="0"></div></div>');
      draw();
    } catch (e) {
      console.error(e);
      if (typeof showToast === 'function') showToast(T('The Almanac could not be opened.'), 'error');
    } finally { loading = false; }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-alm]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const d = b.dataset;
    if (d.alm === 'open') return void open();
    st.view = d.view; st.id = d.alm === 'go' ? d.id : ''; draw();
  }, true);
  document.addEventListener('change', (e) => {
    const t = e.target, what = t && t.dataset && t.dataset.almSel; if (!what) return;
    e.stopPropagation(); st[what] = what === 'season' ? Number(t.value) : t.value; draw();
  }, true);
  if (typeof seasonHistoryHtml === 'function') {
    const view = seasonHistoryHtml;
    seasonHistoryHtml = function () { // eslint-disable-line no-global-assign
      const out = view.apply(this, arguments), button = '<button type="button" class="btn" data-alm="open">' + h(T('Season Almanac')) + '</button>';
      // beside the Season Recap's button when that is offered, else on a line of its own
      return out.includes('<div class="srx-bar">') ? out.replace('<div class="srx-bar">', () => '<div class="srx-bar">' + button + ' ') : '<div class="alm-bar">' + button + '</div>' + out;
    };
  }
  try { render(); } catch (e) { /* no career open yet */ }
})();
