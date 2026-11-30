// The "Broadcast" look shared by the Modifier window (ux-overview-ui.js) and the Season Almanac (ux-almanac-ui.js): one dark
// frame with a teal rule on top, a header with a close button, condensed headings, cards and a lime accent, whatever the game's
// light or dark setting. The design asks for Barlow Condensed and Inter from Google Fonts; the page may load nothing from
// outside, so the game's own Bahnschrift stands in for both. Injected before those two files.
(function () {
  'use strict';
  if (window.__broadcast) return;
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const T = (text) => (typeof tl === 'function' ? tl(text) : text);
  const CROSS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  // subtitle may be filled in later: it sits in .bc-sub
  const head = (title, subtitle) => '<header class="bc-head"><div><h1>' + h(title) + '</h1><p class="bc-sub">' + h(subtitle || '') + '</p></div><button type="button" class="bc-x" data-action="close-modal" aria-label="' + h(T('Close')) + '">' + CROSS + '</button></header>';

  window.__broadcast = { head };
  if (typeof document === 'undefined') return;
  const css = document.createElement('style');
  css.textContent =
    // frame: .overlay .modal.bc-modal outranks the game's own .modal rules, in either theme
    '.overlay .modal.bc-modal{--bc-bg:#10151f;--bc-panel:#171e2b;--bc-line:#2a3448;--bc-text:#eef2f7;--bc-dim:#a7b1c2;--bc-acc:#c6f432;--bc-soft:rgba(198,244,50,.12);--bc-track:#1e2738;--bc-head:"Bahnschrift Condensed","Bahnschrift SemiCondensed","Bahnschrift","Segoe UI",sans-serif;' +
    'display:flex;flex-direction:column;overflow:hidden;max-height:94vh;max-width:96vw;background:var(--bc-bg);color:var(--bc-text);border-top:3px solid #3fd0d9;border-radius:12px;text-align:left;color-scheme:dark;font-family:"Bahnschrift","Segoe UI",Arial,sans-serif}' +
    '.bc-modal h1,.bc-modal h2,.bc-modal h3,.bc-modal p{margin:0}.bc-modal h1,.bc-modal h2,.bc-modal h3{font-family:var(--bc-head);font-stretch:condensed;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--bc-text);text-align:left}' +
    '.bc-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 28px;background:var(--bc-panel);border-bottom:1px solid var(--bc-line);flex:none}.bc-modal .bc-head h1{font-size:30px;line-height:1.1}.bc-sub{font-size:14px;color:var(--bc-dim)}.bc-sub:empty{display:none}' +
    '.bc-x{flex:none;width:44px;height:44px;display:flex;align-items:center;justify-content:center;padding:0;border:1px solid var(--bc-line);border-radius:12px;background:transparent;color:var(--bc-text);cursor:pointer}.bc-x:hover{border-color:var(--bc-dim)}' +
    '.bc-modal button:focus-visible,.bc-modal select:focus-visible,.bc-main:focus-visible{outline:2px solid var(--bc-acc);outline-offset:2px}' +
    '.bc-main{flex:1;min-height:0;overflow:auto;padding:24px 28px 28px}.bc-caps{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--bc-dim)}.bc-dim{color:var(--bc-dim)}' +
    '.bc-card{display:flex;flex-direction:column;gap:10px;min-width:0;padding:18px 18px 8px;background:var(--bc-panel);border:1px solid var(--bc-line);border-radius:12px}';
  document.head.appendChild(css);
})();
