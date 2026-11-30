// The Player Career's Agency tab, redrawn: every panel shows what its window holds instead of art alone. The same five panels,
// the same windows behind them (data-action as the game's own); only what the page already has is shown. Every player career.
(function () {
  'use strict';
  if (window.__agency || typeof agencyHtml !== 'function') return;
  window.__agency = true;
  const pct = (n) => Math.round(n * 100) + '%';
  const open = (key) => ' data-action="see-all" data-key="' + key + '" role="button" tabindex="0"';
  const panel = (title, cls, attrs, body) => fifaPanelHtml({ title: tl(title), cls: 'agency-panel ' + cls, attrs, body: '<div class="agy2">' + body + '</div>' });
  const big = (value, of) => '<div class="agy2-big">' + value + (of ? '<small>/ ' + of + '</small>' : '') + '</div>';
  const note = (text) => '<p class="agy2-note">' + text + '</p>';
  // a row of a list: the figure on the left, who or what, and what a click does
  const row = (mark, name, sub, end, cls, attrs) => '<div class="agy2-row' + (cls ? ' ' + cls : '') + '" title="' + (name + ' - ' + sub).replace(/<[^>]*>/g, '') + '"' + (attrs || '') + '><b class="agy2-mark">' + mark + '</b><span class="agy2-who"><b>' + name + '</b><span>' + sub + '</span></span><em>' + (end || '') + '</em></div>';
  const rows = (list) => '<div class="agy2-list">' + list.join('') + '</div>';
  const locked = (title, need, have, of, share, text) => panel(title, 'agy-locked', '',
    '<div class="agy2-mid"><div class="agy2-lock"><i aria-hidden="true">&#128274;</i><div><span>' + tl('Locked') + '</span><b>' + need + '</b></div></div>' + big(have, of) +
    '<div class="agy2-bar" style="--p:' + Math.max(0, Math.min(100, Math.round(share * 100))) + '%"></div>' + note(text) + '</div>');

  agencyAgentsPanelHtml = function () { // eslint-disable-line no-global-assign
    const chat = S.careerChat || {}, list = chat.agents || [];
    const takers = list.filter((a) => a.willTake && !a.current).length;
    const head = chat.agent ? '<div class="agy2-count"><b>' + pct(chat.agent.cut) + '</b><span>' + tl('Your agent') + '</span></div>'
      : '<div class="agy2-count"><b>' + takers + '</b><span>' + tl('Will take you') + '</span></div>';
    const order = list.slice().sort((a, b) => (!!b.current - !!a.current) || (!!b.willTake - !!a.willTake));
    return panel('Agents', 'clickable agy-agents-panel', open('agents'), '<div class="agy2-art agy-cars">' + head + '</div>' + rows(order.map((a) =>
      row(pct(a.cut), esc(a.name), a.willTake || a.current ? esc(a.agency) : esc(agentNeedText(a)), a.current ? '&#10003;' : a.willTake ? '' : '&#128274;',
        a.current ? 'on' : a.willTake ? '' : 'shut', ' data-agy-agent="' + esc(a.tier) + '"'))));
  };

  agencyCoachPanelHtml = function () { // eslint-disable-line no-global-assign
    const co = S.player && S.player.coaches;
    if (!co) return panel('Coach', '', '', '');
    if (!co.open) {
      const rating = (S.player && S.player.rating) || 0;
      return locked('Coach', tl('Reach rating {n}', { n: co.need }), rating, co.need, rating / co.need,
        tl('{n} more rating points and a coach will work with you: every XP you earn counts more.', { n: Math.max(0, co.need - rating) }));
    }
    const now = co.current;
    const head = '<div class="agy2-top"><div><span class="agy2-k">' + tl(now ? 'Your coach' : 'No coach') + '</span><div class="agy2-name">' + (now ? esc(now.name) : tl('Pick one')) + '</div><span class="agy2-sub">' +
      (now ? esc(now.title) + (now.since ? ' &middot; ' + tl('since {date}', { date: esc(fmtDateShort(now.since)) }) : '') : tl('Your money: {money}', { money: esc(fmtMoney(co.balance || 0)) })) + '</span></div>' + (now ? big(esc(String(now.xp)) + 'x', 'XP') : '') + '</div>';
    return panel('Coach', 'clickable agy-coach-panel', open('coaches'), head + '<div class="agy2-art agy-car" aria-hidden="true"></div>' + rows((co.coaches || []).map((c) =>
      row(esc(String(c.xp)) + 'x', esc(c.name), esc(c.title), c.current ? tl('Yours') + ' &rsaquo;' : c.below ? '' : esc(fmtMoney(c.cost)),
        c.current ? 'on' : c.below ? 'shut' : '', ' data-agy-coach="' + esc(c.tier) + '"'))));
  };

  agencyContractPanelHtml = function () { // eslint-disable-line no-global-assign
    const c = S.player && S.player.contract;
    if (!c || c.clubId == null) {
      const free = S.player && S.player.freeAgency;
      return panel('Contract', '', '', '<div class="agy2-mid">' + '<div class="agy2-name">' + tl('No club') + '</div>' +
        note(free ? tl('{n} club offers are waiting.', { n: (free.offers || []).length }) : tl('You have no club, so there is no contract.')) + '</div>');
    }
    const box = (label, kind) => {
      const v = (c.clauses || {})[kind], shut = !v && c.bonusOpen && c.bonusOpen[kind] && !c.bonusOpen[kind].open;
      return '<div><span>' + tl(label) + '</span><b' + (shut ? ' class="shut">&#128274; ' + tl('Rating {n}', { n: c.bonusOpen[kind].at }) : '>' + (v ? esc(fmtFullMoney(v)) : tl('None'))) + '</b></div>';
    };
    const line = (k, v) => '<div><span>' + tl(k) + '</span><b>' + v + '</b></div>';
    const st = S.player.standing, earned = c.earned || {}, talks = c.talks;
    const state = talks && talks.status === 'sent' ? tl('{club} will answer by {date}.', { club: esc(c.club), date: esc(fmtDateShort(talks.replyOn)) })
      : talks && talks.status === 'countered' ? tl('{club} made a counter offer. It stands until {date}.', { club: esc(c.club), date: esc(fmtDateShort(talks.expires)) })
        : c.block ? esc(c.block) : c.invited ? tl('Now is the time to ask - you are playing well.') : '';
    return panel('Contract', 'clickable', ' data-action="contract-open" role="button" tabindex="0"',
      '<div class="agy2-top"><div><span class="agy2-k">' + tl('Weekly wage') + '</span>' + big(esc(fmtFullMoney(c.wage))) + '</div><div class="agy2-club"><b>' + esc(c.club) + '</b>' + (S.player.status ? '<span class="agy2-chip">' + esc(S.player.status) + '</span>' : '') + '</div></div>' +
      '<div class="agy2-boxes">' + box('Goal bonus', 'goal') + box('Assist bonus', 'assist') + box('MVP bonus', 'mvp') + '</div><div class="agy2-lines">' +
      line('Contract Length', esc(tln('{n} season left', '{n} seasons left', c.seasons))) + (c.signed ? line('Signed', esc(fmtDateShort(c.signed))) : '') +
      (st && st.level !== 'free' ? line('Club standing', '<span class="' + standingCls(st.level) + '">' + esc(standingWords()[st.level] || '') + '</span>') : '') +
      line('Bonuses paid', esc(fmtFullMoney(earned.paid || 0))) + line('Prize money', esc(fmtFullMoney(earned.prize || 0))) + '</div>' +
      (state ? note(state) : '') + '<div class="agy2-btn">' + tl(talks && talks.status === 'countered' ? 'Answer the offer' : c.block ? 'View full terms' : 'View terms and renegotiate') + '</div>');
  };

  agencySponsorsPanelHtml = function () { // eslint-disable-line no-global-assign
    const sp = (S.player && S.player.sponsors) || { open: false, need: 50000, followers: 0 };
    if (!sp.open) {
      return locked('Sponsors', tl('{n} followers needed', { n: fmtFollowers(sp.need) }), fmtFollowers(sp.followers || 0), fmtFollowers(sp.need), (sp.followers || 0) / sp.need,
        tl('Grow your following on {y} and brands come to you.', { y: '<button type="button" class="agy2-link" data-action="tab" data-tab="socials">Y</button>' }));
    }
    const offers = mediaOffers();
    return panel('Sponsors', 'clickable', open('media'), offers.length ? rows(offers.map((o) =>
      row(brandMarkHtml(o), esc(tl(o.short)), o.accepted ? tl('Bid accepted') : mediaAwayText(o, true), o.accepted ? esc(mediaLeftText(o)) : esc(fmtMoney(o.fee)), o.accepted ? 'on' : '', ' data-agy-media="' + esc(String(o.id)) + '"')))
      : '<div class="agy2-mid">' + note(tl('No offers on the board.')) + '</div>');
  };

  if (typeof document === 'undefined') return;
  // a row opens its panel's window on itself; the panel's own click does the opening
  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest && e.target.closest('[data-agy-agent],[data-agy-coach],[data-agy-media]');
    if (!el) return;
    if (el.dataset.agyAgent) agentPick = el.dataset.agyAgent; // eslint-disable-line no-global-assign
    if (el.dataset.agyCoach) coachPick = el.dataset.agyCoach; // eslint-disable-line no-global-assign
    if (el.dataset.agyMedia) mediaPick = Number(el.dataset.agyMedia); // eslint-disable-line no-global-assign
  }, true);
  const css = document.createElement('style');
  const P = '.agency-page ';
  css.textContent = [
    '.agency-page>.panel{border-top:3px solid var(--accent)}.agency-page>.panel.agy-locked{border-top-color:var(--rule)}',
    '.agency-page>.panel>.panel-head{padding:0;background:none;border:0}',
    P + '.panel-title{display:inline-block;padding:7px 34px 7px 18px;background:var(--accent);color:var(--accent-ink,#fff);font-size:var(--f-title);font-weight:800;text-transform:uppercase;letter-spacing:.04em;clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,0 100%)}',
    P + '.agy-locked .panel-title{opacity:1;background:var(--rule);color:var(--text-dim)}',
    P + '.agy2{display:flex;flex-direction:column;gap:10px;width:100%;height:100%;min-height:0;overflow:auto;container-type:size}',
    P + '.agy2>*{flex:none}',
    P + '.agy2>.agy2-art{flex:1 1 0;min-height:0;position:relative}',
    '@container (max-height:230px){' + P + '.agy2>.agy2-art.agy-cars{flex:none;height:var(--f-hero);margin-bottom:14px;background:none}}',
    '@container (max-height:270px){' + P + '.agy2>.agy2-art.agy-car{display:none}}',
    // six agents and the coaches: two to a line, so the art keeps its room
    P + '.agy-agents-panel .agy2>.agy2-list,' + P + '.agy-coach-panel .agy2>.agy2-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))}' + P + '.agy-agents-panel .agy2-row,' + P + '.agy-coach-panel .agy2-row{grid-template-columns:48px minmax(0,1fr) auto;gap:8px;padding-right:8px}' + P + '.agy-agents-panel .agy2-row:not(.on):not(.shut) em{display:none}',
    P + '.agy2>.agy2-mid{flex:1 0 auto;display:flex;flex-direction:column;justify-content:center;gap:16px}',
    P + '.agy2-count{position:absolute;top:0;right:4px;text-align:right}' + P + '.agy2-count b{display:block;font-size:var(--f-hero);font-weight:900;line-height:1}' + P + '.agy2-count span{color:var(--accent);font-size:var(--f-small);font-weight:800;text-transform:uppercase;letter-spacing:.06em}',
    P + '.agy2>.agy2-list{display:flex;flex-direction:column;gap:5px;margin-top:auto;flex:0 1 auto;min-height:0;overflow:auto}',
    P + '.agy2-row{flex:none;display:grid;grid-template-columns:64px minmax(0,1fr) auto;align-items:center;gap:12px;padding-right:14px;background:var(--rule);min-height:40px}',
    P + '.agy2-row:hover{outline:1px solid var(--accent);outline-offset:-1px}',
    P + '.agy2-mark{align-self:stretch;display:flex;align-items:center;justify-content:center;background:var(--rule);font-size:var(--f-sub);font-weight:900;overflow:hidden}',
    P + '.agy2-mark .mo-mark{width:100%;height:100%;min-height:0;padding:0 4px;font-size:var(--f-micro)}',
    P + '.agy2-row:not(.shut) .agy2-mark,' + P + '.agy2-row.on .agy2-mark{background:var(--accent);color:var(--accent-ink,#fff)}',
    P + '.agy2-who{display:flex;flex-direction:column;min-width:0}' + P + '.agy2-who>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' + P + '.agy2-who b{font-size:var(--f-lg);font-weight:800;text-transform:uppercase}' + P + '.agy2-who span{color:var(--text-dim);font-size:var(--f-small)}',
    P + '.agy2-row em{font-style:normal;font-size:var(--f-small);font-weight:800;text-transform:uppercase;color:var(--accent)}',
    P + '.agy2-row.shut{opacity:.55}',
    P + '.agy2-lock{display:flex;align-items:center;gap:16px}' + P + '.agy2-lock i{font-style:normal;font-size:44px;line-height:1}' + P + '.agy2-lock span{display:block;color:var(--gold);font-size:var(--f-small);font-weight:800;text-transform:uppercase;letter-spacing:.08em}' + P + '.agy2-lock b{font-size:var(--f-sub)}',
    P + '.agy2-big{font-size:clamp(34px,min(5vw,7vh),96px);font-weight:900;line-height:1;white-space:nowrap}' + P + '.agy2-big small{margin-left:10px;font-size:.4em;color:var(--text-dim)}',
    P + '.agy2-bar{height:12px;background:linear-gradient(90deg,var(--accent) var(--p),var(--rule) var(--p));-webkit-mask:repeating-linear-gradient(90deg,#000 0 calc(10% - 4px),transparent 0 10%)}',
    P + '.agy2-note{color:var(--text-dim);font-size:var(--f-body);line-height:1.5}',
    P + '.agy2-link{padding:0;border:0;background:none;font:inherit;color:var(--accent);text-decoration:underline;cursor:pointer}',
    P + '.agy2-k{color:var(--text-dim);font-size:var(--f-small);font-weight:800;text-transform:uppercase;letter-spacing:.08em}',
    P + '.agy2-top{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px}' + P + '.agy2-name{font-size:var(--f-screen);font-weight:900;text-transform:uppercase}' + P + '.agy2-sub{color:var(--text-dim);font-size:var(--f-body)}',
    P + '.agy2-club{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:var(--f-sub);text-transform:uppercase}' + P + '.agy2-chip{padding:2px 14px;background:var(--gold);color:var(--ground);font-size:var(--f-small);font-weight:800;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}',
    P + '.agy2-boxes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}' + P + '.agy2-boxes div{display:flex;flex-direction:column;gap:2px;padding:9px 12px;background:var(--rule)}' + P + '.agy2-boxes span{color:var(--text-dim);font-size:var(--f-tiny);font-weight:800;text-transform:uppercase}' + P + '.agy2-boxes b{font-size:var(--f-sub);font-weight:900}' + P + '.agy2-boxes b.shut{font-size:var(--f-small);color:var(--text-dim)}',
    P + '.agy2-lines{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));column-gap:18px}' + P + '.agy2-lines div{display:flex;justify-content:space-between;gap:12px;padding:3px 0;border-bottom:1px solid var(--rule);font-size:var(--f-body)}' + P + '.agy2-lines span{color:var(--text-dim)}' + P + '.agy2-lines b span{color:inherit}',
    P + '.agy2>.agy2-btn{margin-top:auto;padding:11px;text-align:center;background:var(--accent);color:var(--accent-ink,#fff);font-weight:800;text-transform:uppercase;letter-spacing:.06em;clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}',
    // a small window: the figures first, the extras go
    '@container (max-height:200px){' + P + '.agy2>.agy2-art,' + P + '.agy2 .agy2-note,' + P + '.agy2 .agy2-lock i{display:none}' + P + '.agy2>.agy2-mid{gap:6px}' + P + '.agy2 .agy2-boxes div{padding:3px 8px}}',
    // Notifications: the date as its own block beside the message
    P + '.clip-inbox .msg{display:grid;grid-template-columns:52px minmax(0,1fr);column-gap:14px;align-content:start;padding:12px;margin-bottom:6px;background:var(--rule)}',
    P + '.clip-inbox .msg>*{grid-column:2}' + P + '.clip-inbox .msg>.msg-date{grid-column:1;grid-row:1/span 4;margin:0;text-align:center;font-size:var(--f-lg);font-weight:900;text-transform:uppercase;line-height:1.15}' + P + '.clip-inbox .msg>.msg-title{text-transform:uppercase;font-weight:800}'
  ].join('');
  document.head.appendChild(css);
})();
