// Screens of the unified 64-team system (UNIFIED64_PLAN.md, phase 7). Injected after ux-awards-ui.js; everything is inert in other careers.
//  club select: Top 32 / Top 33-64 tabs, rank and Orgless under the name · standings: cut lines on the 1-64 table
//  Open: Play-In / Swiss / Groups / Playoffs tabs (the graphics of the first two come from ux-awards-ui.js) · board: Orgless and the unified targets
(function () {
  'use strict';
  if (window.__u64UI) return;
  if (typeof C !== 'function' || typeof render !== 'function') return;
  window.__u64UI = true;

  const u = () => { try { return (C() && C().u64) || null; } catch (e) { return null; } };
  const T = (s, p) => esc(tl(s, p));

  const st = document.createElement('style');
  st.textContent = '.pick-club-name:has(.u64-tag){flex-direction:column}.u64-pick{display:flex;flex:none;gap:6px;margin:0 0 6px}.u64-pick .ptab{cursor:pointer;color:var(--pre-ink,#14171a);opacity:.6}.u64-pick .ptab.active{opacity:1}' +
    '.u64-tag{display:block;margin-top:4px;font-size:var(--f-small);font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.75}.u64-tag b{color:var(--accent,var(--red))}' +
    '.tbl td.pos.u64-major{box-shadow:inset 3px 0 0 #1fa05a}.tbl td.pos.u64-top32{box-shadow:inset 3px 0 0 #2f6fe0}.tbl tr.u64-line td{border-bottom:2px solid #2f6fe0}' +
    '.u64-body.u64-scroll{overflow:auto;min-height:0}.u64-body.u64-scroll .gfx{position:static;inset:auto;height:auto;min-height:100%;overflow:visible;width:100%;box-sizing:border-box}.u64-stages{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}.u64-stages .ptab{cursor:pointer}.u64-staged{display:flex;flex-direction:column;width:100%;height:100%;min-height:0}.u64-body{position:relative;flex:1;min-height:420px}' +
    '.u64-card{padding:12px 14px;line-height:1.45}.u64-card h4{margin:0 0 6px;text-transform:uppercase}.u64-offer{padding:10px 0;border-top:1px solid color-mix(in srgb,currentColor 18%,transparent)}';
  document.head.appendChild(st);

  // ---------- club select ----------
  if (typeof preClubHtml === 'function') {
    let half = 0; // 0: ranks 1-32, 1: ranks 33-64
    const unified = () => !!(typeof preRegionNow === 'function' && preRegionNow() && ((preRegionNow().clubs || [])[0] || {}).u64Rank);
    const inHalf = (c) => (c.u64Rank > 32 ? 1 : 0) === half;
    const origPre = preClubHtml;
    preClubHtml = function () { // eslint-disable-line no-global-assign
      if (!unified()) return origPre.apply(this, arguments);
      const clubs = preRegionNow().clubs;
      if (!clubs[preClub] || !inHalf(clubs[preClub])) preClub = Math.max(0, clubs.findIndex(inHalf));
      const c = clubs[preClub];
      let h = origPre.apply(this, arguments);
      const tabs = '<div class="ptabs u64-pick">' + [['Top 32', 0], ['Top 33–64', 1]].map(([n, k]) => '<button type="button" class="ptab' + (half === k ? ' active' : '') + '" data-action="u64-half" data-half="' + k + '">' + T(n) + '</button>').join('') + '</div>';
      h = h.replace('<div class="pick-left">', '<div class="pick-left">' + tabs);
      h = h.replace(/(<div class="pick-club-name">[\s\S]*?)(<\/div>)/, (m, a, z) => a + '<span class="u64-tag">' + T('Top {n}', { n: c.u64Rank }) + (c.orgless ? ' · <b>' + T('Orgless') + '</b>' : '') + '</span>' + z);
      // an Orgless club has no board: say so instead of the five expectations
      if (c.orgless && preMode === 'player') h = h.replace(/(<div class="pick-mid"[^>]*>)/, (m, open) => open + '<div class="u64-card"><h4>' + T('No organisation') + '</h4><p>' + T('A small club with little money. Two Top 32 finishes in one season earn it an organisation.') + '</p></div>');
      else if (c.orgless) h = h.replace(/(<div class="pick-mid"[^>]*>)[\s\S]*?(?=<div class="pick-right")/, (m, open) => open + '<div class="u64-card"><h4>' + T('No organisation') + '</h4><p>' + T('No board and no sacking. No staff or facilities. You sign players and pay their wages from your own money.') + '</p><p>' + T('Reach the Top 32 of an Open twice in one season and sponsors make you offers.') + '</p></div></div>');
      return h;
    };
    document.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-action="u64-half"],[data-action="pre-club"]');
      if (!el || !unified()) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const clubs = preRegionNow().clubs;
      if (el.dataset.action === 'u64-half') { half = Number(el.dataset.half); preClub = clubs.findIndex(inHalf); }
      else { const idx = clubs.map((c, i) => (inHalf(c) ? i : -1)).filter((i) => i >= 0), at = Math.max(0, idx.indexOf(preClub)); preClub = idx[(at + idx.length + (parseInt(el.dataset.step, 10) || 1)) % idx.length]; }
      render();
    }, true);
  }

  // ---------- standings: one table of 64, Major places and the Top 32 line ----------
  if (typeof standingsTableHtml === 'function') {
    const orig = standingsTableHtml;
    standingsTableHtml = function (limit) { // eslint-disable-line no-global-assign
      const h = orig.apply(this, arguments), x = u();
      if (!x || h.indexOf('<th>' + tl('Opens') + '</th>') < 0) return h;
      const slots = (x.slots || {})[C().userRegion] || 0;
      const marked = h.replace(/<tr class="([^"]*)"([^>]*)>(\s*)<td class="pos">(\d+)<\/td>/g, (m, cls, attrs, ws, n) => {
        const p = Number(n);
        return '<tr class="' + cls + (p === 32 ? ' u64-line' : '') + '"' + attrs + '>' + ws + '<td class="pos' + (p <= slots ? ' u64-major' : p <= 32 ? ' u64-top32' : '') + '">' + n + '</td>';
      });
      return limit ? marked : marked + '<div class="tbl-note">' + T('Green: the {n} Major places. Blue: the Top 32, seeded highest in the next Play-In.', { n: slots }) + '</div>';
    };
  }

  // ---------- Challenger Cup: the game's group tables show 4 groups (A-D), the cup has 8 ----------
  if (typeof standGroupsTableHtml === 'function') {
    const orig = standGroupsTableHtml;
    standGroupsTableHtml = function (e) { // eslint-disable-line no-global-assign
      if (!u() || !e || e.kind !== 'challenger' || (e.groups || []).length <= 4) return orig.apply(this, arguments);
      if (typeof GROUP_LETTERS === 'object' && GROUP_LETTERS.length === 4) GROUP_LETTERS.push('E', 'F', 'G', 'H');
      const second = orig.call(this, { ...e, groups: e.groups.slice(4) }).replace(/(<div class="sb-grouphead">[^<]*?)([A-D])(<\/div>)/g, (m, a, l, z) => a + 'EFGH'['ABCD'.indexOf(l)] + z);
      return orig.call(this, { ...e, groups: e.groups.slice(0, 4) }) + second;
    };
  }

  // ---------- Challenger Cup knockout: 16 clubs need height. Drawn at its natural shape (scrolls), and the Home gives it the whole right column ----------
  st.textContent += '.gfx-groups:has(.gfx-group:nth-child(5)){overflow:auto}'; // 8 groups are taller than the card
  st.textContent += '.u64-bracket{height:100%;min-height:0;overflow:auto}.u64-bracket .gfx{position:static;inset:auto;height:auto;min-height:100%;overflow:visible;width:100%;min-width:820px;box-sizing:border-box}.stand-card .u64-bracket{height:auto;max-height:calc(100vh - 345px)}';
  if (typeof bracketArtHtml === 'function') {
    const orig = bracketArtHtml;
    bracketArtHtml = function (e) { // eslint-disable-line no-global-assign
      const h = orig.apply(this, arguments);
      return u() && e && e.kind === 'challenger' && (e.slots || []).length ? '<div class="u64-bracket">' + h + '</div>' : h;
    };
  }
  if (typeof homeHtml === 'function' && typeof trainingTileHtml === 'function' && typeof liveEvent === 'function') {
    const orig = homeHtml;
    homeHtml = function () { // eslint-disable-line no-global-assign
      const h = orig.apply(this, arguments), e = u() ? liveEvent() : null;
      if (!e || e.kind !== 'challenger' || e.stage !== 'playoffs') return h;
      const tile = trainingTileHtml(), at = h.lastIndexOf(tile), right = /\s*<\/div>\s*<div class="home-right">/;
      if (at < 0 || !right.test(h.slice(0, at))) return h;
      return (h.slice(0, at) + h.slice(at + tile.length)).replace(right, (m) => tile + m); // training moves to the left column
    };
  }

  // ---------- the four stages of an Open ----------
  const picked = {}; // event id -> stage the user chose
  const STAGES = [['playin', 'Play-In'], ['swiss', 'Swiss'], ['groups', 'Groups'], ['playoffs', 'Playoffs']];
  const partOf = (e, playin) => ((C().uxMajors && C().uxMajors.events) || []).find((x) => x.swiss && !!x.playin === playin && x.openId === e.id && x.region === C().userRegion) || null;
  const isOpen = (e) => !!(u() && e && e.kind === 'open' && partOf(e, false));
  const current = (e) => {
    const pi = partOf(e, true), sw = partOf(e, false);
    if (e.stage === 'playoffs' || e.stage === 'done') return 'playoffs';
    if (e.stage === 'groups' && (e.groups || []).length) return 'groups';
    return pi && pi.stage !== 'done' ? 'playin' : sw.stage !== 'done' ? 'swiss' : 'groups';
  };
  if (typeof groupsArtHtml === 'function' && typeof bracketArtHtml === 'function') {
    const oGroups = groupsArtHtml, oBracket = bracketArtHtml;
    const note = (s) => '<div class="btier-empty">' + T(s) + '</div>';
    const staged = (e, extra) => {
      // the event panel draws the bracket in its own section below: no Playoffs tab there, or it shows twice
      const stages = inPanel ? STAGES.slice(0, 3) : STAGES;
      let now = current(e), at = picked[e.id] || now;
      if (inPanel && at === 'playoffs') at = 'groups';
      const part = at === 'playin' || at === 'swiss' ? partOf(e, at === 'playin') : null;
      let body;
      if (at === 'playin' || at === 'swiss') body = part && (part.sw || []).length ? window.__uxOpenSwiss.gfx(e, part) : note('The draw is made two days before the start.');
      else if (at === 'groups') body = (e.groups || []).length ? oGroups.call(null, e) : note('The groups are drawn when the Swiss stage is over.');
      else body = (e.slots || []).length && (e.stage === 'playoffs' || e.stage === 'done') ? oBracket.call(null, e, extra) : note('The playoffs start after the group stage.');
      return '<div class="u64-staged"><span class="ptabs u64-stages">' + stages.map(([k, n]) => '<button type="button" class="ptab' + (at === k ? ' active' : '') + '" data-action="u64-stage" data-eid="' + e.id + '" data-stage="' + k + '">' + T(n) + '</button>').join('') + '</span><div class="u64-body' + (part ? ' u64-scroll' : '') + '">' + body + '</div></div>';
    };
    // the Season panel asks for the groups and then the bracket: the stages sit where the groups are, the bracket call stays the game's
    groupsArtHtml = function (e) { return isOpen(e) ? staged(e) : oGroups.apply(this, arguments); }; // eslint-disable-line no-global-assign
    let inPanel = false; // the event panel keeps its own bracket section under the stages
    if (typeof eventPanelHtml === 'function') { const oPanel = eventPanelHtml; eventPanelHtml = function () { inPanel = true; try { return oPanel.apply(this, arguments); } finally { inPanel = false; } }; } // eslint-disable-line no-global-assign
    bracketArtHtml = function (e, a2) { return !inPanel && isOpen(e) && e.stage === 'playoffs' ? staged(e, a2) : oBracket.apply(this, arguments); }; // eslint-disable-line no-global-assign
    // the full Standings window builds its event panel itself (groups table + bracket): show the staged view there too
    if (typeof standLeftHtml === 'function') {
      const oLeft = standLeftHtml;
      standLeftHtml = function () { // eslint-disable-line no-global-assign
        const e = standViewNow() === 'event' ? standEvent() : null;
        return e && isOpen(e) ? '<div style="height:100%;min-height:0">' + staged(e) + '</div>' : oLeft.apply(this, arguments);
      };
    }
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest && ev.target.closest('[data-action="u64-stage"]');
      if (!el) return;
      ev.stopImmediatePropagation(); ev.preventDefault();
      picked[el.dataset.eid] = el.dataset.stage;
      if (typeof standWindowOpen !== 'undefined' && standWindowOpen && typeof renderWindows === 'function') renderWindows(); else render();
    }, true);
  }

  // ---------- board ----------
  const board = () => (u() && S && S.board && S.board.u64) || null;
  const mine = () => teamById(C().userTeamId);
  const signCount = () => { const t = mine(), c = t && t.u64Top32; return c && c.season === C().season ? c.n : 0; };
  const offers = () => { const d = u() && u().offers; return d && C().currentDate <= d.expires && (mine() || {}).orgless ? d : null; };
  const orglessText = () => (offers() ? T('Sponsor offers waiting: {n}. Open the Board to choose.', { n: offers().list.length }) : T('Orgless: no board. Top 32 finishes this season: {n} of 2.', { n: signCount() }));
  const button = (label, act, id) => '<button type="button" class="btn" data-action="u64-offer" data-a="' + act + '" data-id="' + (id || '') + '">' + T(label) + '</button>';
  const offersHtml = (d) => '<h4>' + T('Sponsor offers') + '</h4><p>' + T('Sign one by {d}, or stay without an organisation.', { d: d.expires }) + '</p>' + d.list.map((o) => '<div class="u64-offer"><h4>' + T(o.name) + ' ' + '★'.repeat(o.stars) + '</h4><p>' + T('{g} on signing · {b} for each split on target', { g: fmtMoney(o.grant), b: fmtMoney(o.bonus) }) + '<br>' + T('At two of the three Opens in each split: {goal}.', { goal: o.goal }) + '</p>' + button('Sign', 'accept', o.id) + '</div>').join('') + '<p>' + button('Stay without an organisation', 'decline') + '</p>';
  const goalText = (b) => (b.orgless ? orglessText() : T('At two of the three Opens in each split: {goal}.', { goal: b.goal }));
  if (typeof boardTileHtml === 'function') {
    const orig = boardTileHtml;
    boardTileHtml = function () { // eslint-disable-line no-global-assign
      const b = board(), h = orig.apply(this, arguments);
      if (!b) return h;
      const open = h.match(/^<[^>]+>/);
      return (open ? open[0] : '<div class="card">') + '<div class="card-h">' + T('Board') + '</div><div class="card-b u64-card">' + goalText(b) + (b.orgless ? '' : '<br><small>' + T('Pressure {p} of {max}', { p: S.board.pressure || 0, max: S.board.sackAt }) + '</small>' + (b.review ? '<br><small><b>' + T('The organisation is reviewing its commitment: finish the season in the Top 48 and out of debt.') + '</b></small>' : '')) + '</div></div>';
    };
  }
  // the game draws the Domestic Success targets itself; only what it can not know is added (Orgless clubs get their own window below)
  if (typeof boardDetailHtml === 'function' && typeof bdRow === 'function') {
    const orig = boardDetailHtml;
    boardDetailHtml = function (d, key) { // eslint-disable-line no-global-assign
      const h = orig.apply(this, arguments), x = u() && d && d.u64;
      if (!x || x.orgless || key !== 'domestic') return h;
      if (!d.domestic.judged) return h.replace(T('The board judges you at the Majors this season. The Opens are the road there.'), () => T('Your targets start with the next split.'));
      return x.level === 'entry' ? h.replace('<div class="bd-list">', () => '<div class="bd-list">' + bdRow('none', T('A Top 16 finish in that Open’s Challenger Cup also counts.'), null)) : h;
    };
  }
  // an Orgless club has no board: the Board window says so instead of showing the five objectives
  const noBoard = () => { try { return !!(u() && !isPlayerMode() && (mine() || {}).orgless); } catch (e) { return false; } };
  if (typeof boardWindowHtml === 'function') {
    const orig = boardWindowHtml;
    boardWindowHtml = function () { // eslint-disable-line no-global-assign
      if (!noBoard()) return orig.apply(this, arguments);
      return '<div class="two-blocks fac-screen board-screen"><button class="ow-close tb-close" data-action="big-close" aria-label="' + T('Close') + '">&times;</button><div class="tb-light"><div class="tb-col"><div class="tb-title">' + T('No board') + '</div><div class="fac-sub">' + T('{club} have no organisation: nobody sets objectives, and you cannot be sacked.', { club: mine().name }) + '</div></div></div>' +
        '<div class="tb-dark"><div class="tb-scroll"><div class="u64-card">' + (offers() ? offersHtml(offers()) : '<h4>' + T('How to get an organisation') + '</h4><p>' + orglessText() + '</p><p>' + T((u() || {}).market === false ? 'Reach the Top 32 of an Open twice in one season. Sponsor offers arrive at the start of the next season.' : 'Reach the Top 32 of an Open twice in one season: sponsor offers arrive at once, and again at the start of the next season.') + '</p>') + '</div></div></div></div>';
    };
  }

  let busy = false;
  document.addEventListener('click', async (e) => {
    const el = e.target.closest && e.target.closest('[data-action="u64-offer"]');
    if (!el) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (busy) return; busy = true;
    try {
      const r = await window.hub.placeBet({ kind: 'u64:' + JSON.stringify({ a: el.dataset.a, id: el.dataset.id }), ref: 0, teamId: 0, stake: 0 });
      if (r && r.ok) S = r; else showToast((r && r.error) || 'That is not possible.'); // eslint-disable-line no-global-assign
    } finally { busy = false; }
    if (typeof renderWindows === 'function') renderWindows();
    render();
  }, true);

  // the top bar's board line
  const oRender = render;
  render = function () { // eslint-disable-line no-global-assign
    const r = oRender.apply(this, arguments);
    try {
      const b = board();
      if (b) for (const el of document.querySelectorAll('body *')) if (!el.children.length && /no event targets this season/i.test(el.textContent)) el.textContent = tl(b.orgless ? 'Board: Orgless, no board' : 'Board: targets start next split');
    } catch (e) { /* label only */ }
    return r;
  };

  try { render(); } catch (e) { /* no career open yet */ }
})();
