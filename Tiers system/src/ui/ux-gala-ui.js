// Awards Night (engine: ux-gala.js): the card that invites you on the evening, the calendar mark, and the night itself - red carpet,
// envelopes you open, your speech, the end of the evening. Nothing changes in the career until "End the night" is pressed; leaving
// before that keeps the night open. Particles come from the Season Recap (injected just before); Animations on/off is shared with it.
(function () {
  'use strict';
  if (window.__gala) return;
  const KEY = 'btier-recap-still';
  const AWARDS = {
    rookie: ['Rookie of the Year', 'The jury names the best young player'], wall: ['Best Defender', 'The jury names the safest hands'], playmaker: ['Best Playmaker', 'The jury names the sharpest creator'],
    scorer: ['Best Striker', 'The jury names the deadliest finisher'], upset: ['Upset of the Season', 'The win nobody saw coming'], climber: ['Surprise Club', 'Furthest above what was expected'],
    team: ['Team of the Season', 'Three players, three clubs'], club: ['Club of the Year', 'The jury weighs points and trophies'], poty: ['Player of the Year', 'The best of them all']
  };
  const ARRIVE = { suits: ['Sharp suits', 'Cameras love it'], jerseys: ['Club jerseys', 'Together as a club'], casual: ['Keep it easy', 'No fuss'] };
  const SPEAK = {
    team: ['Thank the team', 'You thank everyone in the room who wears your colours.'], fans: ['Thank the fans', 'You hand the night to the supporters. The feed loves it.'], bold: ['Call out the rivals', 'You promise to take more next year. Phones come out.'],
    promise: ['Promise to come back', 'You tell your players this room will be theirs next year.'], applaud: ['Applaud the winners', 'You stay on your feet for every winner. People notice.']
  };
  const T = (text, vars) => (typeof tl === 'function' ? tl(text, vars) : text.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)));
  const h = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const money = (n) => (typeof fmtMoney === 'function' ? fmtMoney(n) : '$' + n);
  const worth = (fx) => [fx.money && C().mode !== 'player' ? '+' + money(fx.money) : '', fx.followers ? T('followers') + ' +' + fx.followers + '%' : '', fx.morale ? T('morale') + ' ' + (fx.morale > 0 ? '+' : '') + fx.morale : ''].filter(Boolean).join(' · ');
  const nightNow = () => { const c = typeof C === 'function' && C(); return c && ((c.uxGala || {}).nights || []).find((n) => n.season === c.season) || null; };

  // ---------- pure: what the evening holds for the user ----------
  const winnersOf = (a) => (a.kind === 'team' ? a.nominees : [a.nominees[a.winner]]);
  function totals(night) {
    const wins = [];
    for (const a of night.awards) for (const w of winnersOf(a)) if (w.mine) wins.push({ id: a.id, name: w.name });
    return { wins, money: wins.reduce((x, w) => x + night.rules.prizes[w.id].money, 0) };
  }

  const CSS = `
  .gx{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;overflow:hidden;isolation:isolate;outline:0;color:#f6f1ff;font-family:inherit;font-size:clamp(13px,min(1.35vw,2.35vh),52px);background:radial-gradient(110% 80% at 50% 0,#2a2358,#0e0a26 55%,#05030f);animation:gxFade .4s both}
  .gx>.gx-fx,.gx-bg,.gx-curtain,.gx-flashes{position:absolute;inset:0;pointer-events:none}.gx>.gx-fx{z-index:-1;width:100%;height:100%}.gx-bg{z-index:-2;overflow:hidden}
  .gx-spot{position:absolute;top:-30%;width:26vw;height:140%;transform-origin:50% 0;background:linear-gradient(90deg,transparent,rgba(190,215,255,.17),transparent);-webkit-mask:linear-gradient(#000,transparent 85%);animation:gxSway 6s ease-in-out infinite alternate;will-change:transform}.gx-spot:nth-child(1){left:2%}.gx-spot:nth-child(2){left:37%;animation-delay:-4s;animation-duration:8s}.gx-spot:nth-child(3){right:2%;animation-direction:alternate-reverse}
  .gx-floor{position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(transparent,rgba(120,90,220,.18));border-top:1px solid rgba(200,180,255,.18)}
  .gx-valance{position:absolute;z-index:6;pointer-events:none;left:0;right:0;top:0;height:1.6em;background:repeating-radial-gradient(circle at 50% -60%,#8a1c55 0 1.9em,#4b0f39 2em 2.3em) 0 0/6em 100%}
  .gx-curtain{z-index:5}.gx-curtain i{position:absolute;top:0;bottom:0;width:50.6%;background:repeating-linear-gradient(90deg,#33092a 0,#962059 2.6vw,#52103f 5.2vw,#220520 6.6vw);box-shadow:0 0 4em #000;transform:scaleX(.215);border-bottom-right-radius:60% 12%;transition:transform .85s cubic-bezier(.65,0,.3,1),border-radius .85s ease;will-change:transform}.gx-curtain i:first-child{left:0;transform-origin:0 50%}.gx-curtain i:last-child{right:0;transform-origin:100% 50%;border-bottom-right-radius:0;border-bottom-left-radius:60% 12%}.gx.shut .gx-curtain i{transform:scaleX(1);border-radius:0}.gx-curtain::after{content:"\\2605";position:absolute;left:50%;top:50%;margin:-.75em;width:1.5em;height:1.5em;font-size:4em;line-height:1.5em;text-align:center;color:#ffd1e3;text-shadow:0 0 .6em #ff5f9e;opacity:0;transform:scale(.3) rotate(-90deg);transition:opacity .35s,transform .6s cubic-bezier(.2,1.6,.4,1)}.gx.shut .gx-curtain::after{opacity:1;transform:none;transition-delay:.5s}
  .gx-top{display:flex;align-items:center;gap:1em;padding:2em 13vw 0}.gx-brand{font-weight:900;letter-spacing:.34em;text-transform:uppercase;font-size:.9em;color:#ff9fc4}
  .gx-dots{flex:1;display:flex;justify-content:center;gap:.5em}.gx-dots i{width:.7em;height:.7em;border-radius:50%;background:rgba(255,255,255,.22);transition:.3s}.gx-dots i.done{background:#ff9fc4}.gx-dots i.now{background:#fff;box-shadow:0 0 1em #fff;transform:scale(1.4)}
  .gx button{font:inherit;cursor:pointer;color:inherit}.gx button:disabled{opacity:.5;cursor:default}
  .gx .gx-b{font-size:max(12px,.74em);font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(10,6,30,.75);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:.6em 1.2em;transition:transform .15s,border-color .15s}.gx .gx-b:hover,.gx .gx-b:focus-visible{border-color:#ff9fc4;transform:translateY(-2px)}
  .gx .gx-go{font-size:1.15em;font-weight:900;letter-spacing:.1em;text-transform:uppercase;border:0;border-radius:999px;padding:.75em 2.2em;background:linear-gradient(90deg,#ff5f9e,#ffd1e3);color:#2a0716;box-shadow:0 .5em 2em -.4em #ff5f9e;transition:transform .18s}.gx .gx-go:hover,.gx .gx-go:focus-visible{transform:scale(1.07)}
  .gx-main{flex:1;min-height:0;overflow:hidden auto;display:flex;padding:0 12vw 1em}.gx-scene{margin:auto;width:100%;display:flex;flex-direction:column;align-items:center;text-align:center;gap:1.1em;padding:.5em 0}
  .gx-k{font-size:1em;font-weight:900;letter-spacing:.4em;text-transform:uppercase;color:#ff9fc4;animation:gxRise .6s both}
  .gx-t{margin:0;font-size:4em;line-height:1;font-weight:900;text-transform:uppercase;text-wrap:balance;background:linear-gradient(100deg,#fff 35%,#ffb7d5 48%,#fff 62%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 .08em .25em rgba(0,0,0,.6));animation:gxRise .7s .08s both,gxGleam 3.4s 1s linear infinite}
  .gx-sub{font-size:1.2em;font-weight:700;opacity:.9;animation:gxRise .7s .16s both}
  .gx-row{display:flex;justify-content:center;align-items:flex-end;flex-wrap:wrap;gap:1.4em;width:100%}
  .gx-carpet{position:relative;width:min(52em,100%);height:15em;margin-top:-.4em}.gx-carpet::before{content:"";position:absolute;inset:0;background:linear-gradient(#5c0a1e,#d3163f);clip-path:polygon(38% 0,62% 0,100% 100%,0 100%);box-shadow:inset 0 0 3em #000}.gx-carpet::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(transparent 0 1.6em,rgba(255,255,255,.07) 1.6em 3.2em);clip-path:polygon(38% 0,62% 0,100% 100%,0 100%);animation:gxCarpet 1.4s linear infinite}
  .gx-walkers{position:absolute;inset:0;z-index:1;display:flex;justify-content:center;align-items:flex-end;gap:2.4em;padding-bottom:.8em}
  .gx-walker{display:flex;flex-direction:column;align-items:center;gap:.4em;animation:gxWalk 2.2s cubic-bezier(.3,.7,.3,1) both;animation-delay:calc(var(--i) * .35s + 1s);transform-origin:50% 100%}
  .gx-walker b{width:4.6em;height:4.6em;border-radius:50%;display:grid;place-items:center;font-size:1.25em;font-weight:900;background:linear-gradient(160deg,#fff,#b9aee8);color:#1a1140;box-shadow:0 .5em 1.2em rgba(0,0,0,.6),0 0 0 .18em #ff9fc4;animation:gxStep .55s ease-in-out infinite alternate}
  .gx-walker span{font-weight:900;text-transform:uppercase;background:rgba(5,3,15,.75);padding:.2em .8em;border-radius:.4em}
  .gx-flashes i{position:absolute;width:9em;height:9em;margin:-4.5em;border-radius:50%;background:radial-gradient(#fff,rgba(255,255,255,.25) 25%,transparent 62%);animation:gxFlash .45s ease-out both}
  .gx .gx-pick{min-width:14em;display:flex;flex-direction:column;gap:.35em;align-items:center;padding:1em 1.3em;border-radius:1em;background:rgba(14,9,40,.82);border:.14em solid rgba(255,255,255,.2);transition:transform .2s,border-color .2s,box-shadow .2s;animation:gxRise .6s both;animation-delay:calc(var(--i) * .12s + .5s)}
  .gx .gx-pick:hover,.gx .gx-pick:focus-visible{transform:translateY(-.5em) scale(1.04);border-color:#ff9fc4;box-shadow:0 1em 2.4em -.6em #ff5f9e}.gx-pick b{font-size:1.35em;font-weight:900;text-transform:uppercase}.gx-pick small{opacity:.8;font-size:.9em}.gx-pick em{font-style:normal;font-weight:900;color:#ffb7d5}
  .gx-nom{position:relative;width:15em;display:flex;flex-direction:column;align-items:center;gap:.45em;padding:1.2em .9em 1em;border-radius:1em 1em .3em .3em;background:linear-gradient(rgba(44,33,100,.92),rgba(12,8,34,.92));border:.12em solid rgba(190,175,255,.35);box-shadow:0 1.2em 2.4em -1em #000;transition:transform .6s cubic-bezier(.2,1.5,.4,1),opacity .5s,filter .5s,box-shadow .5s,border-color .5s;animation:gxUp .8s cubic-bezier(.2,1.2,.4,1) both;animation-delay:calc(var(--i) * .18s + .35s)}
  .gx-nom::before{content:"";position:absolute;left:-25%;right:-25%;bottom:100%;height:11em;background:linear-gradient(transparent,rgba(200,215,255,.14));clip-path:polygon(42% 0,58% 0,84% 100%,16% 100%);pointer-events:none}
  .gx-nom .crest,.gx-nom img{width:5em!important;height:5em!important;font-size:1em}.gx-nom .crest img{width:100%!important;height:100%!important}.gx-nom h3{margin:0;font-size:1.55em;font-weight:900;text-transform:uppercase;line-height:1.05}.gx-nom span{font-weight:800;opacity:.75}.gx-nom p{position:relative;margin:.2em 0 0;font-weight:800;color:#ffb7d5;min-height:1.3em}.gx-nom p span{opacity:1;color:inherit;font-weight:inherit;visibility:hidden;display:block}.gx-nom p::after{content:"\\2022 \\2022 \\2022";position:absolute;left:0;right:0;top:0;letter-spacing:.2em;opacity:.55}.gx-nom.won p span,.gx-nom.lost p span{visibility:visible;animation:gxRise .5s .15s both}.gx-nom.won p::after,.gx-nom.lost p::after{display:none}
  .gx-nom u{position:absolute;top:-.8em;text-decoration:none;font-size:.78em;font-weight:900;letter-spacing:.14em;text-transform:uppercase;background:#35e0c4;color:#032019;padding:.25em .8em;border-radius:999px}
  .gx-nom.won{transform:translateY(-1.1em) scale(1.12);border-color:#fff;box-shadow:0 0 3.4em -.4em #ff8fbf,inset 0 0 2em -1em #fff;z-index:2}.gx-nom.lost{opacity:.4;filter:grayscale(.8);transform:scale(.92)}.gx-nom.gx-veil{border-style:dashed}.gx-nom.gx-veil>*{visibility:hidden}.gx-nom.gx-veil::after{content:"?";position:absolute;inset:0;display:grid;place-items:center;font-size:5em;font-weight:900;color:#ff9fc4;animation:gxBob 2.2s ease-in-out infinite}.gx-stage{margin-top:1em;gap:2.4em}.gx-stage .gx-nom.won{transform:translateY(-.8em) scale(1.06)}
  .gx-nom.won::after{content:"\\2605";position:absolute;top:-1.15em;right:-.45em;font-size:2.4em;color:#fff;text-shadow:0 0 .5em #ff8fbf;animation:gxStar .8s cubic-bezier(.2,1.8,.4,1) both}
  .gx .gx-env{position:relative;width:13em;height:7.6em;border:0;padding:0;background:none;perspective:40em;animation:gxBob 2.2s ease-in-out infinite}
  .gx-env i{position:absolute;inset:0;border-radius:.5em;background:linear-gradient(#f7eefc,#cdb9e6);box-shadow:0 1em 2.2em -.6em #000}.gx-env i::after{content:"";position:absolute;inset:0;background:#b9a1da;clip-path:polygon(0 100%,50% 42%,100% 100%)}
  .gx-env u{position:absolute;left:0;right:0;top:0;height:64%;background:linear-gradient(#e3d3f4,#a98fd0);clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:50% 0;transition:transform .55s ease-in;z-index:2}
  .gx-env em{position:absolute;left:50%;top:52%;width:2.4em;height:2.4em;margin:-1.2em;border-radius:50%;background:radial-gradient(#ff7fb0,#b30f52);z-index:3;box-shadow:0 .2em .5em rgba(0,0,0,.4);transition:opacity .3s}
  .gx-env b{position:absolute;left:0;right:0;top:100%;margin-top:.6em;font-size:.95em;font-weight:900;letter-spacing:.2em;text-transform:uppercase;color:#fff;font-style:normal}
  .gx-env:hover,.gx-env:focus-visible{filter:drop-shadow(0 0 1em #ff8fbf)}.gx-env.open u{transform:rotateX(180deg)}.gx-env.open em{opacity:0}.gx-env.open{animation:gxGone .5s .75s ease-in both}
  .gx-after{min-height:9.5em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.9em;width:100%}
  .gx-name{font-size:2.6em;font-weight:900;text-transform:uppercase;line-height:1;animation:gxSlam .6s cubic-bezier(.2,1.6,.4,1) both}
  .gx-yours{font-size:1.25em;font-weight:900;text-transform:uppercase;letter-spacing:.14em;padding:.35em 1.6em;color:#032019;background:linear-gradient(90deg,#35e0c4,#c9fff4);clip-path:polygon(.8em 0,100% 0,calc(100% - .8em) 100%,0 100%);animation:gxRise .5s .2s both}
  .gx-list{display:grid;grid-template-columns:1fr 1fr 1fr;gap:.7em;width:min(60em,100%)}.gx-win{display:flex;flex-direction:column;gap:.15em;padding:.7em 1em;border-radius:.7em;background:rgba(14,9,40,.82);border:.1em solid rgba(255,255,255,.14);animation:gxRise .5s both;animation-delay:calc(var(--i) * .08s + .2s)}.gx-win small{font-size:.75em;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:#ff9fc4}.gx-win b{font-size:1.15em;text-transform:uppercase}.gx-win.mine{border-color:#35e0c4;box-shadow:0 0 1.6em -.5em #35e0c4;background:rgba(10,52,52,.85)}.gx-win.mine small{color:#35e0c4}
  .gx-error{color:#ffb0b0;font-weight:800}
  @keyframes gxFade{from{opacity:0}}@keyframes gxSway{from{transform:rotate(-26deg)}to{transform:rotate(26deg)}}
  @keyframes gxRise{from{opacity:0;transform:translateY(1.6em)}}@keyframes gxUp{from{opacity:0;transform:translateY(8em) scale(.8)}}@keyframes gxGleam{from{background-position:150% 0}to{background-position:-100% 0}}@keyframes gxCarpet{50%{opacity:.35}}
  @keyframes gxWalk{from{opacity:0;transform:translateY(-8em) scale(.25)}20%{opacity:1}}@keyframes gxStep{to{transform:translateY(-.35em)}}@keyframes gxFlash{0%{opacity:0;transform:scale(.3)}25%{opacity:.85}100%{opacity:0;transform:scale(1.2)}}
  @keyframes gxBob{50%{transform:translateY(-.6em) rotate(-2deg)}}@keyframes gxGone{to{opacity:0;transform:translateY(3em) scale(.7)}}@keyframes gxSlam{from{opacity:0;transform:scale(2.6)}}@keyframes gxStar{from{opacity:0;transform:scale(0) rotate(-200deg)}}
  .gx.still,.gx.still *,.gx.still *::before,.gx.still *::after{animation:none!important;transition:none!important}.gx.still .gx-flashes,.gx.still .gx-env.open{display:none}.gx.still .gx-t{color:#fff}
  .gx-card .card-b{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.gx-mark{color:#ff5f9e;font-style:normal;margin-left:2px}.gx-adv{background:#8a1c55;color:#fff}`;

  // ---------- the night on screen ----------
  let el = null, st = null, fx = null, cues = [], moves = [], flashTimer = 0;
  const stored = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const later = (ms, fn) => cues.push(setTimeout(() => { if (el) fn(); }, st.still ? 0 : ms));
  const hush = () => { cues.forEach(clearTimeout); cues = []; clearInterval(flashTimer); flashTimer = 0; };
  const $ = (s) => el.querySelector(s);
  const burst = (node, n, power) => { if (!fx || !node || !node.isConnected) return; const b = node.getBoundingClientRect(); fx.burst(b.left + b.width / 2, b.top + b.height / 2, n, power); };
  const fireworks = (n) => { for (let i = 0; i < n; i++) later(i * 380, () => fx && fx.burst(el.clientWidth * (0.15 + Math.random() * 0.7), el.clientHeight * (0.14 + Math.random() * 0.34), 46, 460)); };
  const go = (act, label, extra) => '<button type="button" class="gx-go" data-gx="' + act + '"' + (extra || '') + '>' + h(T(label)) + '</button>';
  const choices = (act, ids, words, rules) => '<div class="gx-row">' + ids.map((id, i) => '<button type="button" class="gx-pick" style="--i:' + i + '" data-gx="' + act + '" data-id="' + id + '"><b>' + h(T(words[id][0])) + '</b>' + (act === 'arrive' ? '<small>' + h(T(words[id][1])) + '</small>' : '') + '<em>' + h(worth(rules[id])) + '</em></button>').join('') + '</div>';
  const crestOf = (teamId) => { const t = typeof teamById === 'function' && teamById(teamId); return t && typeof crest === 'function' ? crest(t, 'big') : ''; };

  function scene(html) {
    hush();
    $('.gx-main').innerHTML = '<div class="gx-scene">' + html + '</div>';
    $('.gx-flashes').innerHTML = '';
    $('.gx-dots').innerHTML = st.night.awards.map((a, i) => '<i class="' + (st.scene === 'summary' || i < st.i ? 'done' : st.scene === 'award' && i === st.i ? 'now' : '') + '" title="' + h(T(AWARDS[a.id][0])) + '"></i>').join('');
    const first = el.querySelector('.gx-main button'); (first || el).focus();
    fit();
  }
  function fit() { const box = $('.gx-scene'), room = $('.gx-main').clientHeight; box.style.zoom = ''; if (room && box.offsetHeight > room) box.style.zoom = String(Math.max(0.55, (room / box.offsetHeight) * 0.97)); }
  // Closes the curtain, changes the scene behind it, opens again. Clicks wait while it moves.
  function curtain(change) {
    if (st.still) return change();
    st.busy = true; el.classList.add('shut');
    moves.push(setTimeout(() => {
      if (!el) return;
      change();
      moves.push(setTimeout(() => { if (el) { el.classList.remove('shut'); st.busy = false; fit(); } }, 220));
    }, 900));
  }

  function arrival() {
    st.scene = 'arrival';
    const c = C(), squad = ((teamById(c.userTeamId) || {}).playerIds || []).map((id) => c.players.find((p) => p.id === id)).filter(Boolean).slice(0, 4);
    scene('<div class="gx-k">' + h(T('Season {n}', { n: st.night.season })) + '</div><h1 class="gx-t">' + h(T('Awards Night')) + '</h1>' +
      '<div class="gx-carpet"><div class="gx-walkers">' + squad.map((p, i) => '<div class="gx-walker" style="--i:' + i + '"><b>' + h(p.name.slice(0, 2).toUpperCase()) + '</b><span>' + h(p.name) + '</span></div>').join('') + '</div></div>' +
      '<div class="gx-sub">' + h(T('Your club steps onto the red carpet. How do you arrive?')) + '</div>' + choices('arrive', Object.keys(ARRIVE), ARRIVE, st.night.rules.arrivals));
    if (!st.still) flashTimer = setInterval(() => { // soft camera flashes at the sides, about two a second
      const box = $('.gx-flashes'), side = Math.random() < 0.5 ? 6 + Math.random() * 22 : 72 + Math.random() * 22, f = document.createElement('i');
      f.style.left = side + '%'; f.style.top = 30 + Math.random() * 45 + '%'; box.appendChild(f); setTimeout(() => f.remove(), 500);
    }, 520);
  }
  function award() {
    st.scene = 'award'; st.shown = 0;
    const a = st.night.awards[st.i], team = a.kind === 'team';
    scene('<div class="gx-k">' + h(T('Award {i} of {n}', { i: st.i + 1, n: st.night.awards.length })) + '</div><h2 class="gx-t">' + h(T(AWARDS[a.id][0])) + '</h2><div class="gx-sub">' + h(T(AWARDS[a.id][1])) + '</div>' +
      '<div class="gx-row gx-stage">' + a.nominees.map((n, i) => '<div class="gx-nom' + (team ? ' gx-veil' : '') + '" style="--i:' + i + '">' + (n.mine ? '<u>' + h(T('Yours')) + '</u>' : '') + crestOf(n.teamId) + '<h3>' + h(n.name) + '</h3>' + (a.kind === 'player' || team ? '<span>' + h(n.club) + '</span>' : '') + '<p><span>' + h(n.value) + '</span></p></div>').join('') + '</div>' +
      '<div class="gx-after"><button type="button" class="gx-env" data-gx="envelope"><i></i><u></u><em></em><b>' + h(T('Open the envelope')) + '</b></button></div>');
  }
  function envelope(button) {
    const a = st.night.awards[st.i], team = a.kind === 'team';
    if (button.disabled) return;
    button.disabled = true; button.classList.add('open');
    later(1100, () => {
      const cards = Array.from(el.querySelectorAll('.gx-nom'));
      let won;
      if (team) { const k = a.nominees.length - 1 - st.shown; won = [a.nominees[k]]; cards[k].classList.remove('gx-veil'); cards[k].classList.add('won'); st.shown++; burst(cards[k], 60, 420); }
      else { won = [a.nominees[a.winner]]; cards.forEach((c, i) => c.classList.add(i === a.winner ? 'won' : 'lost')); burst(cards[a.winner], 90, 560); }
      const yours = won.filter((w) => w.mine).length > 0, more = team && st.shown < a.nominees.length;
      if (yours) fireworks(a.id === 'poty' ? 7 : 3); else if (a.id === 'poty') fireworks(4);
      after('<div class="gx-name">' + h(won[0].name) + '</div>' + (yours ? '<div class="gx-yours">' + h(T("It's yours!")) + '  ' + h(worth(st.night.rules.prizes[a.id])) + '</div>' : '') +
        (yours && !st.speech && !more ? '<div class="gx-sub">' + h(T('The microphone is yours. What do you say?')) + '</div>' + choices('speak', Object.keys(SPEAK).filter((k) => st.night.rules.speeches[k].win), SPEAK, st.night.rules.speeches)
          : more ? '<button type="button" class="gx-go" data-gx="another">' + h(T('Next envelope')) + '</button>' : next()));
    });
  }
  const next = () => (st.i < st.night.awards.length - 1 ? go('next', 'Next award') : go('close-night', 'Finish the evening'));
  function after(html) { const box = $('.gx-after'); box.innerHTML = html; fit(); const first = box.querySelector('button'); if (first) first.focus(); const m = $('.gx-main'); m.scrollTop = m.scrollHeight; }
  function another() {
    // team award: a fresh envelope for the next of the three
    after('<button type="button" class="gx-env" data-gx="envelope"><i></i><u></u><em></em><b>' + h(T('Open the envelope')) + '</b></button>');
  }
  function closing() {
    if (st.speech || totals(st.night).wins.length) return summary(); // a speech for a win was made, or can no longer be
    st.scene = 'closing';
    scene('<div class="gx-k">' + h(T('The last word')) + '</div><h2 class="gx-t">' + h(T('Not your night')) + '</h2><div class="gx-sub">' + h(T('The cameras find you anyway. What do you do?')) + '</div>' +
      choices('last', Object.keys(SPEAK).filter((k) => !st.night.rules.speeches[k].win), SPEAK, st.night.rules.speeches));
  }
  function summary() {
    st.scene = 'summary';
    const t = totals(st.night), speech = st.speech && st.night.rules.speeches[st.speech].win === (t.wins.length > 0) ? st.speech : null;
    scene('<div class="gx-k">' + h(T('Season {n} winners', { n: st.night.season })) + '</div><h2 class="gx-t">' + h(t.wins.length ? T(t.wins.length === 1 ? 'One award for you' : '{n} awards for you', { n: t.wins.length }) : T('Until next year')) + '</h2>' +
      '<div class="gx-list">' + st.night.awards.map((a, i) => { const w = winnersOf(a); return '<div class="gx-win' + (w.some((x) => x.mine) ? ' mine' : '') + '" style="--i:' + i + '"><small>' + h(T(AWARDS[a.id][0])) + '</small><b>' + h(w.map((x) => x.name).join(', ')) + '</b></div>'; }).join('') + '</div>' +
      '<div class="gx-sub">' + h([t.money && C().mode !== 'player' ? T('Prize money {m}', { m: money(t.money) }) : '', st.arrival ? T(ARRIVE[st.arrival][0]) + ': ' + worth(st.night.rules.arrivals[st.arrival]) : '', speech ? T(SPEAK[speech][0]) + ': ' + worth(st.night.rules.speeches[speech]) : ''].filter(Boolean).join('   |   ')) + '</div>' +
      '<div class="gx-error" role="alert"></div>' + go('end', 'End the night'));
    if (t.wins.length) fireworks(6);
  }
  async function end(button) {
    button.disabled = true;
    let r = null;
    try { r = await window.hub.placeBet({ kind: 'uxg:' + JSON.stringify({ arrival: st.arrival, speech: st.speech }), ref: 0, teamId: 0, stake: 0 }); } catch (e) { console.error(e); }
    if (r && r.career) S = r; // eslint-disable-line no-global-assign
    if (r && r.ok !== false && r.career) { close(); render(); return; }
    if (el) { button.disabled = false; $('.gx-error').textContent = (r && r.error) || T('The night could not be saved. Try again.'); }
  }

  function act(what, node) {
    if (what === 'leave') return close();
    if (st.busy && what !== 'still') return;
    if (what === 'still') { st.still = !st.still; try { localStorage.setItem(KEY, st.still ? '1' : '0'); } catch (e) { /* not kept */ } return setStill(); }
    if (what === 'skip') return summary();
    if (what === 'arrive') { st.arrival = node.dataset.id; st.i = 0; return curtain(award); }
    if (what === 'envelope') return envelope(node);
    if (what === 'another') return another();
    if (what === 'speak') { st.speech = node.dataset.id; burst(node, 40, 360); return after('<div class="gx-sub">' + h(T(SPEAK[st.speech][1])) + '</div>' + next()); }
    if (what === 'next') return curtain(() => { st.i++; award(); });
    if (what === 'close-night') return curtain(closing);
    if (what === 'last') { st.speech = node.dataset.id; return summary(); }
    if (what === 'end') return end(node);
  }
  function setStill() {
    el.classList.toggle('still', st.still);
    $('[data-gx="still"]').textContent = T(st.still ? 'Animations: off' : 'Animations: on');
    if (st.still) { hush(); if (fx) { fx.stop(); fx = null; } $('.gx-flashes').innerHTML = ''; } else particles();
  }
  function particles() {
    const make = window.__recap && window.__recap.particles;
    if (!make || fx || st.still) return;
    fx = make($('.gx-fx'));
    fx.set({ style: 'champion', colors: ['#ffffff', '#ff8fbf', '#9fb4ff', '#35e0c4'] });
  }
  function keys(e) {
    if (!el) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  }
  function close() {
    if (!el) return;
    hush(); moves.forEach(clearTimeout); moves = [];
    if (fx) { fx.stop(); fx = null; }
    el.remove(); el = null; window.removeEventListener('keydown', keys, true);
  }
  function open() {
    const night = nightNow();
    if (!night || night.status !== 'open') return;
    close();
    if (!document.getElementById('gx-css')) { const s = document.createElement('style'); s.id = 'gx-css'; s.textContent = CSS; document.head.appendChild(s); }
    st = { night, scene: 'arrival', i: 0, shown: 0, arrival: null, speech: null, still: stored() };
    el = document.createElement('div');
    el.className = 'gx' + (st.still ? ' still' : '');
    el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T('Awards Night'));
    const b = (a, label) => '<button type="button" class="gx-b" data-gx="' + a + '">' + h(T(label)) + '</button>';
    el.innerHTML = '<div class="gx-bg" aria-hidden="true"><div class="gx-spot"></div><div class="gx-spot"></div><div class="gx-spot"></div><div class="gx-floor"></div></div><canvas class="gx-fx" aria-hidden="true"></canvas><div class="gx-flashes" aria-hidden="true"></div>' +
      '<div class="gx-valance" aria-hidden="true"></div><div class="gx-top"><div class="gx-brand">' + h(T('Awards Night')) + '</div><div class="gx-dots" aria-hidden="true"></div>' + b('skip', 'Skip to the winners') + b('still', st.still ? 'Animations: off' : 'Animations: on') + b('leave', 'Leave for now') + '</div><div class="gx-main"></div><div class="gx-curtain" aria-hidden="true"><i></i><i></i></div>';
    el.addEventListener('click', (e) => { e.stopPropagation(); const node = e.target.closest('[data-gx]'); if (node) act(node.dataset.gx, node); });
    document.body.appendChild(el);
    window.addEventListener('keydown', keys, true);
    particles();
    if (!st.still) { el.classList.add('shut'); st.busy = true; moves.push(setTimeout(() => { if (el) { el.classList.remove('shut'); st.busy = false; } }, 500)); }
    arrival();
  }

  window.__gala = { open, close, totals, AWARDS };

  // ---------- where it shows in the game ----------
  if (typeof document === 'undefined') return;
  if (!document.getElementById('gx-css')) { const s = document.createElement('style'); s.id = 'gx-css'; s.textContent = CSS; document.head.appendChild(s); }
  if (typeof nextMatchCardHtml === 'function') {
    const card = nextMatchCardHtml;
    nextMatchCardHtml = function () { // eslint-disable-line no-global-assign
      const night = nightNow();
      const invite = night && night.status === 'open' ? '<div class="card gx-card"><div class="card-h">' + h(T('Awards Night is tonight')) + '</div><div class="card-b"><div>' + h(T('Season {n}: your club is invited.', { n: night.season })) + '</div><button type="button" class="btn primary" data-gala="open">' + h(T('Attend')) + '</button></div></div>' : '';
      return invite + card.apply(this, arguments);
    };
  }
  const due = (date) => { const n = nightNow(); return !!n && n.status !== 'done' && n.date === date; };
  if (typeof dayMarksHtml === 'function') {
    const marks = dayMarksHtml; // both calendars draw their day marks through this
    dayMarksHtml = function (date) { return marks.apply(this, arguments) + (due(date) ? '<b class="gx-mark" title="' + h(T('Awards Night')) + '">&#9733;</b>' : ''); }; // eslint-disable-line no-global-assign
  }
  if (typeof advanceCardHtml === 'function') {
    const strip = advanceCardHtml;
    advanceCardHtml = function () { // eslint-disable-line no-global-assign
      const out = strip.apply(this, arguments), n = nightNow();
      if (!n || n.status === 'done') return out;
      const at = Math.round((Date.parse(n.date) - Date.parse(C().currentDate)) / 86400000);
      if (at < 0 || at > 4) return out;
      const parts = out.split('<div class="adv-day');
      if (parts[at + 1]) parts[at + 1] = parts[at + 1].replace('<div class="adv-vs empty"></div>', '<div class="adv-vs ev" title="' + h(T('Awards Night')) + '"><span class="adv-ev gx-adv">' + h(T('Awards')) + '</span></div>');
      return parts.join('<div class="adv-day');
    };
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-gala]'); if (b) { e.preventDefault(); e.stopPropagation(); open(); } }, true);
  try { render(); } catch (e) { /* no career open yet */ }
})();
