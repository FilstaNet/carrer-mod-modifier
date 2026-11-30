// Sponsor contracts (engine/ux-deals.js): a short checklist on the Office's Board card and a window to choose a proposal or to see
// where the signed contract stands. Manager careers only; reads state.uxDeals and answers through the 'uxd:' channel.
(function () {
  'use strict';
  if (window.__deals) return;
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const money = (n) => (typeof fmtMoney === 'function' ? fmtMoney(n) : n);

  // ---------- pieces (pure: career in, HTML out) ----------
  const offersOf = (c) => { const o = c.uxDeals && c.uxDeals.offers; return o && o.teamId === c.userTeamId && c.currentDate <= o.expires ? o : null; };
  const dealOf = (c) => { const d = c.uxDeals && c.uxDeals.deal; return d && d.teamId === c.userTeamId ? d : null; };
  const mark = (c) => (c.failed ? ['✕', 'bad'] : c.done ? ['✓', 'good'] : ['○', '']);
  const button = (label, extra) => '<button type="button" class="btn sm" data-deal="open"' + (extra || '') + '>' + h(label) + '</button>';
  function tile(c) {
    const o = offersOf(c), d = dealOf(c);
    if (o) return '<div class="dl-tile"><b>' + h(T('Sponsor proposals: {n}', { n: o.list.length })) + '</b><span>' + h(T('Sign one by {d}', { d: o.expires })) + '</span>' + button(T('View')) + '</div>';
    if (!d) return '';
    const head = '<div class="dl-head"><b>' + h(d.name) + '</b>' + button(T('Contract')) + '</div>';
    if (d.status !== 'active') return '<div class="dl-tile">' + head + '<span>' + h(T('The contract has ended.')) + '</span></div>';
    return '<div class="dl-tile">' + head + d.clauses.map((x) => { const [icon, cls] = mark(x); return '<span class="dl-line ' + cls + '" title="' + h(T(x.text) + ' (' + x.now + ')') + '">' + icon + ' ' + h(T(x.text)) + '</span>'; }).join('') + '</div>';
  }
  const list = (clauses, withBonus) => '<ul class="dl-list">' + clauses.map((x) => '<li><span>' + h(T(x.text)) + '</span>' + (withBonus ? '<b>' + h(money(x.bonus)) + '</b>' : '') + '</li>').join('') + '</ul>';
  function proposals(o) {
    return '<p>' + h(T('Sign one by {d}, or none. The base is paid 40% on signing, 30% after split 1 and 30% at the season’s end.', { d: o.expires })) + '</p><div class="dl-cards">' + o.list.map((x) =>
      '<section class="dl-card"><h4>' + h(x.name) + '</h4><div class="dl-kind">' + h(T(x.title)) + '</div><div class="dl-money">' + h(money(x.base)) + '<small>' + h(T('up to {b} in bonuses', { b: money(x.clauses.reduce((a, c) => a + c.bonus, 0)) })) + '</small></div>' +
      '<h5>' + h(T('Must keep, or the contract ends')) + '</h5>' + list(x.clauses.filter((c) => c.hard)) + '<h5>' + h(T('Bonuses')) + '</h5>' + list(x.clauses.filter((c) => !c.hard), true) +
      '<button type="button" class="btn primary" data-deal="sign" data-id="' + h(x.id) + '">' + h(T('Sign')) + '</button></section>').join('') + '</div>' +
      '<p class="dl-note">' + h(T('A sponsor also walks away after a betting integrity ruling, or if Y turns on the club (reputation -5).')) + '</p><button type="button" class="btn ghost" data-deal="decline">' + h(T('Sign none this season')) + '</button>';
  }
  function standing(d) {
    return '<h3>' + h(d.name) + ' · ' + h(T(d.title)) + '</h3><p>' + h(T('Base {b} · paid so far {p}', { b: money(d.base), p: money(d.paid) })) + '</p>' +
      (d.status === 'ended' ? '<p class="dl-line bad"><b>' + h(T('Ended: {why}', { why: d.reason })) + '</b></p>' : '') +
      '<table class="tbl dl-tbl"><thead><tr><th></th><th>' + h(T('Clause')) + '</th><th>' + h(T('Now')) + '</th><th>' + h(T('Bonus')) + '</th></tr></thead><tbody>' + d.clauses.map((x) => { const [icon, cls] = mark(x);
        return '<tr><td class="dl-line ' + cls + '">' + icon + '</td><td>' + h(T(x.text)) + '</td><td>' + h(x.now) + '</td><td>' + (x.hard ? h(T('ends it if failed')) : h(money(x.bonus))) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="dl-note">' + h(T('A sponsor also walks away after a betting integrity ruling, or if Y turns on the club (reputation -5).')) + '</p>';
  }
  function body(c) {
    const o = offersOf(c), d = dealOf(c), past = ((c.uxDeals || {}).past || []).slice().reverse();
    const now = o ? proposals(o) : d ? standing(d) : '<p>' + h(T('No contract this season. Proposals arrive before the season’s first Open.')) + '</p>';
    return now + (past.length ? '<h5>' + h(T('Earlier contracts')) + '</h5><ul class="dl-list">' + past.map((p) => '<li><span>' + h(T('Season {n}', { n: p.season }) + ' · ' + p.name + ' · ' + T(p.status === 'done' ? 'completed' : 'ended early')) + '</span><b>' + h(money(p.paid)) + '</b></li>').join('') + '</ul>' : '');
  }

  window.__deals = { tile, body };

  // ---------- in the game ----------
  if (typeof document === 'undefined') return;
  const css = document.createElement('style');
  css.textContent = '.dl-tile{display:flex;flex-direction:column;gap:2px;padding:6px 12px 10px;border-top:1px solid var(--rule);font-size:var(--f-small);min-width:0}.dl-tile .btn{align-self:flex-start}.dl-head{display:flex;align-items:center;justify-content:space-between;gap:8px}' +
    '.dl-line{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dl-line.good{color:var(--green)}.dl-line.bad{color:var(--red)}.dl-tbl .dl-line{font-weight:800}' +
    '.dl-modal{width:94vw;max-width:1060px;text-align:left}.dl-body{max-height:64vh;overflow:auto;padding-right:6px}.dl-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin:10px 0}' +
    '.dl-card{display:flex;flex-direction:column;gap:6px;padding:14px 16px;border:1px solid var(--rule);border-radius:var(--r-sm,8px)}.dl-card h4{margin:0;text-transform:uppercase}.dl-card h5,.dl-body h5{margin:8px 0 0;text-transform:uppercase;letter-spacing:.08em;color:var(--accent,var(--red))}' +
    '.dl-kind{font-weight:800;letter-spacing:.12em;text-transform:uppercase;font-size:var(--f-micro);opacity:.7}.dl-money{font-size:var(--f-screen,24px);font-weight:800}.dl-money small{display:block;font-size:var(--f-small);font-weight:600;opacity:.75}.dl-card .btn{margin-top:auto}' +
    '.dl-list{list-style:none;margin:0;padding:0}.dl-list li{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--rule)}.dl-list b{white-space:nowrap}.dl-tbl{width:100%}.dl-tbl th,.dl-tbl td{text-align:left}.dl-note{opacity:.75;font-size:var(--f-small)}';
  document.head.appendChild(css);

  const career = () => { try { return typeof isPlayerMode === 'function' && isPlayerMode() ? null : C(); } catch (e) { return null; } };
  if (typeof boardTileHtml === 'function') {
    const orig = boardTileHtml;
    boardTileHtml = function () { // eslint-disable-line no-global-assign
      const html = orig.apply(this, arguments), c = career(), extra = c ? tile(c) : '';
      return extra ? html.replace(/<\/div>\s*$/, () => extra + '</div>') : html; // inside the tile, under the board's own lines
    };
  }
  const draw = () => { const el = document.querySelector('.dl-modal .dl-body'); if (el) el.innerHTML = body(C()); };
  function open() {
    if (typeof showModal !== 'function') return;
    showModal('<div class="modal dl-modal"><div class="modal-h">' + h(T('Sponsor contracts')) + '</div><div class="modal-b"><div class="dl-body" tabindex="0"></div><div class="btnrow"><button class="btn" data-action="close-modal">' + h(T('Close')) + '</button></div></div></div>');
    draw();
  }
  let busy = false;
  // on window, before the page's own handlers: the Board card around the button opens the Board window on a click
  window.addEventListener('click', async (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-deal]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (b.dataset.deal === 'open') return void open();
    if (busy) return; busy = true;
    try {
      const r = await window.hub.placeBet({ kind: 'uxd:' + JSON.stringify({ a: b.dataset.deal, id: b.dataset.id }), ref: 0, teamId: 0, stake: 0 });
      if (r && r.ok) { S = r; if (typeof render === 'function') render(); } // eslint-disable-line no-global-assign
      else if (typeof showToast === 'function') showToast((r && r.error) || T('That is not possible.'), 'error');
      draw();
    } catch (err) { console.error(err); } finally { busy = false; }
  }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
