'use strict';
// Player Career screens for betting and content creators (engine: engine/player-extras.js). Injected after
// player-vanilla-ui.js, so it wraps whichever version of each screen the career ended up with.
(function () {
  if (window.__playerExtrasUI) return;
  if (typeof homeHtml !== 'function' || typeof betBook !== 'function' || typeof xRailHtml !== 'function' || typeof isPlayerMode !== 'function') return;
  window.__playerExtrasUI = true;
  const wrap = (name, make) => { if (typeof window[name] === 'function') window[name] = make(window[name]); };
  // draw one screen the way a manager sees it
  const asManager = (fn, self, args) => {
    const real = window.isPlayerMode;
    window.isPlayerMode = () => false;
    try { return fn.apply(self, args); } finally { window.isPlayerMode = real; }
  };

  const HELLO = 'Hey! I would love to work with you. Any interest in talking?';
  // Home: a Betting tile under the Notifications panel (where a manager has Scrims), so notifications give up some height
  const st = document.createElement('style');
  // Notifications keep their list (shorter on a low window) and the column simply grows, so Training moves down instead of the list being cut
  st.textContent = '.home-pair>.sc-col{display:flex;flex-direction:column;gap:16px;min-width:0}.sc-col.pt-bet-col>.notif-card{flex:1 0 auto}.sc-col.pt-bet-col .notif{height:clamp(215px,23vh,260px);overflow-y:auto}.sc-col>.pt-bet{flex:none}' +
    '.pt-bet .card-b{display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:0}.pt-bet b{font-size:1.05em}';
  document.head.appendChild(st);
  const betTile = () => {
    const b = betBook(), open = (b.cards || []).length;
    return '<div class="card fifa clickable pt-bet" data-action="see-all" data-key="bets" role="button" tabindex="0"><div class="card-h">' + esc(tl('Betting')) + '</div><div class="card-b"><span>' +
      esc(tl('Your money: {money}', { money: fmtMoney(b.budget || 0) })) + '</span><b>' + esc(open ? tl('{n} to bet on', { n: open }) : tl('Nothing to bet on yet')) + '</b></div></div>';
  };
  wrap('homeHtml', (orig) => function () {
    const h = orig.apply(this, arguments);
    if (!S || !S.player || typeof notificationsCardHtml !== 'function') return h;
    const n = notificationsCardHtml();
    return n && h.indexOf(n) >= 0 ? h.replace(n, () => '<div class="sc-col pt-bet-col">' + n + betTile() + '</div>') : h;
  });
  // the book speaks of the player's money
  ['betsWindowHtml', 'betSlipHtml', 'betOpenHtml'].forEach((name) => wrap(name, (orig) => function () {
    const h = orig.apply(this, arguments);
    if (!isPlayerMode() || !h) return h;
    const money = fmtMoney(betBook().budget);
    return h.split(esc(tl('Transfer budget {money}', { money }))).join(esc(tl('Your money: {money}', { money })));
  }));

  // Y: the Chat page, the Message / Signed buttons and the offer box
  wrap('xRailHtml', (orig) => function () { return asManager(orig, this, arguments); });
  wrap('xCreatorBtnHtml', (orig) => function () { return asManager(orig, this, arguments); });
  wrap('xScreenHtml', (orig) => function () {
    return isPlayerMode() && xView === 'chat' ? asManager(orig, this, arguments) : orig.apply(this, arguments);
  });
  wrap('xChatFootHtml', (orig) => function () {
    // S.player, not isPlayerMode(): the Chat page around this is drawn the manager's way
    if (!S.player || !S.econ) return orig.apply(this, arguments);
    // a week of salary, less the creators already signed (the same figure the engine allows)
    const signed = ((S.social || {}).creators || []).reduce((a, c) => a + (c.signed || 0), 0);
    const room = Math.max(0, Math.floor((S.player.shop.salary || 0) * 12 / 52) - signed);
    const own = S.econ.wageRoom;
    S.econ.wageRoom = room;
    try {
      return orig.apply(this, arguments)
        .split(tl('Hey! We would love to have you on board. Any interest in talking?')).join(esc(tl(HELLO)))
        .split(tl('Wage budget left: {money} / week', { money: fmtMoney(room) })).join(esc(tl('From your own pay: {money} / week free', { money: fmtMoney(room) })))
        .split(tl('Increase the wage budget to accept this request.')).join(esc(tl('That is more than your pay covers.')));
    } finally { S.econ.wageRoom = own; }
  });
  wrap('xAnalyticsHtml', (orig) => function () {
    const h = orig.apply(this, arguments);
    return isPlayerMode() ? h.split(tl('No creators signed. Message one from Chat and their following counts with the squad.')).join(esc(tl('No creators signed. Message one from Chat: they cost part of your pay and bring you followers.'))) : h;
  });
  try { render(); } catch (e) { /* no career open yet */ }
})();
