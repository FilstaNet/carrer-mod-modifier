'use strict';
// A Normal Player Career keeps the game's own screens, except the mod features made for every career: Y, the Matches tabs, Fast sim
// and the inbox tabs. The engine side is at the end of wrapEngine (btier-state.js). A player save already made with Tier B or
// the unified pool keeps the whole mod page. Injected after every other UI file; window.__gameFns holds the page's functions
// as they were before them.
(function () {
  const game = window.__gameFns || {};
  const KEEP = [
    'postHtml', 'xProfileHtml', 'xSearchResults', 'xAccountRowHtml', 'xSideHtml', 'xExploreHtml', 'msgActionsHtml', 'xMidHtml', // Y
    'nextMatchBodyHtml', 'recentResultsRowsHtml', 'statsViewHtml', 'honoursViewHtml', // Matches
    'careerDarkButtonHtml', // Fast sim
    'inboxPaneHtml', 'inboxRowsHtml', // inbox
    'betSlipHtml', 'betOpenHtml', // the book's markets
    'groupsArtHtml', 'standGroupsTableHtml' // groups of eight drawn as brackets (double-groups-ui.js)
  ];
  let extended = false; // new-career screen: Normal (the game's 16 clubs) or Extended (the 64-club pool)
  const plain = () => {
    try { const c = S && S.career; return c ? !!S.player && !c.tierB && !c.u64 : preMode === 'player' && !extended; } catch (e) { return false; }
  };
  Object.keys(game).forEach((name) => {
    const own = game[name], mod = window[name];
    if (mod !== own && KEEP.indexOf(name) < 0) window[name] = function () { return (plain() ? own : mod).apply(this, arguments); };
  });
  // new-career screen: Player Career offers the game's own clubs only
  if (typeof preRegionNow !== 'function') return;
  const now = preRegionNow;
  preRegionNow = function () { // eslint-disable-line no-global-assign
    (preRegions || []).forEach((r) => {
      if (!r.modClubs) {
        if (!(r.clubs || []).some((c) => c.game)) return;
        r.modClubs = r.clubs;
        r.gameClubs = r.clubs.filter((c) => c.game).map((c) => Object.assign({}, c, c.game, { u64Rank: 0, orgless: false }));
      }
      const want = preMode === 'player' && !extended ? r.gameClubs : r.modClubs;
      if (r.clubs !== want) { r.clubs = want; preClub = 0; }
    });
    return now.apply(this, arguments);
  };

  // the choice itself: the engine learns it through the betting channel (player-extras.js openToPlayer)
  if (typeof preClubHtml !== 'function' || typeof document === 'undefined') return;
  const send = () => Promise.resolve(window.hub.placeBet({ kind: 'uxc:' + JSON.stringify({ a: 'newmode', ext: extended ? 1 : 0 }) })).catch(() => null);
  const pre = preClubHtml;
  preClubHtml = function () { // eslint-disable-line no-global-assign
    const h = pre.apply(this, arguments);
    if (preMode !== 'player') return h;
    const tabs = [['Normal · 16 clubs', 0], ['Extended · 64 clubs', 1]].map(([n, k]) => '<button type="button" class="ptab' + (Number(extended) === k ? ' active' : '') + '" data-action="player-mode" data-ext="' + k + '">' + n + '</button>').join('');
    // one box for both tab rows: the column is a grid, so a second child there would be squeezed away
    return h.replace(/<div class="pick-left">(<div class="ptabs u64-pick">[\s\S]*?<\/div>)?/, (m, ranks) => '<div class="pick-left"><div><div class="ptabs u64-pick">' + tabs + '</div>' + (ranks || '') + '</div>');
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-action="player-mode"],[data-action="pre-start"]');
    if (!el) return;
    if (el.dataset.action === 'pre-start') { send(); return; } // say it again right before the career is made
    e.stopImmediatePropagation(); e.preventDefault();
    extended = el.dataset.ext === '1'; preClub = 0;
    send().then((r) => {
      if (extended && !(r && r.ok)) { extended = false; if (typeof showToast === 'function') showToast('Extended is not available here.', 'error'); }
      render();
    });
  }, true);
})();
