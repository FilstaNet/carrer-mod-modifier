// In a career: the world's own tournaments (state.customTournaments, engine/ct-engine.js) in the calendar, Season -> Events, the Home and
// Standings views, and their name on your matches. The game's screens get a plain stand-in per event (kind 'custom', no slots or groups);
// everything that shows matches is drawn here. Injected after ct-editor-ui.js (window.__ctFormat).
(function () {
  'use strict';
  if (window.__ctCareerUI) return;
  const F = window.__ctFormat;
  if (!F || typeof C !== 'function' || typeof calEventList !== 'function' || typeof eventPanelHtml !== 'function' || typeof compOf !== 'function') return;
  window.__ctCareerUI = true;

  const COLOUR = '#4cc3ff';
  const TYPE = { single: 'Single elimination', double: 'Double elimination', groups: 'Round-robin groups', gsl: 'GSL groups', swiss: 'Swiss' };
  const st = document.createElement('style');
  st.textContent =
    '.cal-cell.ev-custom{background:color-mix(in srgb,' + COLOUR + ' 22%,transparent)}' +
    '.ct-view{min-width:0}.tb-dark .ev-you.ct-you.good{color:#8dffb4}.ct-awards{margin:0 0 12px}.stand-event>.ct-view{max-height:calc(100vh - 220px);overflow:auto}.ct-stage{margin:0 0 16px}.ct-title{font-weight:800;text-transform:uppercase;letter-spacing:.08em;font-size:var(--f-small);margin:0 0 8px}.ct-note{color:var(--text-dim);font-size:var(--f-small)}' +
    '.ct-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px}.ct-groups .tbl tr.q-up td:first-child{box-shadow:inset 3px 0 0 ' + COLOUR + '}.ct-groups .tbl tr.out{opacity:.55}.ct-view .ct-groups table.tbl{table-layout:fixed;width:100%}.ct-view .ct-groups table.tbl th:nth-child(n),.ct-view .ct-groups table.tbl td:nth-child(n){width:68px}.ct-view .ct-groups table.tbl th:nth-child(1),.ct-view .ct-groups table.tbl td:nth-child(1){width:40px}.ct-view .ct-groups table.tbl th:nth-child(2),.ct-view .ct-groups table.tbl td:nth-child(2){width:auto;overflow:hidden}' +
    '.ct-scroll{overflow-x:auto;padding:2px 2px 14px;margin-bottom:6px}.ct-tree{position:relative;margin:0}.ct-tree svg{position:absolute;left:0;top:0;fill:none;stroke:color-mix(in srgb,var(--text) 45%,transparent);stroke-width:2}' +
    '.ct-head{position:absolute;top:0;text-align:center;font-size:var(--f-small);font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--text-dim);white-space:nowrap}' +
    '.ct-match{position:absolute;border:2px solid color-mix(in srgb,var(--text) 22%,transparent);border-radius:6px;overflow:hidden;background:color-mix(in srgb,var(--text) 6%,transparent)}.ct-match.mine{border-color:' + COLOUR + '}' +
    '.ct-side{display:flex;align-items:center;gap:9px;height:34px;padding-left:10px;font-size:var(--f-lg,16px);color:var(--text)}.ct-side+.ct-side{border-top:1px solid color-mix(in srgb,var(--text) 18%,transparent)}.ct-side>.ct-crest{width:22px;height:22px;display:flex;align-items:center;justify-content:center;flex:none}.ct-crest>*{max-width:22px;max-height:22px}' +
    '.ct-side>span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ct-side b{align-self:stretch;width:38px;display:grid;place-items:center;font-weight:600;background:color-mix(in srgb,var(--text) 10%,transparent)}' +
    '.ct-side.win{font-weight:800}.ct-side.win b{font-weight:900;background:color-mix(in srgb,' + COLOUR + ' 45%,transparent)}.ct-side.lost>span{opacity:.55}.ct-side.tbd{color:var(--text-dim)}.ct-side.mine{background:color-mix(in srgb,' + COLOUR + ' 20%,transparent)}' +
    '.ct-circuit-you{margin:0 0 8px;font-weight:700}.stand-card .ct-tree{zoom:.7}.stand-event>.ct-view{padding:0 4px}.ct-view table.tbl.ct-points{table-layout:fixed;width:100%}.ct-view table.tbl.ct-points th:nth-child(n),.ct-view table.tbl.ct-points td:nth-child(n){width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ct-view table.tbl.ct-points th:nth-child(1),.ct-view table.tbl.ct-points td:nth-child(1){width:48px}.ct-view table.tbl.ct-points th:nth-child(2),.ct-view table.tbl.ct-points td:nth-child(2){width:auto}.ct-view table.tbl.ct-points th.ct-total,.ct-view table.tbl.ct-points td.ct-total{width:76px}.ct-view .tbl tr.ct-in td:first-child{box-shadow:inset 4px 0 0 ' + COLOUR + '}';
  document.head.appendChild(st);

  // ---------- the events ----------
  const day = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const all = () => { const c = C(); return ((c && c.customTournaments && c.customTournaments.events) || []).filter((e) => !e.skipped); };
  const find = (id) => all().find((e) => e.id === id) || null;
  // this season's: from a month before its first official event (the very first season: from the career's start) to the next one
  function thisSeason() {
    const c = C(), starts = (c.events || []).map((e) => e.startDate).filter(Boolean).sort();
    if (!starts.length) return all();
    const from = c.season === 1 && c.startDate ? c.startDate : day(starts[0], -31), to = day(starts[0], 340);
    return all().filter((e) => e.endDate >= from && e.startDate <= to);
  }
  const stageNo = (e) => Math.min(e.at, Math.max(0, e.stages.length - 1));
  // what the game's screens are given
  const stand = (e) => ({ id: e.id, ctEv: true, kind: 'custom', name: e.name, startDate: e.startDate, endDate: e.endDate, field: e.field, standings: e.standings, championId: e.championId, slots: [], groups: [],
    stage: e.status !== 'live' ? e.status : ['single', 'double'].includes((e.plan[e.at] || {}).type) ? 'playoffs' : 'groups' });
  const stands = () => thisSeason().map(stand);
  const inIt = (e) => (e.field || []).includes(C().userTeamId);

  // ---------- drawing ----------
  const T = (s, v) => esc(tl(s, v));
  const name = (id) => { const t = teamById(id); return t ? t.name : '?'; };
  const badge = (id) => { const t = id != null ? teamById(id) : null; return t ? crest(t, 'small') : ''; };
  const money = (n) => (n ? fmtMoney(n) : '&mdash;');

  function tables(e, s, i) {
    const rec = F.records(s), done = e.status === 'done' || e.at > i, through = done && s.order && i < e.plan.length - 1 ? s.order.slice(0, e.plan[i].advance) : [];
    const groups = s.groups || [s.seeds];
    return '<div class="ct-groups">' + groups.map((ids, g) => {
      const rows = s.order ? s.order.filter((id) => ids.includes(id)) : F.ranked(s, ids);
      return '<div>' + (groups.length > 1 ? '<div class="ct-title">' + T('Group {group}', { group: String.fromCharCode(65 + g) }) + '</div>' : '') + '<table class="tbl"><thead><tr><th class="pos">#</th><th class="l">' + T('Club') + '</th><th>' + T('Record') + '</th><th>+/-</th></tr></thead><tbody>' +
        rows.map((id, k) => { const r = rec[id], up = through.includes(id) || (s.wins && r.w >= s.wins), out = s.wins ? r.l >= s.wins : done && through.length && !up;
          return '<tr class="clickrow' + (id === C().userTeamId ? ' me' : '') + (up ? ' q-up' : out ? ' out' : '') + '" data-action="club-detail" data-team="' + id + '"><td class="pos">' + (k + 1) + '</td><td class="l"><div class="teamcell">' + badge(id) + ' <span class="tname">' + esc(name(id)) + '</span></div></td><td>' + r.w + '-' + r.l + '</td><td>' + (r.gd > 0 ? '+' : '') + r.gd + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }).join('') + '</div>';
  }

  const BW = 300, BH = 74, CG = 52, RG = 20, TOP = 30; // match box, gap between rounds, gap between matches, room for the headings
  function match(slot, x, y) {
    const done = slot.winner != null, score = slot.score || [], me = C().userTeamId;
    const side = (id, n) => '<div class="ct-side' + (id == null ? ' tbd' : done ? (slot.winner === id ? ' win' : ' lost') : '') + (id === me ? ' mine' : '') + '"><span class="ct-crest">' + badge(id) + '</span><span>' + (id == null ? T('To be decided') : esc(name(id))) + '</span><b>' + (n == null ? '' : n) + '</b></div>';
    return '<div class="ct-match' + (slot.teamA === me || slot.teamB === me ? ' mine' : '') + '" style="left:' + x + 'px;top:' + y + 'px;width:' + BW + 'px;height:' + BH + 'px" title="' + T('Best of {n}', { n: slot.bestOf }) + '">' + side(slot.teamA, score[0]) + side(slot.teamB, score[1]) + '</div>';
  }
  // one half of a bracket: a column per round, each match level with the matches that feed it
  function tree(s, shown, label) {
    const rounds = [...new Set(shown.map((x) => x.r))].sort((a, b) => a - b), at = new Map();
    let heads = '', boxes = '', lines = '', height = 0;
    rounds.forEach((r, col) => {
      const x = col * (BW + CG), list = shown.filter((m) => m.r === r);
      const wanted = list.map((m, k) => { const from = [m.a, m.b].filter((q) => q && q.take === 'winner' && at.has(q.from)).map((q) => at.get(q.from).y); return { m, y: from.length ? from.reduce((a, b) => a + b, 0) / from.length : TOP + k * (BH + RG) }; }).sort((a, b) => a.y - b.y);
      let floor = TOP;
      for (const w of wanted) {
        const y = Math.round(Math.max(w.y, floor));
        floor = y + BH + RG; height = Math.max(height, y + BH);
        at.set(w.m.id, { x, y }); boxes += match(w.m, x, y);
        for (const q of [w.m.a, w.m.b]) if (q && q.take === 'winner' && at.has(q.from)) { const f = at.get(q.from); lines += '<path d="M' + (f.x + BW) + ' ' + (f.y + BH / 2) + 'H' + (x - CG / 2) + 'V' + (y + BH / 2) + 'H' + x + '"/>'; }
      }
      heads += '<div class="ct-head" style="left:' + x + 'px;width:' + BW + 'px">' + label(r, col, rounds.length) + '</div>';
    });
    const width = Math.max(0, rounds.length * (BW + CG) - CG);
    return '<div class="ct-scroll"><div class="ct-tree" style="width:' + width + 'px;height:' + height + 'px"><svg width="' + width + '" height="' + height + '">' + lines + '</svg>' + heads + boxes + '</div></div>';
  }
  function bracket(e, s, i) {
    const shown = s.slots.filter((x) => x.teamA !== F.BYE && x.teamB !== F.BYE), crowns = e.plan[i].advance === 1;
    if (s.type !== 'double') {
      return tree(s, shown, (r, col) => { const n = s.slots.filter((x) => x.r === r).length; return !crowns ? T('Round {n}', { n: col + 1 }) : n === 1 ? T('Final') : n === 2 ? T('Semi-finals') : n === 4 ? T('Quarter-finals') : T('Round of {n}', { n: n * 2 }); });
    }
    const grand = (r) => s.slots.some((x) => x.r === r && x.stage === 'final');
    const upper = tree(s, shown.filter((x) => x.side === 'upper'), (r, col, all) => (grand(r) ? T('Grand final') : crowns && col === all - 2 ? T('Upper final') : T('Upper round {n}', { n: col + 1 })));
    const lower = tree(s, shown.filter((x) => x.side === 'lower'), (r, col, all) => (crowns && col === all - 1 ? T('Lower final') : T('Lower round {n}', { n: col + 1 })));
    return '<div class="ct-title">' + T('Upper bracket') + '</div>' + upper + '<div class="ct-title">' + T('Lower bracket') + '</div>' + lower;
  }
  function stageHtml(e, i) {
    const cfg = e.plan[i], s = e.stages[i];
    const title = '<div class="ct-title">' + (e.plan.length > 1 ? T('Stage {n}', { n: i + 1 }) + ' · ' : '') + T(TYPE[cfg.type]) + ' · ' + esc(fmtDateShort(cfg.start)) + (cfg.end !== cfg.start ? ' &ndash; ' + esc(fmtDateShort(cfg.end)) : '') + '</div>';
    const body = !s ? '<div class="ct-note">' + (e.status === 'done' ? T('The matches of this edition are no longer kept.') : i ? T('Drawn when the stage before it is over.') : T('The field is drawn two days before the start.')) + '</div>' : s.type === 'single' || s.type === 'double' ? bracket(e, s, i) : tables(e, s, i);
    return '<div class="ct-stage">' + title + body + '</div>';
  }
  const current = (e) => '<div class="ct-view">' + stageHtml(e, stageNo(e)) + '</div>';
  const whole = (e) => '<div class="ct-view">' + e.plan.map((x, i) => stageHtml(e, i)).join('') + '</div>';

  const defOf = (e) => (C().customTournaments.defs || []).find((d) => d.id === e.defId) || { rewards: [], teams: e.field.length };
  function meaning(e) {
    const def = defOf(e), pool = F.payout(def.rewards, def.teams);
    const me = (e.standings || []).find((x) => x.teamId === C().userTeamId);
    const you = me ? '<span class="ev-you ct-you ' + (me.placement <= 3 ? 'good' : '') + '">' + T(me.prize ? 'You finished {place} · {prize}' : 'You finished {place}', { place: ordinal(me.placement), prize: me.prize ? fmtMoney(me.prize) : '' }) + '</span>'
      : inIt(e) ? '<span class="ev-you">' + T('Your club is in the field') + '</span>' : '<span class="ev-you">' + T(e.status === 'pending' ? 'Not drawn yet' : 'You did not qualify') + '</span>';
    return '<div class="ev-meaning"><div class="ev-meaning-l"><div class="ev-where">' + T('{n} clubs', { n: def.teams }) + (pool ? ' · ' + T('prize pool') + ' ' + esc(fmtMoney(pool)) : '') + '</div><div class="ev-feeds">' + T('One of this world’s own tournaments, next to the official season.') + '</div></div><div class="ev-meaning-r">' + you + '</div></div>';
  }
  const circuits = () => ((C() && C().customTournaments && C().customTournaments.defs) || []).filter((d) => d.circuit && d.circuit.from.length);
  const countsFor = (e) => circuits().filter((d) => d.circuit.from.includes(e.defId));
  // the edition a circuit is running towards: the next one, else the last
  const edition = (def) => { const list = all().filter((x) => x.defId === def.id); return list.find((x) => x.status !== 'done') || list[list.length - 1] || null; };
  // points stop by stop; before the field is drawn the leading places are marked, afterwards the clubs that got in
  function circuitHtml(def, e, limit, narrow) {
    if (!e) return '';
    const defs = C().customTournaments.defs, rows = F.circuitTable(C().customTournaments.events, def.circuit.from, e.startDate), me = C().userTeamId, places = def.circuit.places;
    const drawn = (e.field || []).length > 0, names = def.circuit.from.map((id) => (defs.find((d) => d.id === id) || { name: '?' }).name);
    const stops = narrow ? [] : def.circuit.from;
    const short = names.every((n) => n.startsWith(def.name.split(' · ')[0] + ' · ')) ? names.map((n) => n.slice(n.indexOf(' · ') + 3)) : names;
    const mine = rows.findIndex((x) => x.teamId === me), last = rows[places - 1];
    const you = mine < 0 ? T('Your club has no circuit points yet.') : T('Your club: {place} with {n} points', { place: ordinal(mine + 1), n: rows[mine].points }) + ' &middot; ' +
      (drawn ? T(e.field.includes(me) ? 'in the field' : 'not in the field') : mine < places ? T('in a qualifying place') : T('{n} points behind the last qualifying place', { n: last.points - rows[mine].points }));
    const top = limit ? rows.slice(0, limit) : rows, extra = limit && mine >= limit ? [rows[mine]] : [];
    const body = rows.length ? '<div class="ct-circuit-you">' + you + '</div><table class="tbl roomy ct-points"><thead><tr><th class="pos">#</th><th class="l">' + T('Club') + '</th>' + stops.map((id, k) => '<th title="' + esc(names[k]) + '">' + esc(short[k]) + '</th>').join('') + '<th class="ct-total">' + T('Total') + '</th></tr></thead><tbody>' +
      top.concat(extra).map((x) => { const k = rows.indexOf(x), isIn = drawn ? e.field.includes(x.teamId) : k < places;
        return '<tr class="clickrow' + (x.teamId === me ? ' me' : '') + (isIn ? ' ct-in' : '') + '" data-action="club-detail" data-team="' + x.teamId + '"><td class="pos">' + (k + 1) + '</td><td class="l"><div class="teamcell">' + badge(x.teamId) + ' <span class="tname">' + esc(name(x.teamId)) + '</span></div></td>' + stops.map((id) => '<td>' + (x.by[id] == null ? '&ndash;' : x.by[id]) + '</td>').join('') + '<td class="pts ct-total">' + x.points + '</td></tr>'; }).join('') +
      '</tbody></table><div class="ct-note">' + T(drawn ? 'Marked: the clubs in the field.' : 'Marked: the qualifying places as things stand.') + '</div>' : '<div class="ct-note">' + T('No stop has been played yet. The points of {stops} add up here.', { stops: names.join(', ') }) + '</div>';
    return '<div class="ct-stage"><div class="ct-title">' + esc(def.name) + ' · ' + T('the best {n} qualify', { n: places }) + ' · ' + esc(fmtDateShort(e.startDate)) + '</div>' + body + '</div>';
  }
  const circuitView = (limit) => '<div class="ct-view">' + circuits().map((d) => circuitHtml(d, edition(d), limit, !!limit)).join('') + '</div>';
  function results(e) {
    if (!(e.standings || []).length) return '';
    const me = C().userTeamId, top = e.standings.slice(0, 16), mine = e.standings.find((x) => x.teamId === me && x.placement > 16);
    // a player's award names the club too; a custom award keeps the name its maker gave it
    const awards = (e.awards || []).map((a) => '<div class="ct-note">' + (a.type === 'custom' ? esc(a.label) : T(a.label)) + ': <b>' + esc(a.name) + '</b>' + (a.playerId != null ? ' (' + esc(name(a.teamId)) + ')' : '') + (a.value != null && a.type !== 'underdog' ? ' &middot; ' + a.value : '') + '</div>').join('');
    return '<div class="ev-results"><div class="ev-sechead">' + T('Final standings') + '</div><div class="ct-awards">' + awards + '</div><table class="tbl roomy"><thead><tr><th class="pos">#</th><th class="l">' + T('Club') + '</th>' + (countsFor(e).length ? '<th>' + T('Circuit points') + '</th>' : '') + '<th>' + T('Points') + '</th><th>' + T('Prize') + '</th></tr></thead><tbody>' +
      top.concat(mine ? [mine] : []).map((x) => '<tr class="clickrow' + (x.teamId === me ? ' me' : '') + '" data-action="club-detail" data-team="' + x.teamId + '"><td class="pos">' + ordinal(x.placement) + '</td><td class="l"><div class="teamcell">' + badge(x.teamId) + ' <span class="tname">' + esc(name(x.teamId)) + '</span></div></td>' + (countsFor(e).length ? '<td>' + (x.cpoints || 0) + '</td>' : '') + '<td class="pts">' + (x.points || 0) + '</td><td>' + money(x.prize) + '</td></tr>').join('') + '</tbody></table></div>';
  }
  // the circuit this event is the goal of, and the ones it counts for
  function circuitsOf(e) {
    const def = defOf(e);
    return (def.circuit ? circuitHtml(def, e, 16) : '') + countsFor(e).map((d) => circuitHtml(d, edition(d), 16)).join('');
  }
  const panel = (e) => '<div class="ev-panel"><div class="ev-head"><div class="ev-name">' + esc(e.name) + '</div><div class="ev-when">' + esc(fmtDateShort(e.startDate)) + ' &ndash; ' + esc(fmtDateShort(e.endDate)) + '</div></div>' + meaning(e) + results(e) + whole(e) + circuitsOf(e) + '</div>';

  // ---------- into the game's screens ----------
  const wrap = (fn, make) => { if (typeof fn !== 'function') return fn; return make(fn); };
  const own = (x) => (x && x.ctEv ? find(x.id) : null);
  const sortByDate = (a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0);
  calEventList = wrap(calEventList, (o) => function () { return o.apply(this, arguments).concat(stands()).sort(sortByDate); }); // eslint-disable-line no-global-assign
  calEventById = wrap(calEventById, (o) => function (id) { const e = find(id); return e ? stand(e) : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  calEventNow = wrap(calEventNow, (o) => function () { return typeof calEvent === 'number' && find(calEvent) ? calEvent : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  // a day shows one event: yours takes a free day, and an official one only when your club plays your tournament
  eventDayMap = wrap(eventDayMap, (o) => function () { // eslint-disable-line no-global-assign
    const m = o.apply(this, arguments);
    for (const e of stands()) for (let d = e.startDate, i = 0; i < 400 && d <= e.endDate; i++, d = day(d, 1)) if (!m[d] || inIt(e)) m[d] = e;
    return m;
  });
  shortEventName = wrap(shortEventName, (o) => function (e) { // eslint-disable-line no-global-assign
    if (!e || !e.ctEv) return o.apply(this, arguments);
    const words = e.name.split(' ').filter(Boolean);
    return (words.length > 1 ? words.map((w) => w[0]).join('') : e.name).slice(0, 3).toUpperCase();
  });
  eventColour = wrap(eventColour, (o) => function (e) { return e && e.ctEv ? COLOUR : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  eventMeaningHtml = wrap(eventMeaningHtml, (o) => function (x) { const e = own(x); return e ? meaning(e) : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  eventPanelHtml = wrap(eventPanelHtml, (o) => function (x) { const e = own(x); return e ? panel(e) : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  groupsArtHtml = wrap(groupsArtHtml, (o) => function (x) { const e = own(x); return e ? current(e) : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  bracketArtHtml = wrap(typeof bracketArtHtml === 'function' ? bracketArtHtml : null, (o) => function (x) { const e = own(x); return e ? current(e) : o.apply(this, arguments); }); // eslint-disable-line no-global-assign
  if (typeof calendarBigHtml === 'function') { const o = calendarBigHtml; calendarBigHtml = function () { return o.apply(this, arguments).replace(/<div class="tb-sechead">[^<]*<\/div><div class="cb-art groups">(?=<div class="ct-view)/, '<div class="cb-art">'); }; } // eslint-disable-line no-global-assign
  eventsViewHtml = wrap(eventsViewHtml, (o) => function () { // eslint-disable-line no-global-assign
    const extra = stands(), c = C();
    if (!extra.length || !(c.events || []).length) return o.apply(this, arguments);
    const was = c.events; c.events = was.concat(extra).sort(sortByDate); // the game's own tab layout, fed with ours too
    try { return o.apply(this, arguments); } finally { c.events = was; }
  });
  // Home and the Standings window show a running tournament your club is in, when no official event is on
  if (typeof liveEvent === 'function') { const o = liveEvent; liveEvent = function () { const live = o.apply(this, arguments); if (live) return live; const e = all().find((x) => x.status === 'live' && x.startDate <= C().currentDate && inIt(x)); return e ? stand(e) : null; }; } // eslint-disable-line no-global-assign
  if (typeof standViewsNow === 'function') {
    const o = standViewsNow;
    standViewsNow = function () { // eslint-disable-line no-global-assign
      const e = liveEvent(), views = (e && e.ctEv ? [['event', e.name]].concat(STAND_VIEWS) : o.apply(this, arguments)).slice();
      if (circuits().length) { const after = views.findIndex((v) => v[0] === 'table'); views.splice(after < 0 ? views.length : after + 1, 0, ['ctcircuit', 'Circuit']); }
      return views;
    };
  }
  if (typeof standBodyHtml === 'function') { const o = standBodyHtml; standBodyHtml = function (rows) { return standViewNow() === 'ctcircuit' ? '<div class="stand-event">' + circuitView(rows) + '</div>' : o.apply(this, arguments); }; } // eslint-disable-line no-global-assign
  if (typeof standLeftHtml === 'function') { const o = standLeftHtml; standLeftHtml = function () { const view = standViewNow(); if (view === 'ctcircuit') return circuitView(0); const e = view === 'event' ? own(standEvent()) : null; return e ? whole(e) : o.apply(this, arguments); }; } // eslint-disable-line no-global-assign
  // the match card and every match list name the tournament
  compOf = wrap(compOf, (o) => function (f) { // eslint-disable-line no-global-assign
    const e = f && f.ctId != null ? find(f.ctId) : null;
    if (!e) return o.apply(this, arguments);
    const cfg = e.plan[f.ctStage] || {};
    return { id: -1, kind: 'scrim', name: e.name + (e.plan.length > 1 ? ' · ' + tl('Stage {n}', { n: f.ctStage + 1 }) : cfg.type === 'single' && f.stage === 'final' ? ' · ' + tl('Final') : '') };
  });

  try { render(); } catch (e) { /* no career open yet */ }
})();
