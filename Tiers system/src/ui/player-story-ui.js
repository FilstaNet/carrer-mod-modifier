'use strict';
// Player Career: the "Career story" tab of the Matches window. Read only: everything comes from the game's own season history
// (window.hub.getSeasonHistory), so the engine and the save are untouched. The national World Cup is not in those records.
(function () {
  if (window.__playerStory) return;
  // Hall of Fame score, UNCONFIRMED placeholder weights
  const SCORE = { worlds: 50, major: 20, finals: 20, title: 8, mvp: 2, point: 0.1 };
  const SUMS = ['series', 'won', 'games', 'goals', 'assists', 'saves', 'mvps'];

  // records: season history records, any order; pid: the user's player
  function storyOf(records, pid) {
    const total = { series: 0, won: 0, games: 0, goals: 0, assists: 0, saves: 0, mvps: 0 };
    const best = { series: null, season: null, streak: 0 };
    let streak = 0, score = 0;
    const seasons = records.slice().sort((a, b) => a.season - b.season).map((r) => {
      const row = { season: r.season, clubs: [], titles: [], series: 0, won: 0, games: 0, goals: 0, assists: 0, saves: 0, mvps: 0 };
      const team = new Map((r.teams || []).map((t) => [t.id, t]));
      const club = (id) => { const t = team.get(id); if (t && !t.duelSide && !row.clubs.includes(t.name)) row.clubs.push(t.name); };
      const played = new Set(); // eventId + side the player appeared for
      (r.fixtures || []).filter((f) => f.played).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id)).forEach((f) => {
        let side = null, goals = 0;
        (f.games || []).forEach((g) => [[f.homeId, g.homeLines], [f.awayId, g.awayLines]].forEach(([id, lines]) => {
          const l = (lines || []).find((x) => x && x.id === pid);
          if (!l) return;
          side = id; row.games++; goals += l.goals || 0; row.assists += l.assists || 0; row.saves += l.saves || 0;
        }));
        if (side == null) return;
        const home = side === f.homeId;
        const us = (home ? f.homeWins : f.awayWins) || 0, them = (home ? f.awayWins : f.homeWins) || 0;
        const win = us || them ? us > them : (home ? f.homeGoals > f.awayGoals : f.awayGoals > f.homeGoals);
        club(side); played.add(f.eventId + ':' + side);
        row.series++; row.goals += goals; if (win) row.won++; if (f.mvpId === pid) row.mvps++;
        streak = win ? streak + 1 : 0; best.streak = Math.max(best.streak, streak);
        const opp = team.get(home ? f.awayId : f.homeId);
        if (goals && (!best.series || goals > best.series.goals)) best.series = { goals, season: r.season, opponent: opp ? opp.name : '' };
      });
      (r.events || []).forEach((e) => {
        if (e.championId == null || !played.has(e.id + ':' + e.championId)) return;
        row.titles.push(e.name);
        score += SCORE[e.kind] || SCORE.title;
      });
      if (!row.clubs.length) club(r.userTeamId); // a season on the bench
      SUMS.forEach((k) => { total[k] += row[k]; });
      if (row.goals && (!best.season || row.goals > best.season.goals)) best.season = { goals: row.goals, season: r.season };
      return row;
    });
    total.titles = seasons.reduce((a, s) => a + s.titles.length, 0);
    score = Math.round(score + total.mvps * SCORE.mvp + (total.goals + total.assists) * SCORE.point);
    const clubs = [];
    seasons.forEach((s) => s.clubs.forEach((name) => {
      const c = clubs.find((x) => x.name === name);
      if (c) c.to = s.season; else clubs.push({ name, from: s.season, to: s.season });
    }));
    return { seasons, total, best, clubs, score };
  }
  // One column per season. A finished season takes the figures of the game's own season review where one was kept; the
  // others (older seasons, and the running one) have what the match records give. now: { season, rating, trust }
  function progressOf(seasons, reviews, now) {
    return seasons.map((s) => {
      const r = s.season === now.season ? null : reviews.find((x) => x && x.season === s.season);
      const live = s.season === now.season;
      const pick = (k, own) => (r && r[k] != null ? r[k] : own);
      return {
        season: s.season, live,
        rating: r ? r.rating : live ? { to: now.rating } : null,
        trust: r ? r.trust : live ? { to: now.trust } : null,
        status: r ? r.status : null, share: r ? r.share : null,
        series: pick('series', s.series), games: pick('games', s.games), goals: pick('goals', s.goals),
        assists: pick('assists', s.assists), saves: pick('saves', s.saves), mvps: pick('mvps', s.mvps),
        objectives: r ? r.objectives : null, drills: r ? r.drills : null, best: r ? r.best : null
      };
    });
  }
  window.__playerStory = { storyOf, progressOf };

  if (typeof BIG_LISTS !== 'object' || typeof WINDOW_GROUPS !== 'object') return;
  const T = (s, v) => tl(s, v);
  const card = (title, body) => '<div class="mx-card"><div class="mx-h">' + esc(title) + '</div>' + body + '</div>';
  const line = (left, right) => '<div class="mx-hon"><span style="flex:1;min-width:0">' + left + '</span><b>' + right + '</b></div>';
  const chips = (list) => '<div class="mx-chips">' + list.map(([v, k]) => '<div class="mx-chip"><div class="v">' + v + '</div><div class="k">' + esc(k) + '</div></div>').join('') + '</div>';
  function progressHtml(cols) {
    const change = (v) => (!v ? null : v.from != null && v.from !== v.to ? esc(v.from) + ' &rarr; ' + esc(v.to) : esc(v.to));
    const small = (v) => ' <span class="mx-dim">' + esc(v) + '</span>';
    const rows = [
      [T('Rating'), (c) => change(c.rating)],
      [T("Manager's trust"), (c) => change(c.trust)],
      [T('Squad status'), (c) => c.status && esc(c.status)],
      [T('Series played'), (c) => c.series + (c.share != null ? small(c.share + '%') : '')],
      [T('Games'), (c) => c.games], [T('Goals'), (c) => c.goals], [T('Assists'), (c) => c.assists], [T('Saves'), (c) => c.saves], [T('MVPs'), (c) => c.mvps],
      [T('Objectives'), (c) => c.objectives && c.objectives.done + ' / ' + c.objectives.of],
      [T('Weekly drills'), (c) => c.drills && c.drills.flown + small(T('{n} graded A', { n: c.drills.a }))],
      [T('Best finish'), (c) => c.best && esc(ordinal(c.best.placement)) + small(c.best.event)]
    ];
    const cell = (v) => '<td style="padding:8px 12px;text-align:right;white-space:nowrap">' + v + '</td>';
    const head = '<tr><th></th>' + cols.map((c) => '<th style="padding:8px 12px;text-align:right;white-space:nowrap">' + esc(T('Season {n}', { n: c.season })) + (c.live ? small(T('so far')) : '') + '</th>').join('') + '</tr>';
    const body = rows.map(([label, val]) => '<tr style="border-top:1px solid var(--rule)"><th scope="row" class="mx-dim" style="padding:8px 12px 8px 6px;text-align:left;white-space:nowrap">' + esc(label) + '</th>' +
      cols.map((c) => { const v = val(c); return cell(v == null || v === false ? '&ndash;' : v); }).join('') + '</tr>').join('');
    return card(T('Season by season'), '<div style="overflow-x:auto" tabindex="0" role="region" aria-label="' + esc(T('Season by season')) + '"><table style="width:100%;border-collapse:collapse">' + head + body + '</table></div>');
  }
  function pageHtml(d, cols) {
    const t = d.total, b = d.best;
    const head = card(T('Your career'), chips([[d.score, T('Hall of Fame score')], [t.titles, T('Trophies')], [t.series, T('Series')], [t.won, T('Wins')],
      [t.goals, T('Goals')], [t.assists, T('Assists')], [t.saves, T('Saves')], [t.mvps, T('MVPs')]]));
    const clubs = card(T('Clubs'), d.clubs.map((c) => line(esc(c.name), esc(c.from === c.to ? T('Season {n}', { n: c.from }) : T('Seasons {a} to {b}', { a: c.from, b: c.to })))).join(''));
    const records = (b.series ? line(esc(T('Most goals in a series')) + ' <span class="mx-dim">' + esc(T('against {club}, season {n}', { club: b.series.opponent, n: b.series.season })) + '</span>', b.series.goals) : '') +
      (b.season ? line(esc(T('Most goals in a season')) + ' <span class="mx-dim">' + esc(T('season {n}', { n: b.season.season })) + '</span>', b.season.goals) : '') +
      (b.streak ? line(esc(T('Longest winning run')), b.streak) : '');
    const timeline = d.seasons.slice().reverse().map((s) => line(
      '<b>' + esc(T('Season {n}', { n: s.season })) + '</b> ' + esc(s.clubs.join(', ')) +
      '<br><span class="mx-dim">' + esc(T('{won} of {series} series won, {goals} goals, {assists} assists, {mvps} MVPs', s)) + '</span>' +
      s.titles.map((name) => '<br>&#127942; ' + esc(name)).join(''), s.titles.length || '')).join('');
    return '<div class="mx-page">' + head + progressHtml(cols) + clubs + card(T('Records'), records || '<div class="mx-empty">' + esc(T('No results yet')) + '</div>') +
      card(T('Timeline'), timeline) + '<div class="mx-dim">' + esc(T('National team matches are not counted.')) + '</div></div>';
  }

  let key = '', html = '';
  async function load(k) {
    const c = C(), list = [...new Set((c.seasonHistory || []).map((s) => s.season).concat(c.season))];
    try {
      const got = await Promise.all(list.map((n) => window.hub.getSeasonHistory(n)));
      if (k !== key) return;
      const d = storyOf(got.filter((x) => x && x.ok && x.record).map((x) => x.record), c.userPlayerId);
      const me = playerById(c.userPlayerId) || {};
      const reviews = (c.storyReviews || []).concat(c.seasonReview || []);
      html = pageHtml(d, progressOf(d.seasons, reviews, { season: c.season, rating: me.rating, trust: Math.round(S.player.trust) }));
    } catch (e) {
      if (k !== key) return;
      html = '<div class="mx-page"><div class="mx-card mx-empty">' + esc(T('Your career story could not be loaded.')) + '</div></div>';
    }
    render();
  }
  BIG_LISTS.story = {
    title: BIG_LISTS.honours.title,
    group: 'matches',
    render: () => {
      const k = [S.saveId, C().season, C().currentDate, C().userPlayerId, (C().fixtures || []).filter((f) => f.played).length].join(':');
      if (k !== key) { key = k; html = ''; setTimeout(() => load(k), 0); }
      return html || '<div class="mx-page"><div class="mx-card mx-empty">' + esc(T('Loading...')) + '</div></div>';
    }
  };
  // the tab exists in a player career only
  const tabs = WINDOW_GROUPS.matches;
  Object.defineProperty(WINDOW_GROUPS, 'matches', { configurable: true, enumerable: true, get: () => (S && S.player ? tabs.concat([['story', 'Career story']]) : tabs) });
})();
