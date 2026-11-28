'use strict';
// Player Career: coach, teammates and other players inside the game's Chat, next to the manager and the agent (rules:
// engine/player-talk.js, window.__playerTalk), and ready-made lines in the Y post box.
// Injected after player-extras-ui.js.
(function () {
  if (window.__playerTalkUI) return;
  const R = window.__playerTalk;
  if (!R || typeof careerChatPaneHtml !== 'function' || typeof careerChatUnread !== 'function' || typeof xTweetModalHtml !== 'function') return;
  window.__playerTalkUI = true;
  const T = (s, v) => tl(s, v);
  const st = document.createElement('style');
  st.textContent =
    '.pt-h{font-size:var(--f-label);font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.7;margin:12px 10px 6px}' +
    '.pt-tools{display:flex;gap:6px;margin:0 10px 6px}.pt-tools button,.pt-region button{border:1px solid var(--rule);background:transparent;color:inherit;border-radius:999px;padding:3px 10px;cursor:pointer;font:inherit;font-size:var(--f-small)}' +
    '.pt-tools button.on,.pt-region button.on{background:var(--accent);color:var(--accent-ink,#fff)}' +
    '.pt-find{display:block;width:calc(100% - 20px);margin:0 10px 6px;box-sizing:border-box;padding:7px 10px;border-radius:8px;border:1px solid var(--rule);background:transparent;color:inherit;font:inherit}' +
    '.pt-bar{height:6px;border-radius:4px;background:color-mix(in srgb,currentColor 16%,transparent);overflow:hidden;margin-top:4px}.pt-bar i{display:block;height:100%;background:#d8a020}' +
    '.pt-bar.low i{background:var(--red)}.pt-bar.high i{background:#1fa05a}.pt-bar.syn i{background:var(--teal)}' +
    '.pt-meters{min-width:190px;margin-left:auto;font-size:var(--f-small);font-weight:700}.pt-meters>div+div{margin-top:8px}' +
    '.pt-pane{display:flex;flex-direction:column;min-height:0;height:100%}.pt-pane .pc-log{flex:1;min-height:80px;overflow:auto}' +
    '.pt-say{max-height:44%;overflow:auto;flex:none}.pt-note{opacity:.75;padding:6px 14px;min-height:1.4em}.pt-day{text-align:center;font-size:var(--f-small);opacity:.55;margin:10px 0 4px}' +
    '.pt-follows{font-size:.72em;font-weight:700;margin-left:6px;padding:1px 6px;border-radius:999px;border:1px solid currentColor;opacity:.6;text-transform:none;letter-spacing:0;white-space:nowrap}' +
    '.pt-friend{color:#2fbf71;font-size:.72em;font-weight:800;margin-left:6px;text-transform:lowercase;letter-spacing:.04em}.pc-row.on .pt-friend{color:#d2ffe4}' +
    '.notif .nchat.pt-new{background:rgba(232,62,84,.18);border-radius:8px;box-shadow:inset 3px 0 0 #e83e54}' +
    '.pt-friend.pt-rival{color:#ff4d5e}.pc-row.on .pt-friend.pt-rival{color:#fff}' +
    '.pt-grow{display:block;margin:8px 10px;width:calc(100% - 20px)}' +
    '.pt-msgd{display:block;width:100%;text-align:left;border:0;border-radius:8px;padding:8px 10px;margin:8px 0 0;background:rgba(232,62,84,.2);color:inherit;font:inherit;font-weight:800;cursor:pointer}.pt-msgd:disabled{cursor:default;opacity:1}' +
    '.pt-or{grid-column:1/-1;margin:6px 0 0}' +
    '.pt-pane .pc-head{flex:none}.pt-pane .pc-role small{display:block;text-transform:none;letter-spacing:0;opacity:.7}.nchat.pt-home .nav-badge{margin-left:6px}' +
    '.pt-region{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 14px 0;font-size:var(--f-small)}.pt-more{margin:10px 14px}' +
    '.py-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.py-tabs button,.py-line{border:1px solid color-mix(in srgb,var(--text,#222) 22%,transparent);background:transparent;color:inherit;border-radius:999px;padding:5px 12px;cursor:pointer;font:inherit;font-size:.85em}' +
    '.py-tabs button.on{background:var(--accent);color:var(--accent-ink,#fff)}.py-lines{display:flex;flex-direction:column;gap:6px;margin-top:8px;max-height:190px;overflow:auto}.py-line{border-radius:8px;text-align:left}';
  document.head.appendChild(st);

  // ---------- Chat: more people next to the manager and the agent ----------
  const PAGE = 40;
  let shown = PAGE;
  let who = null, find = '', note = '', busy = false, sort = 'latest'; // who null: the game's own manager / agent view
  const coachName = () => { const v = (S.player || {}).coaches || {}; const c = (v.coaches || []).find((x) => x.current); return c ? c.name : T('Coach'); };
  const agentName = () => (((S.careerChat || {}).agent) || {}).name || T('Agent');
  const talks = () => C().playerTalk || {};
  const thread = (key) => (talks().threads || {})[key] || [];
  function person(key) {
    if (key === 'coach') return C().coach ? { kind: 'coach', name: coachName(), sub: T('Your coach') } : null;
    if (key === 'agent') return C().agent ? { kind: 'agent', name: agentName(), sub: T('Your agent') } : null;
    const p = playerById(Number(key.slice(1)));
    if (!p || p.retired || p.id === C().userPlayerId) return null;
    const t = teamById(p.teamId);
    return { kind: 'player', id: p.id, name: p.name, sub: t ? t.name : T('Free agent') };
  }
  function lists() {
    const c = C(), mine = (teamById(c.userTeamId) || {}).playerIds || [];
    const contacted = Object.keys(talks().threads || {}).map(person).filter(Boolean);
    const last = (x) => { const m = thread(R.keyOf(x)); return m.length ? m[m.length - 1].date : ''; };
    const bond = (x) => R.bondOf(c, x), waiting = (x) => ((talks().unread || {})[R.keyOf(x)] ? 1 : 0);
    contacted.sort(sort === 'bond' ? (a, b) => bond(b) - bond(a) || last(b).localeCompare(last(a)) : (a, b) => waiting(b) - waiting(a) || last(b).localeCompare(last(a)) || bond(b) - bond(a));
    const has = new Set(contacted.map((x) => R.keyOf(x)));
    const close = ['coach'].concat(mine.map((id) => 'p' + id)).filter((k) => !has.has(k)).map(person).filter(Boolean);
    const q = find.trim().toLowerCase();
    const all = (c.players || []).filter((p) => !p.retired && p.teamId >= 0 && p.id !== c.userPlayerId && mine.indexOf(p.id) < 0 && !has.has('p' + p.id) && (!q || p.name.toLowerCase().indexOf(q) >= 0))
      .sort((a, b) => (b.followers || 0) - (a.followers || 0));
    return { contacted, close, others: all.slice(0, shown).map((p) => person('p' + p.id)), more: all.length - Math.min(shown, all.length) };
  }
  // the word beside a name: friend, rival, or nothing
  const friend = (x) => {
    if (x.kind !== 'player') return '';
    const n = R.bondOf(C(), x);
    return n > R.FRIEND ? '<span class="pt-friend">' + esc(T('friend')) + '</span>' : n < R.RIVAL ? '<span class="pt-friend pt-rival">' + esc(T('rival')) + '</span>' : '';
  };
  const follows = (id) => !!((C().playerTalk || {}).fans || {})[id];
  const bar = (n, cls, label) => '<div class="pt-bar ' + cls + '" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + n + '" aria-label="' + esc(label) + '"><i style="width:' + n + '%"></i></div>';
  const bondBar = (x) => { const n = R.bondOf(C(), x); return bar(n, n <= R.BAD ? 'low' : n >= R.GOOD ? 'high' : '', T('Relationship')); };
  function row(x) {
    const key = R.keyOf(x), m = thread(key), lastM = m[m.length - 1], unread = (talks().unread || {})[key];
    return '<div class="pc-row' + (who && R.keyOf(who) === key ? ' on' : '') + (unread ? ' unread' : '') + '" data-action="pt-who" data-kind="' + x.kind + '" data-id="' + (x.id == null ? '' : x.id) + '" role="button" tabindex="0">' +
      faceHtml(x.name, x.id == null ? null : x.id, 'pc-row-face') + '<div class="pc-row-text"><div class="pc-row-name">' + esc(x.name) + friend(x) + (unread ? ' <span class="nav-badge">1</span>' : '') + '</div><div class="pc-row-prev' + (lastM ? '' : ' quiet') + '">' + esc(lastM ? T(lastM.text) : x.sub) + '</div>' + bondBar(x) + '</div><div class="pc-row-date">' + (lastM ? fmtDayMonth(lastM.date) : '') + '</div></div>';
  }
  function listHtml() {
    const g = lists(), head = (t) => '<div class="pt-h">' + esc(t) + '</div>';
    const tools = '<div class="pt-tools">' + [['latest', 'Latest'], ['bond', 'Relationship']].map(([k, n]) => '<button type="button" class="' + (sort === k ? 'on' : '') + '" aria-pressed="' + (sort === k) + '" data-action="pt-sort" data-sort="' + k + '">' + esc(T(n)) + '</button>').join('') + '</div>';
    return (g.contacted.length ? head(T('Contacts')) + tools + g.contacted.map(row).join('') : '') +
      (g.close.length ? head(T('Your people')) + g.close.map(row).join('') : '') +
      head(T('Other players')) + '<input class="pt-find" id="pt-find" type="search" placeholder="' + esc(T('Search by name')) + '" aria-label="' + esc(T('Search by name')) + '" value="' + esc(find) + '">' + g.others.map(row).join('') +
      (g.more > 0 ? '<button type="button" class="btn ghost sm pt-grow" data-action="pt-grow">' + esc(T('Show more ({n} left)', { n: g.more })) + '</button>' : '');
  }
  const button = (label, data, off, title) => '<button type="button" class="btn ghost sm"' + data + (title ? ' title="' + esc(title) + '"' : '') + (off || busy ? ' disabled' : '') + '>' + esc(label) + '</button>';
  function regionHtml() {
    const c = C(), home = (teamById(c.userTeamId) || {}).region, look = (c.playerRegionLook || {}).region;
    const ids = [...new Set((c.teams || []).filter((t) => !t.national && t.region && !/_b$/.test(t.region)).map((t) => t.region))].filter((id) => id !== home);
    const name = (id) => { const r = (c.regions || []).find((x) => x && x.id === id); return r && r.name ? r.name : id.toUpperCase(); };
    return '<div class="pt-region"><span>' + esc(T('Look for a club abroad (offers come in the off-season):')) + '</span>' + ids.map((id) => '<button type="button" class="' + (look === id ? 'on' : '') + '" aria-pressed="' + (look === id) + '" data-action="pt-region" data-region="' + (look === id ? '' : esc(id)) + '">' + esc(name(id)) + '</button>').join('') + '</div>';
  }
  function mainHtml(x) {
    const c = C(), key = R.keyOf(x), kind = R.kindOf(c, x), p = x.id != null ? playerById(x.id) : null;
    const persona = R.personaFor(c, x), style = persona && typeof playstylesOf === 'function' ? (playstylesOf(x.id) || {}).main : '';
    const traits = [persona ? T(persona.label) : '', persona && typeof playstyleOf === 'function' ? playstyleOf(x.id) : ''].filter(Boolean).join(' · ');
    const n = R.bondOf(c, x), syn = p ? R.synergyOf(c, x.id) : 0;
    const head = '<div class="pc-head cc-head">' + faceHtml(x.name, x.id == null ? null : x.id, 'pc-head-face') + '<div class="pc-id"><div class="pc-first">' + esc(x.sub) + '</div><div class="pc-last">' + esc(x.name) + friend(x) + (x.id != null && follows(x.id) ? '<span class="pt-follows">' + esc(T('follows you')) + '</span>' : '') + '</div><div class="pc-role">' + esc(traits || (kind === 'mate' ? T('Teammate') : '')) + (persona ? ' <small>' + esc(T(persona.blurb)) + '</small>' : '') + '</div></div>' +
      '<div class="pt-meters"><div>' + esc(T('Relationship')) + ': ' + esc(T(R.levelOf(n))) + ' (' + n + ')' + bondBar(x) + '</div>' + (p ? '<div>' + esc(T('Duo synergy')) + ': ' + syn + bar(syn, 'syn', T('Duo synergy')) + '</div>' : '') + '</div></div>';
    let day = '';
    const msgs = thread(key).map((m) => {
      const head = m.date === day ? '' : '<div class="pt-day">' + esc(fmtDayMonth((day = m.date))) + '</div>';
      return head + '<div class="pc-msg' + (m.mine ? ' mine' : '') + '">' + (m.mine ? '' : faceHtml(x.name, x.id == null ? null : x.id, 'cc-msg-face')) + '<span class="pc-bubble">' + esc(T(m.text)) + '</span></div>';
    }).join('');
    const open = R.replies(c, x), waits = (talks().pending || {})[key];
    const card = (label, detail, data, why, tone) => ccOptButton({ label, detail: why ? T(why) : detail, why: why ? T(why) : '', disabled: !!why || busy, tone }, data);
    const marks = { '+': 'Friendly', '=': 'Neutral', '-': 'Cold' };
    // first what you can answer, then (unless their message waits) the subjects you can raise
    let say = open.map((o, i) => card(T(o.mine), T(marks[o.mark]) + (waits.type === 'duo' && R.asks(waits) && o.mark === '+' ? ' · ' + T('play together') : ''), ' data-action="pt-answer" data-pick="' + i + '"')).join('');
    if (!open.length || !R.asks(waits)) {
      const subjects = R.offered(c, x, style).map((t) => card(T(t.label), T(t.say), ' data-action="pt-say" data-topic="' + t.id + '" data-style="' + esc(style || '') + '"', t.id === 'duo' ? R.duoBlocked(c, x) : R.blocked(c, x))).join('');
      say += (open.length ? '<div class="pt-h pt-or">' + esc(T('Or change the subject')) + '</div>' : '') + subjects;
    }
    return '<div class="pt-pane">' + head + '<div class="pc-log">' + (msgs || '<div class="ib-empty">' + esc(T('Nothing said yet.')) + '</div>') + '</div>' + (kind === 'agent' ? regionHtml() : '') +
      '<div class="pt-note" role="status">' + esc(note || (R.asks(waits) ? T('They are waiting for your answer.') : open.length ? T('Your turn.') : '')) + '</div><div class="pc-opts pt-say">' + say + '</div></div>';
  }
  // the Home card's Chats list: the latest of your people under the manager and the agent
  if (typeof notificationsCardHtml === 'function') {
    const card = notificationsCardHtml;
    window.notificationsCardHtml = function () {
      const h = card.apply(this, arguments);
      if (!S.player || notifView !== 'chats') return h;
      const waits = (x) => ((talks().unread || {})[R.keyOf(x)] ? 1 : 0), at = (x) => ((thread(R.keyOf(x)).slice(-1)[0] || {}).date || '');
      // unanswered first, then the newest
      const rows = lists().contacted.filter((x) => x.kind !== 'agent' || waits(x)).sort((a, b) => waits(b) - waits(a) || at(b).localeCompare(at(a))).slice(0, 3).map((x) => {
        const m = thread(R.keyOf(x)).slice(-1)[0], unread = (talks().unread || {})[R.keyOf(x)];
        return '<div class="nchat pt-home' + (unread ? ' unread' : '') + '" data-action="pt-home" data-kind="' + x.kind + '" data-id="' + (x.id == null ? '' : x.id) + '" role="button" tabindex="0">' + faceHtml(x.name, x.id == null ? null : x.id) +
          '<div class="nchat-text"><div class="nchat-name">' + esc(x.name) + friend(x) + (unread ? ' <span class="nav-badge">1</span>' : '') + '</div><div class="nchat-last">' + esc(m ? T(m.text) : x.sub) + '</div></div><div class="nchat-date">' + (m ? fmtDateShort(m.date) : '') + '</div></div>';
      }).join('');
      return h.replace(/<\/div><\/div>\s*<\/div>$/, (end) => rows + end).replace(/class="nchat([^"]*\bunread\b)/g, 'class="nchat pt-new$1');
    };
  }
  // everything written to you and not read yet, one mark per message: yours here, the manager's and the agent's in the game
  function waitingNow() {
    const u = talks().unread || {}, cc = S.careerChat || {};
    const out = Object.keys(u).map((k) => { const m = thread(k).filter((x) => !x.mine).slice(-1)[0] || {}; return k + '|' + m.date + '|' + m.text; });
    [['manager', (cc.manager || {}).messages, (cc.manager || {}).unread], ['agent2', cc.agentMessages, cc.agentUnread]].forEach(([k, list, n]) => {
      const m = n && (list || []).slice(-1)[0];
      if (m) out.push(k + '|' + m.date + '|' + m.text);
    });
    return out;
  }
  let seen = null; // null until the career has been drawn once
  function showNewMessages() {
    if (!S || !S.career || !S.player) { seen = null; return; }
    const now = waitingNow();
    if (seen && now.some((x) => !seen.has(x))) notifView = 'chats'; // the Home card turns to Chats by itself
    seen = new Set(now);
  }
  // the calendar's sim panel: who wrote to you on the way, above your matches
  if (typeof simPanelHtml === 'function') {
    const panel = simPanelHtml;
    window.simPanelHtml = function () {
      const h = panel.apply(this, arguments);
      if (!S.player || !simTo) return h;
      const since = (list) => (list || []).some((m) => !m.mine && m.from !== 'me' && m.from !== 'note' && m.date > simTo.from);
      const cc = S.careerChat || {};
      const people = Object.keys(talks().threads || {}).filter((k) => since(thread(k))).map(person).filter(Boolean)
        .concat(since((cc.manager || {}).messages) ? [{ kind: 'manager', name: cc.manager.name }] : [])
        .concat(since(cc.agentMessages) && cc.agent ? [{ kind: 'gameagent', name: cc.agent.name }] : []);
      const rows = people.map((x) => '<button type="button" class="pt-msgd"' + (simTo.done && x.kind !== 'manager' && x.kind !== 'gameagent' ? ' data-action="pt-home" data-kind="' + x.kind + '" data-id="' + (x.id == null ? '' : x.id) + '"' : ' disabled') + '>' + esc(T('{name} messaged you', { name: x.name })) + '</button>').join('');
      return h.replace('<div class="tb-sechead">', () => rows + '<div class="tb-sechead">');
    };
  }
  // a redraw keeps your place in the contact list and shows the newest message
  const draw = window.render;
  window.render = function () {
    showNewMessages();
    const old = document.querySelector('.cc-pane .pc-list'), top = old ? old.scrollTop : 0;
    const out = draw.apply(this, arguments);
    const list = document.querySelector('.cc-pane .pc-list'), log = document.querySelector('.pt-pane .pc-log');
    if (list && top) list.scrollTop = top;
    if (log) log.scrollTop = log.scrollHeight;
    return out;
  };
  const pane = careerChatPaneHtml;
  window.careerChatPaneHtml = function () {
    const h = pane.apply(this, arguments), list = '<div class="pc-list">', main = '<div class="pc-main">';
    if (!S.player || h.indexOf(list) < 0 || h.indexOf(main) < 0) return h;
    const x = who && person(R.keyOf(who));
    let out = h.slice(0, h.indexOf(main));
    const end = out.lastIndexOf('</div>');
    out = out.slice(0, end) + listHtml() + out.slice(end);
    // only our row is lit while one of our people is open
    if (x) return out.replace(/<div class="pc-row on([^"]*)" data-action="cc-open"/g, '<div class="pc-row$1" data-action="cc-open"') + main + mainHtml(x) + '</div></div>';
    const own = h.slice(h.indexOf(main));
    const more = ccWith === 'agent' && C().agent ? '<button type="button" class="btn ghost sm pt-more" data-action="pt-who" data-kind="agent" data-id="">' + esc(T('More to talk about, and clubs abroad')) + '</button>' : '';
    return out + own.replace(main, () => main + more);
  };
  const unreadOwn = careerChatUnread;
  window.careerChatUnread = function () { return unreadOwn.apply(this, arguments) + (S.player ? Object.keys((C() && talks().unread) || {}).length : 0); };
  async function send(body) {
    const r = await window.hub.placeBet({ kind: 'uxc:' + JSON.stringify(Object.assign({ a: 'talk', who: who.kind, id: who.id }, body)), ref: 0, teamId: 0, stake: 0 });
    if (r && r.career) S = r;
    return r;
  }

  // ---------- Y: who on the feed is a friend or follows you ----------
  if (typeof postHtml === 'function') {
    const post = postHtml;
    window.postHtml = function (p) {
      const h = post.apply(this, arguments);
      if (!S || !S.player || !p || p.kind !== 'player' || !(p.authorId >= 0)) return h;
      const tag = friend({ kind: 'player', id: p.authorId }) || (follows(p.authorId) ? '<span class="pt-follows">' + esc(T('follows you')) + '</span>' : '');
      if (!tag) return h;
      return h.replace(new RegExp('(data-key="p' + p.authorId + '">[^<]*</span>)'), (m) => m + tag);
    };
  }

  // ---------- Y: ready-made lines under the post box ----------
  const LINES = window.__playerLines.POSTS;
  let cat = null;
  const nextOpp = () => { try { const f = nextFixture(); const t = f && teamById(f.homeId === C().userTeamId ? f.awayId : f.homeId); return t ? t.name : 'whoever is next'; } catch (e) { return 'whoever is next'; } };
  const filled = (s) => s.replace('{team}', (teamById(C().userTeamId) || {}).name || 'the team').replace('{opp}', nextOpp());
  const tweet = window.xTweetModalHtml;
  window.xTweetModalHtml = function () {
    const h = tweet.apply(this, arguments);
    if (!h || !S.player || h.indexOf('<div class="xm-foot">') < 0) return h;
    const tabs = Object.keys(LINES).map((k) => '<button type="button" data-action="py-cat" data-cat="' + esc(k) + '" class="' + (cat === k ? 'on' : '') + '">' + esc(T(k)) + '</button>').join('');
    const list = cat ? '<div class="py-lines">' + LINES[cat].map((s, i) => '<button type="button" class="py-line" data-action="py-line" data-i="' + i + '">' + esc(filled(s)) + '</button>').join('') + '</div>' : '';
    return h.replace('<div class="xm-foot">', () => '<div class="py-box" style="padding:0 16px 10px"><div class="py-tabs">' + tabs + '</div>' + list + '</div><div class="xm-foot">');
  };
  window.__playerTalk.LINES = LINES;

  document.addEventListener('click', async (e) => {
    const a = e.target && e.target.closest && e.target.closest('[data-action^="pt-"],[data-action^="py-"],[data-action="cc-open"]');
    if (!a) return;
    if (a.dataset.action === 'cc-open') { who = null; note = ''; return; } // the game's manager / agent: let it handle the click
    e.stopImmediatePropagation();
    const d = a.dataset;
    if (d.action === 'py-cat') { cat = cat === d.cat ? null : d.cat; render(); return; }
    if (d.action === 'py-line') { if (cat) { xTweetDraft = filled(LINES[cat][Number(d.i)]); render(); } return; }
    if (d.action === 'pt-home') { officeOpen = true; officeTab = 'chat'; bigList = null; windowJustOpened = true; }
    if (d.action === 'pt-grow') { shown += PAGE; render(); return; }
    if (d.action === 'pt-sort') { sort = d.sort; render(); return; }
    if (d.action === 'pt-who' || d.action === 'pt-home') {
      who = { kind: d.kind, id: d.id === '' ? undefined : Number(d.id) }; note = ''; render();
      if (((talks().unread) || {})[R.keyOf(who)]) send({ read: 1 }).then(render, () => {});
      return;
    }
    if (busy || !who) return;
    busy = true;
    try {
      const body = d.action === 'pt-region' ? { region: d.region } : d.action === 'pt-answer' ? { pick: Number(d.pick) } : { topic: d.topic, style: d.style };
      const r = await send(body), t = r && r.talk;
      note = t && t.ok ? (t.effects.length ? t.effects.map((x) => T(x)).join(' · ') : T('Done.')) : T((r && r.error) || 'That could not be sent.');
    } catch (err) { note = T('That could not be sent.'); }
    busy = false;
    render();
  }, true);
  document.addEventListener('keydown', (e) => {
    const a = (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('[data-action="pt-who"],[data-action="pt-home"]');
    if (a) { e.preventDefault(); e.stopImmediatePropagation(); a.click(); }
  }, true);
  document.addEventListener('input', (e) => {
    if (!e.target || e.target.id !== 'pt-find') return;
    find = e.target.value; shown = PAGE; render();
    const box = document.getElementById('pt-find');
    if (box) { box.focus(); box.setSelectionRange(find.length, find.length); }
  });
})();
