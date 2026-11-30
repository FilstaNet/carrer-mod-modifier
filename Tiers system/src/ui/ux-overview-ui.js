// Modifier overview and settings (engine/ux-overview.js): one window, opened by "Modifier" in the career menu, listing every
// Modifier system with its state, what a locked one still needs, and the switches. Animations and Fast sim are the two settings
// kept in this browser profile (ux-fastsim-ui.js owns them); the others belong to the career and answer through 'uxo:'.
// Drawn in the "Broadcast" look (ux-broadcast-ui.js). The game's start menu opens it too, with this computer's settings only.
(function () {
  'use strict';
  if (window.__overview) return;
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const STATES = { on: 'On', off: 'Off', locked: 'Locked', ready: 'Ready' };
  // chosen when the career started, or part of it whatever happens: "On · fixed". Other "on" rows were earned and are just "On".
  const FIXED = ['u64', 'tiers', 'majors', 'custom', 'club', 'player', 'almanac', 'ceremonies', 'y'];
  const LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  // ---------- pieces (pure) ----------
  const toggle = (on, action, id, name) => '<button type="button" role="switch" aria-checked="' + on + '" aria-label="' + h(name) + '" class="mo-switch' + (on ? ' on' : '') + '" data-mo="' + action + '" data-id="' + h(id) + '"><span>' + h(T(on ? 'On' : 'Off')) + '</span><i></i></button>';
  const pill = (r) => { const fixed = r.state === 'on' && FIXED.includes(r.id);
    return '<span class="mo-pill ' + r.state + '">' + (fixed || r.state === 'locked' ? LOCK : '') + h(T(fixed ? 'On · fixed' : STATES[r.state])) + '</span>'; };
  const line = (name, detail, control) => '<div class="mo-row"><div class="mo-what"><b>' + h(name) + '</b><span>' + h(detail) + '</span></div>' + control + '</div>';
  const group = (title, rows) => '<section class="mo-group"><h2>' + h(title) + '</h2><div class="mo-panel">' + rows.join('') + '</div></section>';
  // the music bar's looks (ux-music-ui.js): one pressed button of a short row
  const looks = (m) => '<div class="mo-choice" role="group" aria-label="' + h(T('Music bar style')) + '">' + m.styles.map(([id, name]) => '<button type="button" aria-pressed="' + (id === m.style) + '" data-mo="music" data-id="' + h(id) + '">' + h(name) + '</button>').join('') + '</div>';
  // data: result.modOverview; screen: { fast, animations, music: { style, styles } or null } or null when ux-fastsim-ui.js is not there
  function body(data, screen) {
    // the engine's values are lower case ("shortened")
    const word = (v) => { const t = String(v); return t.charAt(0).toUpperCase() + t.slice(1); };
    const chips = !data.modes.length ? '' : '<div class="mo-chips">' + data.modes.map(([n, v]) => '<span class="mo-chip"><span>' + h(T(n)) + '</span><b>' + h(T(word(v))) + '</b></span>').join('') +
      '<span class="mo-fixednote">' + LOCK + h(T('Fixed features were chosen when the career started')) + '</span></div>';
    const groups = data.groups.map((g) => group(T(g.title), g.rows.map((r) => line(T(r.name), T(r.detail), r.switchOn === undefined ? pill(r) : toggle(r.switchOn, 'career', r.id, T(r.name))))));
    if (screen) groups.push(group(T('Screen settings · this computer'), [
      line(T('Animations'), T('The motion the Modifier adds. The game’s own is left alone.'), toggle(screen.animations, 'screen', 'ux-animations', T('Animations'))),
      line(T('Fast sim'), T('Sim match plays the whole series at once.'), toggle(screen.fast, 'screen', 'ux-fastsim', T('Fast sim')))]
      .concat(screen.music ? [line(T('Music bar style'), T('The look of the music bar in the top left corner.'), looks(screen.music))] : [])));
    return chips + '<div class="bc-main mo-scroll" tabindex="0">' + groups.join('') + '</div>';
  }

  // the game's start menu: the Modifier's own tab beside "RL Career Hub" (its shape turned round, so the two lock together) and a settings button
  const door = (html) => html
    .replace(/<div class="pm-crumb">[\s\S]*?<\/div>/, (m) => '<div class="mo-crumbs">' + m + '<div class="pm-crumb mo-crumb">' + h(T('Modifier')) + '</div></div>')
    .replace(/<button class="btn ghost" data-action="tab" data-tab="setup">[\s\S]*?<\/button>/, (m) => m + '<button type="button" class="btn ghost" data-mo="open">' + h(T('Modifier Settings')) + '</button>');

  window.__overview = { body, door };

  // ---------- in the game ----------
  if (typeof document === 'undefined') return;
  const css = document.createElement('style');
  css.textContent = '.mo-crumbs{display:flex;align-items:flex-start}.mo-crumbs .mo-crumb{margin-left:.3em;padding:.35em .9em .35em 1.6em;clip-path:polygon(.9em 0,100% 0,100% 100%,0 100%)}.overlay .modal.mo-modal.mo-menu{height:auto}' +
    '.overlay .modal.mo-modal{width:760px;height:min(960px,94vh)}.mo-body{display:flex;flex-direction:column;flex:1;min-height:0}' +
    '.mo-chips{display:flex;flex:none;flex-wrap:wrap;gap:10px;padding:16px 28px;border-bottom:1px solid var(--bc-line)}.mo-chip{display:flex;align-items:baseline;gap:6px;padding:8px 14px;border:1px solid var(--bc-line);border-radius:999px;font-size:14px}.mo-chip>span{color:var(--bc-dim)}.mo-chip b{font-weight:600}.mo-fixednote{display:flex;align-items:center;gap:6px;margin-left:auto;font-size:13px;color:var(--bc-dim)}' +
    '.mo-modal .mo-scroll{display:flex;flex-direction:column;gap:22px;padding-top:20px;padding-bottom:24px}.mo-group{display:flex;flex:none;flex-direction:column;gap:8px}.mo-modal .mo-group h2{font-size:19px;color:var(--bc-acc)}.mo-panel{padding:4px 20px;background:var(--bc-panel);border:1px solid var(--bc-line);border-radius:12px}' +
    '.mo-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 0}.mo-row+.mo-row{border-top:1px solid var(--bc-line)}.mo-what{display:flex;flex-direction:column;gap:3px;min-width:0}.mo-what b{font-size:16px;font-weight:600;line-height:1.3}.mo-what span{font-size:14px;line-height:1.4;color:var(--bc-dim)}' +
    '.mo-pill{display:flex;flex:none;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:999px;font-size:13px;font-weight:600;white-space:nowrap;background:var(--bc-soft);color:var(--bc-acc)}.mo-pill.locked,.mo-pill.off{background:var(--bc-track);color:var(--bc-dim)}.mo-pill.ready{background:rgba(230,168,23,.14);color:#f0b840}' +
    '.mo-switch{display:flex;flex:none;align-items:center;gap:10px;min-height:44px;padding:0;border:0;background:transparent;font:inherit;cursor:pointer}.mo-switch span{width:28px;text-align:right;font-size:13px;font-weight:600;color:var(--bc-dim)}.mo-switch i{box-sizing:border-box;display:flex;align-items:center;width:52px;height:30px;padding:3px;border:1px solid var(--bc-line);border-radius:999px;background:var(--bc-track)}' +
    '.mo-switch i::after{content:"";width:22px;height:22px;border-radius:999px;background:var(--bc-dim);transition:transform .15s}.mo-switch.on span{color:var(--bc-text)}.mo-switch.on i{border-color:var(--bc-acc);background:var(--bc-acc)}.mo-switch.on i::after{background:var(--bc-bg);transform:translateX(22px)}.mod-still .mo-switch i::after{transition:none}' +
    '.mo-choice{display:grid;flex:none;grid-template-columns:1fr 1fr;gap:8px}.mo-choice button{min-height:40px;padding:0 14px;border:1px solid var(--bc-line);border-radius:10px;background:var(--bc-track);color:var(--bc-dim);font:inherit;font-size:13px;font-weight:600;cursor:pointer}.mo-choice button[aria-pressed="true"]{border-color:var(--bc-acc);background:var(--bc-acc);color:var(--bc-bg)}' +
    '.mo-foot{display:flex;flex:none;align-items:center;justify-content:flex-end;gap:12px;padding:16px 28px;background:var(--bc-panel);border-top:1px solid var(--bc-line)}.mo-foot span{margin-right:auto;font-size:13px;color:var(--bc-dim)}.mo-done{height:44px;padding:0 28px;border:0;border-radius:12px;background:var(--bc-acc);color:var(--bc-bg);font:inherit;font-size:15px;font-weight:700;letter-spacing:.02em;cursor:pointer}';
  document.head.appendChild(css);

  const stored = (key) => { try { return localStorage.getItem(key) === '1'; } catch (e) { return false; } };
  const music = () => { const m = window.__btierMusic; return m ? { style: m.style(), styles: m.styles() } : null; };
  const screen = () => (window.__uxFastSim ? { fast: stored('uxFastSim'), animations: !stored('btier-recap-still'), music: music() } : null);
  const send = (message) => window.hub.placeBet({ kind: 'uxo:' + JSON.stringify(message), ref: 0, teamId: 0, stake: 0 });
  let data = null, busy = false;
  const draw = () => {
    const el = document.querySelector('.mo-modal .mo-body'); if (!el || !data) return;
    const list = el.querySelector('.mo-scroll'), at = list ? list.scrollTop : 0;
    const focused = el.contains(document.activeElement) && document.activeElement.dataset.id;
    el.innerHTML = body(data, screen());
    el.querySelector('.mo-scroll').scrollTop = at;
    const again = focused && el.querySelector('[data-id="' + focused + '"]'); // a switch keeps the keyboard where it was
    if (again) again.focus({ preventScroll: true });
  };
  const fail = (text) => { if (typeof showToast === 'function') showToast(text || T('That is not possible.'), 'error'); };
  async function load() {
    const r = await send({ a: 'status' });
    if (!r || !r.modOverview) return false;
    data = r.modOverview;
    return true;
  }
  const careerOpen = () => { try { return !!(typeof C === 'function' && C()); } catch (e) { return false; } };
  async function open() {
    if (busy || typeof showModal !== 'function') return;
    busy = true;
    try {
      const inCareer = careerOpen();
      if (!inCareer) data = { modes: [], groups: [] };
      else if (!(await load())) return void fail(T('The Modifier overview is not available.'));
      // the career menu draws above a window, so it closes first
      if (typeof careerMenuOpen !== 'undefined' && careerMenuOpen) { careerMenuOpen = false; if (typeof render === 'function') render(); } // eslint-disable-line no-global-assign
      showModal('<div class="modal bc-modal mo-modal' + (inCareer ? '' : ' mo-menu') + '" role="dialog" aria-label="' + h(T('Modifier')) + '">' + window.__broadcast.head(T('Modifier'), T(inCareer ? 'Settings for this career' : 'Settings for this computer')) + '<div class="mo-body"></div>' +
        '<footer class="mo-foot"><span>' + h(T('Screen settings only affect this computer.')) + '</span><button type="button" class="mo-done" data-action="close-modal">' + h(T('Done')) + '</button></footer></div>');
      draw();
    } catch (e) { console.error(e); fail(T('The Modifier overview is not available.')); } finally { busy = false; }
  }
  window.__overview.open = open;
  document.addEventListener('click', async (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-mo]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const { mo, id } = b.dataset;
    if (mo === 'open') return void open();
    if (mo === 'music') { window.__btierMusic.setStyle(id); return void draw(); }
    if (mo === 'screen') { // the owner of the setting handles it, as if its own menu row were pressed
      const press = document.createElement('button'); press.type = 'button'; press.dataset.action = id; press.hidden = true;
      document.body.appendChild(press); press.click(); press.remove();
      return void draw();
    }
    if (busy) return; busy = true;
    try {
      const r = await send({ a: 'set', id, on: b.getAttribute('aria-checked') !== 'true' });
      if (r && r.ok) { S = r; if (typeof render === 'function') render(); } else fail(r && r.error); // eslint-disable-line no-global-assign
      if (await load()) draw();
    } catch (err) { console.error(err); fail(); } finally { busy = false; }
  }, true);
  if (typeof careerDarkButtonHtml === 'function') {
    const orig = careerDarkButtonHtml;
    careerDarkButtonHtml = function () { // eslint-disable-line no-global-assign
      // a row like the menu's own "Saves"; the same helper also draws the Setup page, where no career may be open
      return orig.apply(this, arguments) + (careerOpen() ? '<button type="button" class="career-menu-item" data-mo="open" title="' + h(T('Modifier overview and settings')) + '">' + h(T('Modifier')) + '</button>' : '');
    };
  }
  if (typeof preDoorHtml === 'function') {
    const own = preDoorHtml;
    preDoorHtml = function () { return door(own.apply(this, arguments)); }; // eslint-disable-line no-global-assign
  }
  try { render(); } catch (e) { /* no career open yet */ }
})();
