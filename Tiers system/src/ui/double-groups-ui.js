'use strict';
// Groups of eight (Opens, Majors, LCQ, Worlds and the Esports World Cup) drawn as the double-elimination brackets they are:
// upper bracket to two qualified clubs, lower bracket to two more. Replaces the ranking tables; the matches are the game's.
// Injected after ux-awards-ui.js and before u64-ui.js, so the stage tabs of a 64-club Open show it too.
(function () {
  if (window.__doubleGroupsUI || typeof groupsArtHtml !== 'function') return;
  window.__doubleGroupsUI = true;
  const T = (s) => tl(s);
  const st = document.createElement('style');
  st.textContent =
    '.dg{height:100%;min-height:0;overflow:auto;box-sizing:border-box;padding:12px 14px;background:#121316;color:#e8e8ea;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(560px,100%),1fr));gap:12px 36px;align-content:start;text-align:left}' +
    '.dg-fill{position:relative;width:100%;height:100%;min-height:380px}.dg-fill>.dg{position:absolute;inset:0}' +
    '.dg-name{font-size:1.25em;font-weight:700;margin:0 0 8px}' +
    '.dg-part{display:grid;grid-template-columns:repeat(3,minmax(104px,1fr));column-gap:18px;margin-bottom:14px}' +
    '.dg-col{display:flex;flex-direction:column;min-width:0}.dg-h{background:#27282b;text-align:center;padding:5px 4px;font-size:var(--f-small);margin-bottom:8px}' +
    '.dg-body{flex:1;display:flex;flex-direction:column;justify-content:space-around;gap:10px}' +
    '.dg-match{border:1px solid #303136;position:relative}' +
    '.dg-team{display:flex;align-items:center;gap:8px;height:24px;padding-left:8px;font-size:var(--f-small);white-space:nowrap;overflow:hidden}.dg-team+.dg-team{border-top:1px solid #303136}' +
    '.dg-team .dg-crest{width:20px;height:20px;display:flex;align-items:center;justify-content:center;flex:none}.dg-team .dg-crest>*{max-width:20px;max-height:20px}' +
    '.dg-team .dg-n{flex:1;overflow:hidden;text-overflow:ellipsis}.dg-team b{flex:none;width:24px;align-self:stretch;display:flex;align-items:center;justify-content:center;background:#222327;font-weight:500}' +
    '.dg-team.win .dg-n,.dg-team.win b{font-weight:800}.dg-team.mine{background:rgba(46,196,214,.22)}.dg-team.tbd{opacity:.45}' +
    '.dg-col+.dg-col .dg-match::before{content:"";position:absolute;left:-10px;top:50%;width:9px;border-top:2px solid #85868a}';
  document.head.appendChild(st);

  const eights = (e) => !!(e && (e.groups || []).length && e.groups.every((g) => (g.seeds || []).length === 8 && (e.slots || []).some((s) => s.id === g.prefix + '-win1')));

  function groupsHtml(e) {
    const fixtures = new Map((C().fixtures || []).map((f) => [f.id, f])), mine = C().userTeamId;
    const column = (title, rows) => '<div class="dg-col"><div class="dg-h">' + esc(T(title)) + '</div><div class="dg-body">' + rows.join('') + '</div></div>';
    const group = (g, i) => {
      const slot = (key) => (e.slots || []).find((s) => s.id === g.prefix + '-' + key) || {};
      // a side not filled in yet still shows its drawn club
      const side = (s, id, ref) => (id != null ? id : ref && ref.seed != null ? g.seeds[ref.seed] : null);
      const line = (id, wins, won) => {
        const t = id != null ? teamById(id) : null;
        if (!t) return '<div class="dg-team tbd"><span class="dg-crest"></span><span class="dg-n">?</span><b></b></div>';
        return '<div class="dg-team' + (won ? ' win' : '') + (id === mine ? ' mine' : '') + '"><span class="dg-crest">' + crest(t, 'small') + '</span><span class="dg-n">' + esc(t.name) + '</span><b>' + (wins == null ? '' : wins) + '</b></div>';
      };
      const match = (key) => {
        const s = slot(key), a = side(s, s.teamA, s.a), b = side(s, s.teamB, s.b), f = s.fixtureId != null ? fixtures.get(s.fixtureId) : null;
        const wins = (id) => (f && f.played ? (id === f.homeId ? f.homeWins : f.awayWins) : null);
        return '<div class="dg-match">' + line(a, wins(a), s.winner != null && s.winner === a) + line(b, wins(b), s.winner != null && s.winner === b) + '</div>';
      };
      const through = (key) => { const id = slot(key).winner; const t = id != null ? teamById(id) : null;
        return '<div class="dg-match">' + (t ? '<div class="dg-team win' + (id === mine ? ' mine' : '') + '"><span class="dg-crest">' + crest(t, 'small') + '</span><span class="dg-n">' + esc(t.name) + '</span></div>' : '<div class="dg-team tbd"><span class="dg-crest"></span><span class="dg-n">?</span></div>') + '</div>'; };
      return '<div><div class="dg-name">' + esc(T('Group')) + ' ' + esc(g.letter || 'ABCD'[i]) + '</div>' +
        '<div class="dg-part">' + column('Upper Bracket Quarterfinals', ['open1', 'open2', 'open3', 'open4'].map(match)) + column('Upper Bracket Semifinals', ['win1', 'win2'].map(match)) + column('Qualified', ['win1', 'win2'].map(through)) + '</div>' +
        '<div class="dg-part">' + column('Lower Bracket Quarterfinals', ['elim1', 'elim2'].map(match)) + column('Lower Bracket Semifinals', ['dec2', 'dec1'].map(match)) + column('Qualified', ['dec2', 'dec1'].map(through)) + '</div></div>';
    };
    return '<div class="dg">' + e.groups.map(group).join('') + '</div>';
  }
  // fills its panel and scrolls inside it, however tall the two groups are
  const wrap = (html) => '<div class="dg-fill">' + html + '</div>';
  const art = groupsArtHtml;
  groupsArtHtml = function (e) { return eights(e) ? wrap(groupsHtml(e)) : art.apply(this, arguments); }; // eslint-disable-line no-global-assign
  if (typeof standGroupsTableHtml === 'function') {
    const table = standGroupsTableHtml;
    standGroupsTableHtml = function (e) { return eights(e) ? '<div style="max-height:720px;overflow:auto">' + groupsHtml(e) + '</div>' : table.apply(this, arguments); }; // eslint-disable-line no-global-assign
  }
  window.__doubleGroups = { eights, groupsHtml };
})();
