// World editor: the "Tournaments" tab. Edits wEd.world.tournaments (format and checks: src/engine/ct-format.js, loaded as
// window.__ctFormat); the game's own world save, export and import carry them. Official event dates for the calendar come from the
// injector (window.__ctCalendar = { rosterYear: { start, events: [[from, to, name]] } }). Styles: ct-editor-ui.js draws its own
// controls (classes tn-*), so the game's form styles don't reach into them.
(function () {
  'use strict';
  if (window.__ctEditorUI) return;
  const F = window.__ctFormat;
  if (!F || typeof worldEdHtml !== 'function' || typeof wLeftHtml !== 'function' || typeof wRightHtml !== 'function') return;
  window.__ctEditorUI = true;

  const TYPE = { single: 'Single elimination', double: 'Double elimination', groups: 'Round-robin groups', gsl: 'GSL groups', swiss: 'Swiss' };
  const BONUS = [['followers', 'Followers'], ['morale', 'Morale'], ['rating', 'Rating']];
  const SPREAD = { followers: 100, morale: 3, rating: 0.5 }; // what "random" starts with
  const TYPE_HELP = { single: 'One lost series and a club is out.', double: 'A first loss drops a club to the lower bracket, a second one ends its run.', groups: 'Every club plays everyone in its group; the best of each group go on.',
    gsl: 'Groups of 4 or 8 played as a small double elimination; the top half of each goes on.', swiss: 'Clubs meet others with the same record. Reach the wins to go on; as many losses and you are out.' };
  const AWARD_HELP = { mvp: 'The best player across the tournament, from its playoff clubs.', finalsMvp: 'The best player of the last match.', scorer: 'Most goals.', assists: 'Most assists.', saves: 'Most saves.', young: 'The best player aged 19 or younger.', underdog: 'The club that finishes furthest above its seed (a club award).', custom: 'Your own name, given for the most of one statistic.' };
  const ORGLESS = { any: 'Allowed', none: 'Not allowed', only: 'Only them' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let pick = null; // the tournament shown
  let cal = null; // open calendar: { stage, month: 'YYYY-MM', first: the first day clicked or null }
  let armed = null; // tournament whose delete button was pressed once
  let wiz = null; // the new-circuit form: { name, stops, clubs, finals }
  const fill = { style: 'balanced', paid: 8 }; // how "Auto-fill places" shares the pool
  let pools = {}; // the pool typed for a tournament, to compare with what its places pay (not saved in the world)
  let addType = 'scorer'; // the award "Add award" adds
  let openNotes = false; // the notes are folded unless opened, so editing does not shift the page
  let guide = null; // "Step by Step": { id, step, reached, open: the review parts being changed }

  const st = document.createElement('style');
  const P = '.pre.wed.tn-page';
  st.textContent =
    // the bar keeps one height whatever the status says
    '.pre.wed .wed-top{flex-wrap:nowrap;min-height:66px}.pre.wed .wed-status{flex:1 1 0;min-width:0;max-width:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    // the page: flat dark ground, the whole window
    P + '{gap:16px;padding:22px 18px 72px;background:#1a1c20;--tn-card:#25282e;--tn-in:#1b1e23;--tn-line:#353a43;--tn-line2:#474d58;--tn-text:#eef1f4;--tn-dim:#a3aab5;--tn-red:#e8575f;--tn-blue:#5b9be8;--tn-teal:#4fc3a1;--tn-amber:#f0b44c;--tn-green:#6fdc9b}' +
    P + '>.wed-top,' + P + '>.wed-body{width:min(1800px,100%)}' + P + '>.wed-top{background:var(--tn-card);border:1px solid var(--tn-line);border-radius:10px;box-shadow:none}' +
    P + '>.wed-body{background:none;box-shadow:none;padding:0;grid-template-columns:minmax(230px,290px) minmax(0,1fr);font-size:clamp(14px,.76vw,17px)}' + P + ' .pre-back{color:#eef1f4}' +
    P + ' .wed-left{gap:12px}' + P + ' .wed-right{padding-right:10px}' +
    '.tn-ui,.tn-side{font-family:"Segoe UI",system-ui,sans-serif;color:var(--tn-text);line-height:1.4}.tn-ui{display:grid;gap:1.3em;align-content:start}.tn-ui *,.tn-side *{box-sizing:border-box}' +
    '.tn-card{background:var(--tn-card);border:1px solid var(--tn-line);border-radius:10px;padding:1.6em 1.7em;display:grid;gap:1em;align-content:start;min-width:0}' +
    '.tn-ui h2{margin:0;font-family:"Bahnschrift SemiCondensed","Bahnschrift","Segoe UI",sans-serif;font-size:1.55em;font-weight:700;text-transform:uppercase;letter-spacing:.03em;line-height:1.1}.tn-ui h2 em{font-style:normal;font-size:.68em;color:var(--tn-dim);margin-left:.3em}' +
    '.tn-ui h3{margin:0;display:flex;align-items:center;gap:.75em;font-family:inherit;font-size:1.08em;font-weight:700;text-transform:none;letter-spacing:0;color:inherit}.tn-num{display:inline-grid;place-items:center;width:1.6em;height:1.6em;border-radius:50%;background:#3a404a;font-style:normal;font-size:.82em;font-weight:700;flex:none}' +
    '.tn-sub,.tn-desc{margin:0;color:var(--tn-dim);font-size:.89em;font-weight:400}.tn-card>h2+.tn-sub{margin-top:-.7em}' +
    '.tn-sec{display:grid;gap:.9em;border-top:1px solid var(--tn-line);padding-top:1.3em;margin-top:.2em}' +
    // controls
    '.tn-field{display:grid;gap:.4em;align-content:start;min-width:0}.tn-label{font-size:.77em;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--tn-dim)}.tn-grow{flex:1 1 14em}' +
    '.tn-ui .tn-in{font:inherit;font-weight:600;color:var(--tn-text);background:var(--tn-in);border:1px solid var(--tn-line2);border-radius:6px;padding:0 .75em;height:2.75em;width:100%;min-width:0;margin:0}' +
    '.tn-ui .tn-in:focus{outline:2px solid var(--tn-blue);outline-offset:-1px}.tn-ui .tn-in:disabled{opacity:.45}.tn-ui select.tn-in{cursor:pointer;padding-right:.3em}.tn-ui select.tn-in option{background:#1b1e23;color:#eef1f4}.tn-ui .tn-big{font-size:1.35em;height:2.4em}' +
    '.tn-ui input[type=checkbox]{width:1.25em;height:1.25em;margin:0;accent-color:var(--tn-blue);cursor:pointer;flex:none}' +
    '.tn-ui .tn-btn,.tn-side .tn-btn{font:inherit;font-size:.83em;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--tn-text);background:#343942;border:1px solid var(--tn-line2);border-radius:6px;min-height:3.1em;padding:0 1.2em;cursor:pointer;white-space:nowrap}' +
    '.tn-ui .tn-btn:hover,.tn-side .tn-btn:hover{background:#3f4550}.tn-ui .tn-btn:disabled,.tn-side .tn-btn:disabled{opacity:.4;cursor:default}.tn-ui .tn-btn:focus-visible,.tn-side .tn-btn:focus-visible,.tn-day:focus-visible{outline:2px solid var(--tn-amber);outline-offset:1px}' +
    '.tn-ui .tn-btn.primary,.tn-side .tn-btn.primary{background:var(--tn-red);border-color:var(--tn-red);color:#fff}.tn-ui .tn-btn.primary:hover,.tn-side .tn-btn.primary:hover{background:#d4454d}' +
    '.tn-ui .tn-btn.danger,.tn-side .tn-btn.danger{background:none;border-color:transparent;color:#ff7b81}.tn-ui .tn-btn.icon{background:none;border-color:transparent;font-size:1.35em;font-weight:400;padding:0;min-height:1.9em;color:#c8cdd5}.tn-ui .tn-btn.icon:hover{color:#ff7b81}' +
    // header card
    '.tn-headrow{display:flex;flex-wrap:wrap;gap:1.1em;align-items:flex-end}.tn-headrow .tn-clubs{width:8.5em}.tn-toggle{display:flex;align-items:center;gap:.8em;border:1px solid var(--tn-line2);border-radius:6px;padding:0 1.1em;height:3.25em;font-weight:700;cursor:pointer}' +
    '.tn-banner{border:1px solid #2f6b47;background:#1e3628;border-radius:8px}.tn-banner.warn{border-color:#75581f;background:#352c1b}.tn-banner.bad{border-color:#7d3338;background:#37232a}' +
    '.tn-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.7em;padding:.8em 1.1em;list-style:none}summary.tn-bar{cursor:pointer}summary.tn-bar::-webkit-details-marker{display:none}.tn-state{flex:1 1 16em;font-weight:700;color:var(--tn-green)}.warn .tn-state{color:var(--tn-amber)}.bad .tn-state{color:#ff9aa0}' +
    '.tn-chip{background:#1b1e23;border-radius:6px;padding:.4em .8em;font-size:.9em}.tn-chip b.ok{color:var(--tn-green)}.tn-chip b.over{color:var(--tn-amber)}.tn-notes{padding:0 1.3em 1em;display:grid;gap:.4em}.tn-notes ul{margin:0;padding-left:1.3em}' +
    // layout
    '.tn-fields.tn-money{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1.25fr) minmax(0,.9fr) auto;align-items:end}.tn-band>.tn-three{grid-template-columns:repeat(auto-fit,minmax(9.2em,1fr))}.tn-three>.tn-field.range{grid-column:span 2}.tn-side.tn-buttons>.tn-btn{flex:1 1 100%}' +
    '.tn-fields.tn-stagef>.tn-field{flex:1 1 8em}.tn-fields.tn-stagef>.tn-field.tn-grow{flex:1.5 1 11em}' +
    '.tn-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(37em,100%),1fr));gap:1.3em;align-items:start}.tn-low{display:flex;flex-wrap:wrap;gap:1.3em;align-items:flex-start}.tn-low>.tn-stages{flex:1.7 1 36em}.tn-low>.tn-awards{flex:1 1 28em}' +
    // who plays
    '.tn-meter{display:grid;gap:.55em}.tn-meter-h{display:flex;justify-content:space-between}.tn-meter-h b{color:var(--tn-green)}.tn-meter-h b.over{color:var(--tn-amber)}.tn-segs{display:flex;gap:3px;height:.7em}.tn-segs i{flex:1;background:#3a3f48;border-radius:2px}' +
    '.tn-segs i.sec{background:var(--tn-amber)}.tn-segs i.qual{background:var(--tn-blue)}.tn-segs i.fil{background:var(--tn-teal)}.tn-legend{display:flex;gap:1.2em;font-size:.89em;color:var(--tn-dim)}.tn-legend .on.sec{color:var(--tn-amber)}.tn-legend .on.qual{color:var(--tn-blue)}.tn-legend .on.fil{color:var(--tn-teal)}' +
    '.tn-opt{display:flex;align-items:flex-start;gap:1.1em;cursor:pointer}.tn-opt>span{display:grid;gap:.15em}.tn-opt .tn-in{width:6em;flex:none}.tn-opt input[type=checkbox]{margin:.15em .2em 0}' +
    '.tn-inline{display:flex;flex-wrap:wrap;align-items:center;gap:1em}.tn-inline>.tn-desc{flex:1 1 14em}.tn-inline .tn-field{width:8em}' +
    '.tn-box{border:1px solid var(--tn-line);border-radius:8px;padding:1.15em;display:grid;gap:.9em;min-width:0}.tn-box.blue{border-color:#4a6a90;background:#222b37}.tn-box-h{display:flex;justify-content:space-between;align-items:flex-start;gap:1em}.tn-box-h>div{display:grid;gap:.2em}' +
    '.tn-fields{display:flex;flex-wrap:wrap;gap:.9em;align-items:flex-end}.tn-fields>.tn-field{flex:1 1 9em}.tn-fields>.tn-field.tn-grow{flex:3 1 14em}.tn-fields>.tn-field.tn-narrow{flex:0 1 7em}' +
    '.tn-checks{display:flex;flex-wrap:wrap;gap:.6em}.tn-check{display:flex;align-items:center;gap:.7em;background:#303947;border-radius:6px;padding:.65em 1em;cursor:pointer}' +
    '.tn-adds{display:grid;grid-template-columns:repeat(auto-fit,minmax(15em,1fr));gap:.9em}.tn-adds>div{display:grid;gap:.45em;align-content:start}' +
    '.tn-three{display:grid;grid-template-columns:repeat(auto-fit,minmax(11em,1fr));gap:.9em;align-items:start}.tn-note{background:#1f2227;border-radius:8px;padding:.9em 1.1em;color:var(--tn-dim);font-size:.89em}' +
    // prizes
    '.tn-table{border:1px solid var(--tn-line);border-radius:8px;overflow:hidden}.tn-tr{display:grid;grid-template-columns:minmax(6.5em,.9fr) minmax(0,1.6fr) minmax(0,1.15fr) minmax(0,1.15fr) 2.4em;gap:.8em;align-items:center}' +
    '.tn-th{background:#1f2227;padding:.8em 1.1em;font-size:.77em;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--tn-dim)}.tn-band{border-top:1px solid var(--tn-line);padding:1.05em 1.1em;display:grid;gap:.6em}.tn-band>.tn-three{margin-left:calc(18% + .4em)}' +
    '.tn-upto{display:flex;align-items:center;gap:.6em}.tn-upto .tn-in{width:3.9em;text-align:center;flex:none;padding:0 .3em}.tn-tfoot{display:flex;justify-content:space-between;align-items:center;gap:1em;flex-wrap:wrap;border-top:1px solid var(--tn-line);background:#1f2227;padding:.9em 1.1em}.tn-tfoot .off{color:var(--tn-amber)}' +
    // followers / morale / rating
    '.tn-seg{display:flex}.tn-ui .tn-seg>*{border-radius:0;margin-left:-1px}.tn-ui .tn-seg>:first-child{border-radius:6px 0 0 6px;margin-left:0}.tn-ui .tn-seg>:last-child{border-radius:0 6px 6px 0}.tn-ui .tn-seg select.tn-in{flex:1.6 1 0}.tn-ui .tn-seg input.tn-in{flex:1 1 0;padding:0 .5em}.tn-seg i{display:grid;place-items:center;flex:none;padding:0 .35em;font-style:normal;color:var(--tn-dim);border:1px solid var(--tn-line2);background:#22252b}' +
    '.tn-help{margin:0;background:#1f2227;border-radius:8px;padding:1.1em 1.2em;display:grid;grid-template-columns:minmax(8em,11em) minmax(0,1fr);gap:.6em 1.2em;font-size:.89em;color:var(--tn-dim)}.tn-help dt{font-weight:700;color:var(--tn-text)}.tn-help dd{margin:0}' +
    // stages
    '.tn-stage-t{display:flex;align-items:center;gap:.7em;font-weight:700}.tn-box-h>.tn-stage-t{display:flex}.tn-stage-t span{color:var(--tn-dim)}.tn-stage-t em{font-style:normal;color:var(--tn-amber)}.tn-ui .tn-date{width:100%}' +
    // calendar
    '.tn-cal{background:#1f2227;border-radius:8px;padding:1em;display:grid;gap:.7em;max-width:36em}.tn-month{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}.tn-month>span{text-align:center;color:var(--tn-dim);font-size:.85em}' +
    '.tn-day{border:none;border-radius:4px;cursor:pointer;font:inherit;color:var(--tn-text);background:#2c3038;padding:.55em 0;border-bottom:3px solid transparent}.tn-day:hover{background:#3b414c}' +
    '.tn-day.off{border-bottom-color:var(--tn-amber)}.tn-day.own{box-shadow:inset 0 3px 0 var(--tn-blue)}.tn-day.other{background:#454c59}.tn-day.sel{background:var(--tn-red);color:#fff}.tn-day.past{opacity:.4}' +
    '.tn-key{display:inline-block;width:12px;height:12px;vertical-align:-1px;margin:0 4px 0 10px}' +
    // the list on the left
    '.tn-side.tn-buttons{display:flex;flex-wrap:wrap;gap:.6em}.tn-side.tn-list{display:grid;gap:.5em;align-content:start;overflow-y:auto;min-height:0}' +
    '.tn-side .tn-item{font:inherit;color:inherit;text-align:left;cursor:pointer;display:grid;gap:.2em;background:var(--tn-card);border:1px solid var(--tn-line);border-radius:8px;padding:.8em 1em;min-width:0}.tn-side .tn-item:hover{border-color:var(--tn-line2)}.tn-side .tn-item.on{border-color:var(--tn-blue);background:#222b37}' +
    '.tn-item b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tn-item small{color:var(--tn-dim)}.tn-fix{justify-self:start;background:var(--tn-red);color:#fff;border-radius:4px;padding:0 .5em;font-size:.75em;font-weight:700;text-transform:uppercase}' +
    // step by step
    '.tn-side .tn-item.tn-step{grid-template-columns:auto minmax(0,1fr);align-items:center;gap:.8em}.tn-step .tn-num{display:inline-grid;place-items:center;width:1.7em;height:1.7em;border-radius:50%;background:#3a404a;font-style:normal;font-size:.85em;font-weight:700}.tn-step.done .tn-num{background:#2f6b47}.tn-step.on .tn-num{background:var(--tn-blue);color:#fff}' +
    '.tn-ui.tn-guide{max-width:75em}.tn-nav{display:flex;justify-content:space-between;gap:1em}.tn-review{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(26em,100%),1fr));gap:1.3em;align-items:start}.tn-review>.tn-open{grid-column:1/-1;display:grid;gap:.7em}' +
    '.tn-sum{margin:0;display:grid;grid-template-columns:minmax(7em,12em) minmax(0,1fr);gap:.5em 1em}.tn-sum dt{color:var(--tn-dim)}.tn-sum dd{margin:0;font-weight:600;overflow-wrap:anywhere}';
  document.head.appendChild(st);

  // ---------- data ----------
  const list = () => (wEd && wEd.world.tournaments) || [];
  const current = () => list().find((t) => t.id === pick) || list()[0] || null;
  const calendar = () => { const all = window.__ctCalendar || {}; return all[(wEd.world.rosterYear || 2026)] || null; };
  const addDays = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const addYears = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCFullYear(t.getUTCFullYear() + n); return t.toISOString().slice(0, 10); };
  const day = (d) => (d ? Number(d.slice(8)) + ' ' + MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3) + ' ' + d.slice(0, 4) : '?');
  const firstDay = (t) => (t.stages[0] || {}).start || null;
  const clubsInto = (t, i) => (i ? t.stages[i - 1].advance : t.teams);
  const nextId = () => 't' + (Math.max(0, ...list().map((t) => Number(String(t.id).slice(1)) || 0)) + 1);
  const thousands = (n) => Math.round(n || 0).toLocaleString('en-US');
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const poolOf = (t) => (pools[t.id] != null ? pools[t.id] : F.payout(t.rewards, t.teams));

  // the same day in the first season: official dates are only known for that one, later seasons sit roughly a year apart
  function inFirstSeason(d) {
    const c = calendar(); if (!c || !d) return d;
    let k = 0;
    while (k < 40 && d >= addYears(c.start, k + 1)) k++;
    while (k > -40 && d < addYears(c.start, k)) k--;
    return addYears(d, -k);
  }
  const officialOn = (d) => { const c = calendar(), n = inFirstSeason(d); return c ? c.events.filter((e) => n >= e[0] && n <= e[1]).map((e) => e[2]) : []; };
  const rangeDays = (a, b) => { const out = []; for (let d = a; d && b && d <= b && out.length < 62; d = addDays(d, 1)) out.push(d); return out; };
  // does tournament o play on day d? A yearly one on the same dates of any year.
  const playsOn = (o, d, yearly) => o.stages.some((s) => s.start && s.end && rangeDays(s.start, s.end).some((x) => (o.repeat || yearly ? inFirstSeason(x) === inFirstSeason(d) : x === d)));

  // keep every stage's "clubs that go on" possible after anything changed
  function fit(t) {
    t.stages.forEach((s, i) => {
      const n = clubsInto(t, i);
      if (s.type === 'groups' && !F.advances(s, n).length) s.groups = [1, 2, 4, 8, 16].find((g) => F.advances({ ...s, groups: g }, n).length) || s.groups;
      if (s.type === 'gsl' && !F.advances(s, n).length) s.groupSize = s.groupSize === 8 ? 4 : 8;
      if (i === t.stages.length - 1) { s.advance = 1; return; }
      const ok = F.advances(s, n).filter((a) => a > 1);
      if (ok.length && !ok.includes(s.advance)) { const half = n / 2; s.advance = ok.slice().sort((a, b) => Math.abs(a - half) - Math.abs(b - half))[0]; }
    });
    if (!t.repeat) t.defending = 0;
  }
  const checked = () => F.cleanTournaments(list());
  // things that stop the tournament from being played
  const errorsOf = (t, c = checked()) => { const i = list().indexOf(t), own = c.tournaments[i]; return own ? c.errors.filter((m) => m.startsWith((own.name || own.id) + ': ')).map((m) => m.slice((own.name || own.id).length + 2)) : []; };
  // things worth knowing that are allowed
  function warningsOf(t) {
    const out = [], c = calendar();
    t.stages.forEach((s, i) => {
      if (!s.start || !s.end || s.end < s.start) return;
      const days = rangeDays(s.start, s.end);
      const official = [...new Set(days.flatMap(officialOn))];
      if (official.length) out.push('Stage ' + (i + 1) + ' is on the same days as ' + official.slice(0, 3).join(', ') + (official.length > 3 ? ' and ' + (official.length - 3) + ' more' : '') + (c && s.start >= addYears(c.start, 1) ? ' (going by the first season)' : '') + '.');
      for (const o of list()) if (o !== t && days.some((d) => playsOn(o, d, t.repeat))) out.push('Stage ' + (i + 1) + ' overlaps "' + (o.name || o.id) + '". A club in both plays both on those days.');
    });
    if (c && firstDay(t) && firstDay(t) < addDays(c.start, 2)) out.push('A career in this world starts on ' + day(c.start) + ': ' + (t.repeat ? 'the first edition is played a year after this date.' : 'this one is never played. Pick a later date or repeat it every year.'));
    if (F.promised(t) > t.teams) out.push('The entry rules promise ' + F.promised(t) + ' places and ' + t.teams + ' clubs play. They are used from the top (your club, defending champions, qualifiers, circuit, official winners, ranking, regions, wildcards); what is left over is not given.');
    if (t.limits.orgless === 'only') out.push('Only newer careers have Orgless clubs. Where there are too few, the tournament is called off.');
    return out;
  }

  // the first run of free days from `from` on, for a new stage
  function freeDates(from, len) {
    for (let k = 0, d = from; k < 300; k++, d = addDays(d, 1)) if (rangeDays(d, addDays(d, len - 1)).every((x) => !officialOn(x).length)) return [d, addDays(d, len - 1)];
    return [from, addDays(from, len - 1)];
  }
  const careerStart = () => { const c = calendar(); return c ? c.start : (wEd.world.rosterYear || 2026) + '-01-01'; };
  const band = (upTo, prize) => ({ upTo, prize, points: 0, cpoints: 0, followers: 0, morale: 0, rating: 0 });
  function make(name, teams, start, end, rewards) {
    return { id: nextId(), name: name.slice(0, F.MAX.name), teams, repeat: true, mine: false, defending: 0, qualify: [], circuit: null, official: [], ranking: [], regions: [], wildcards: 0, limits: { skipTop: 0, orgless: 'any' },
      stages: [{ type: 'single', bestOf: 5, finalBestOf: 7, start, end, advance: 1 }], rewards, awards: [] };
  }
  function blank() {
    const [start, end] = freeDates(addDays(careerStart(), 14), 3);
    return make('My tournament', 8, start, end, [band(1, 50000), band(2, 25000), band(4, 12500)]);
  }
  // stops, then a Finals for the best of them on circuit points
  function createCircuit() {
    const add = (t) => { wEd.world.tournaments = list().concat(t); return t; };
    const prizes = (teams, perClub) => F.autoPrizes({ teams, rewards: [] }, teams * perClub, 'balanced', 4);
    const name = wiz.name.trim() || 'Circuit', ids = [];
    let from = addDays(careerStart(), 21);
    for (let i = 0; i < wiz.stops && list().length < F.MAX.tournaments - 1; i++) {
      const [start, end] = freeDates(from, 3);
      ids.push(add(make(name.slice(0, 30) + ' · Stop ' + (i + 1), wiz.clubs, start, end, prizes(wiz.clubs, 10000))).id);
      from = addDays(end, 30);
    }
    const [start, end] = freeDates(from, 3), places = Math.min(wiz.finals, 64);
    const finals = add(make(name.slice(0, 30) + ' · Finals', places, start, end, prizes(places, 30000)));
    finals.circuit = { from: ids, places };
    pick = finals.id; wiz = null;
  }

  // money: a typed pool rescales the places there are; the rest of the rounding goes to the winner
  function sharePool(t, total) {
    pools[t.id] = total;
    const old = F.payout(t.rewards, t.teams);
    if (!old) { t.rewards = F.autoPrizes(t, total, fill.style, fill.paid); return; }
    for (const r of t.rewards) r.prize = Math.floor(((r.prize || 0) * total) / old);
    const first = t.rewards.slice().sort((a, b) => a.upTo - b.upTo)[0];
    first.prize += Math.max(0, Math.floor((total - F.payout(t.rewards, t.teams)) / Math.min(first.upTo, t.teams)));
  }
  // an amount as the form shows it
  const parts = (v) => (v && typeof v === 'object' ? ('pct' in v ? { mode: 'pct', v: v.pct, spread: 0 } : { mode: 'range', v: v.v, spread: v.spread || 0 }) : { mode: 'fixed', v: v || 0, spread: 0 });

  // ---------- pieces ----------
  const field = (label, control, cls, desc) => '<label class="tn-field' + (cls ? ' ' + cls : '') + '"><span class="tn-label">' + esc(label) + '</span>' + control + (desc ? '<small class="tn-desc">' + esc(desc) + '</small>' : '') + '</label>';
  const num = (path, v, min, max, label, step, extra) => '<input class="tn-in" type="number" data-tnf="' + path + '" value="' + (v == null ? 0 : v) + '" min="' + min + '" max="' + max + '"' + (step ? ' step="' + step + '"' : '') + (label ? ' aria-label="' + esc(label) + '"' : '') + (extra || '') + '>';
  // money reads with separators, which a number field cannot show
  const money = (path, v, max, label) => '<input class="tn-in" type="text" inputmode="numeric" data-num="1" data-max="' + max + '" data-tnf="' + path + '" value="' + thousands(v) + '"' + (label ? ' aria-label="' + esc(label) + '"' : '') + '>';
  const words = (path, v, max, cls) => '<input class="tn-in' + (cls ? ' ' + cls : '') + '" type="text" data-tnf="' + path + '" maxlength="' + max + '" value="' + esc(v) + '" spellcheck="false">';
  const select = (path, v, options, label) => '<select class="tn-in" data-tnf="' + path + '"' + (label ? ' aria-label="' + esc(label) + '"' : '') + '>' + options.map(([val, text]) => '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select>';
  const button = (action, text, extra, cls) => '<button type="button" class="tn-btn' + (cls ? ' ' + cls : '') + '" data-tn="' + action + '"' + (extra || '') + '>' + esc(text) + '</button>';
  const desc = (text) => '<small class="tn-desc">' + esc(text) + '</small>';
  const sub = (text) => '<p class="tn-sub">' + esc(text) + '</p>';
  const section = (n, title, body) => '<div class="tn-sec"><h3><i class="tn-num">' + n + '</i>' + title + '</h3>' + body + '</div>';
  const adder = (action, text, about, extra) => '<div>' + button(action, text, extra) + desc(about) + '</div>';
  // region ids of the world being edited, without the "_b" split
  const regions = () => { const seen = new Map(); for (const r of wEd.base) { const id = r.id.replace(/_b$/, ''); if (!seen.has(id)) seen.set(id, r.name.replace(/ B$/, '')); } return [...seen]; };
  const anywhere = () => [['', 'Anywhere']].concat(regions());

  // followers / morale / rating: a fixed number, a percentage, or a random amount around a number
  function amount(path, key, label, value) {
    const a = parts(value), step = key === 'rating' || a.mode === 'pct' ? '0.1' : '1', max = a.mode === 'pct' ? F.PCT[key] : F.CAPS[key];
    const hint = a.mode === 'range' ? 'Each gets ' + Math.max(0, Math.round((a.v - a.spread) * 10) / 10) + ' to ' + Math.round((a.v + a.spread) * 10) / 10 : a.mode === 'pct' ? 'Of what they have then' : '';
    return '<div class="tn-field' + (a.mode === 'fixed' ? '' : ' range') + '"><span class="tn-label">' + label + '</span><div class="tn-seg">' + select(path + '@mode', a.mode, [['fixed', 'Fixed'], ['pct', 'Percent'], ['range', 'Random']], label + ': how') +
      num(path + '@v', a.v, 0, max, label, step) + (a.mode === 'range' ? '<i>±</i>' + num(path + '@spread', a.spread, 0, max, label + ': random by', step) : a.mode === 'pct' ? '<i>%</i>' : '') + '</div>' + (hint ? '<small class="tn-desc">' + hint + '</small>' : '') + '</div>';
  }
  const bonuses = (path, o) => '<div class="tn-three">' + BONUS.map(([k, text]) => amount(path + k, k, text, o[k])).join('') + '</div>';

  function leftHtml() {
    const g = guided(); if (g) return stepsHtml(g);
    const c = checked();
    const items = list().map((t) => '<button type="button" class="tn-item' + (!wiz && t === current() ? ' on' : '') + '" data-tn="pick" data-id="' + esc(t.id) + '"><b>' + esc(t.name || 'No name') + '</b><small>' + t.teams + ' clubs · ' + esc(day(firstDay(t))) + (t.repeat ? ' · yearly' : '') + '</small>' + (errorsOf(t, c).length ? '<span class="tn-fix">Fix</span>' : '') + '</button>').join('');
    return '<div class="tn-side tn-buttons">' + button('new', '+ New tournament', list().length >= F.MAX.tournaments ? ' disabled' : '', 'primary') + button('wiz', '+ New circuit', list().length > F.MAX.tournaments - 3 ? ' disabled' : '') + button('guide', 'Step by Step', list().length >= F.MAX.tournaments ? ' disabled' : '') + '</div><div class="tn-side tn-list wed-list">' + (items || '<p class="tn-desc">No tournaments yet.</p>') + '</div>';
  }

  // the state of the tournament, with its numbers; what is to fix or worth knowing folds out of it
  function problemsHtml(t) {
    const errors = errorsOf(t), warnings = warningsOf(t), used = F.promised(t);
    const kind = errors.length ? ' bad' : warnings.length ? ' warn' : '';
    const state = errors.length ? errors.length + ' to fix before starting a career with this world' : warnings.length ? 'Ready to play · ' + warnings.length + ' good to know' : '✓ Ready to play. No clashes.';
    const chips = [['Who plays', Math.min(used, 99) + '/' + t.teams, used > t.teams ? 'over' : used === t.teams ? 'ok' : ''], ['Prizes', thousands(F.payout(t.rewards, t.teams))], ['Stages', t.stages.length], ['Awards', t.awards.length]]
      .map(([k, v, c]) => '<span class="tn-chip">' + k + ' <b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b></span>').join('');
    const bar = '<span class="tn-state">' + esc(state) + (kind ? ' ▾' : '') + '</span>' + chips;
    if (!kind) return '<div class="tn-banner"><div class="tn-bar">' + bar + '</div></div>';
    const part = (title, items) => (items.length ? '<span class="tn-label">' + title + '</span><ul>' + items.map((m) => '<li>' + esc(m) + '</li>').join('') + '</ul>' : '');
    return '<details class="tn-banner' + kind + '"' + (openNotes ? ' open' : '') + '><summary class="tn-bar" data-tn="notes">' + bar + '</summary><div class="tn-notes">' + part('To fix', errors) + part('Good to know', warnings) + '</div></details>';
  }

  function calendarHtml(t, i) {
    const s = t.stages[i], month = cal.month, [y, m] = month.split('-').map(Number), c = calendar();
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let cells = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => '<span>' + d + '</span>').join('') + '<span></span>'.repeat(lead);
    for (let n = 1; n <= count; n++) {
      const d = month + '-' + String(n).padStart(2, '0');
      const official = officialOn(d), own = list().filter((o) => o !== t && playsOn(o, d, t.repeat)).map((o) => o.name || o.id);
      const sel = s.start && s.end && d >= s.start && d <= s.end, other = t.stages.some((x, k) => k !== i && x.start && x.end && d >= x.start && d <= x.end);
      const tip = [day(d)].concat(official, own, sel ? ['this stage'] : [], other ? ['another stage'] : []).join(', ');
      cells += '<button type="button" class="tn-day' + (official.length ? ' off' : '') + (own.length ? ' own' : '') + (other ? ' other' : '') + (sel ? ' sel' : '') + (c && d < addDays(c.start, 2) ? ' past' : '') + '" data-tn="day" data-d="' + d + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" aria-pressed="' + !!sel + '">' + n + '</button>';
    }
    return '<div class="tn-cal"><div class="tn-box-h">' + button('month', '‹', ' data-by="-1" aria-label="Month before"', 'icon') + '<b>' + MONTHS[m - 1] + ' ' + y + '</b>' + button('month', '›', ' data-by="1" aria-label="Month after"', 'icon') + '</div><div class="tn-month">' + cells + '</div>' +
      '<small class="tn-desc">' + (cal.first ? 'Now click the last day (the same day again for one day).' : 'Click the first day, then the last day.') + '<br><span class="tn-key" style="margin-left:0;border-bottom:3px solid var(--tn-amber)"></span>Official event<span class="tn-key" style="box-shadow:inset 0 3px 0 var(--tn-blue)"></span>Another of yours<span class="tn-key" style="background:#454c59"></span>Another stage<span class="tn-key" style="background:var(--tn-red)"></span>This stage</small><div>' + button('cal-close', 'Done') + '</div></div>';
  }

  function stageHtml(t, s, i) {
    const p = 'stages.' + i + '.', n = clubsInto(t, i), last = i === t.stages.length - 1, bo = [1, 3, 5, 7].map((v) => [v, 'Best of ' + v]);
    const on = F.advances(s, n).filter((a) => a > 1);
    let extra = '';
    if (s.type === 'single' || s.type === 'double') extra = field(last ? 'Final' : 'Last round', select(p + 'finalBestOf', s.finalBestOf || s.bestOf, bo));
    if (s.type === 'groups') extra = field('Groups', num(p + 'groups', s.groups || 1, 1, 16));
    if (s.type === 'gsl') extra = field('Clubs per group', select(p + 'groupSize', s.groupSize || 4, [[4, '4'], [8, '8']]));
    if (s.type === 'swiss') extra = field('Wins to go through', select(p + 'wins', s.wins || 3, [[2, '2'], [3, '3'], [4, '4']]));
    return '<div class="tn-box"><div class="tn-box-h"><div class="tn-stage-t"><i class="tn-num">' + (i + 1) + '</i>' + n + ' clubs <span>→</span> <em>' + (last ? 'Champion' : s.advance + ' go on') + '</em></div>' + (t.stages.length > 1 ? button('stage-del', 'Remove', ' data-i="' + i + '"', 'danger') : '') + '</div><div class="tn-fields tn-stagef">' +
      field('Format', select(p + 'type', s.type, Object.entries(TYPE)), 'tn-grow') + field('Matches', select(p + 'bestOf', s.bestOf, bo)) + extra +
      (last || s.type === 'gsl' ? '' : field('Clubs that go on', select(p + 'advance', s.advance, (on.length ? on : [s.advance]).map((a) => [a, String(a)])))) +
      '<div class="tn-field tn-grow"><span class="tn-label">Dates</span>' + button('cal', day(s.start) + ' – ' + day(s.end), ' data-i="' + i + '" aria-expanded="' + !!(cal && cal.stage === i) + '"', 'tn-date') + '</div></div>' + desc(TYPE_HELP[s.type]) + (cal && cal.stage === i ? calendarHtml(t, i) : '') + '</div>';
  }

  // how many of the places the rules take, by section, one bar part per club
  function meterHtml(t) {
    const sum = (rows) => rows.reduce((a, r) => a + r.places, 0);
    const groups = [['sec', 'Secured', (t.mine ? 1 : 0) + t.defending + sum(t.official)], ['qual', 'Qualifying', sum(t.qualify) + (t.circuit ? t.circuit.places : 0) + sum(t.ranking)], ['fil', 'Filling the field', t.regions.reduce((a, r) => a + r.count, 0) + t.wildcards]];
    const cells = groups.flatMap(([cls, , n]) => Array(Math.min(n, 64)).fill(cls)).slice(0, t.teams);
    while (cells.length < t.teams) cells.push('');
    const used = F.promised(t);
    return '<div class="tn-meter"><div class="tn-meter-h"><span>Places set by rules</span><b' + (used > t.teams ? ' class="over"' : '') + '>' + used + ' of ' + t.teams + '</b></div><div class="tn-segs" aria-hidden="true">' + cells.map((c) => '<i' + (c ? ' class="' + c + '"' : '') + '></i>').join('') + '</div><div class="tn-legend">' +
      groups.map(([cls, label, n]) => '<span class="' + cls + (n ? ' on' : '') + '">' + label + ' ' + n + '</span>').join('') + '</div>' + (used < t.teams ? desc('The other ' + (t.teams - used) + ' places go to the strongest clubs.') : '') + '</div>';
  }

  const rule = (k, i, fields) => '<div class="tn-box"><div class="tn-fields">' + fields + button('rule-del', 'Remove', ' data-k="' + k + '" data-i="' + i + '"', 'danger') + '</div></div>';
  const places = (path, v, label = 'Places') => field(label, num(path, v, 1, 64), 'tn-narrow');
  const others = (t) => list().filter((o) => o !== t).map((o) => [o.id, o.name || o.id]);

  function securedHtml(t) {
    const official = t.official.map((r, i) => rule('official', i, field('Winners of the past year’s', select('official.' + i + '.event', r.event, Object.entries(F.OFFICIAL)), 'tn-grow') + field('From', select('official.' + i + '.region', r.region, anywhere())) + places('official.' + i + '.places', r.places))).join('');
    return '<label class="tn-opt"><input type="checkbox" data-tnf="mine"' + (t.mine ? ' checked' : '') + '><span><b>My club always plays</b>' + desc('Yours is in, whatever its results.') + '</span></label>' +
      '<label class="tn-opt">' + num('defending', t.defending, 0, 64, 'Defending: top of last edition', null, t.repeat ? '' : ' disabled') + '<span><b>Defending: top of last edition</b>' + desc('The best clubs of this tournament’s last edition come back (yearly tournaments).') + '</span></label>' +
      official + '<div class="tn-inline">' + button('official-add', '+ Official winners') + desc('Clubs that won an Open, a Major or Worlds in the 12 months before.') + '</div>';
  }

  function qualifyingHtml(t) {
    const from = others(t);
    const qualify = t.qualify.map((q, i) => rule('qualify', i, field('Best placed of', select('qualify.' + i + '.from', q.from, from.length ? from : [[q.from, q.from]]), 'tn-grow') + places('qualify.' + i + '.places', q.places))).join('');
    const circuit = t.circuit ? '<div class="tn-box blue"><div class="tn-box-h"><div><b>Circuit · best on points</b>' + desc('Points from these tournaments add up; the clubs with the most get in. Shown in Standings → Circuit.') + '</div>' + button('circuit-del', 'Remove', '', 'danger') + '</div><div class="tn-checks">' +
      (from.map(([id, name]) => '<label class="tn-check"><input type="checkbox" data-tnf="circuitfrom.' + esc(id) + '"' + (t.circuit.from.includes(id) ? ' checked' : '') + '>' + esc(name) + '</label>').join('') || desc('Make the tournaments that count first.')) + '</div><div class="tn-inline">' + field('Places', num('circuit.places', t.circuit.places, 1, 64)) + desc('Open a ticked tournament to see or change what its places are worth.') + '</div></div>' : '';
    const ranking = t.ranking.map((r, i) => rule('ranking', i, field('Most season points', select('ranking.' + i + '.region', r.region, anywhere()), 'tn-grow') + places('ranking.' + i + '.places', r.places))).join('');
    const lonely = from.length ? '' : ' disabled title="Needs a second tournament"';
    return qualify + circuit + ranking + '<div class="tn-adds">' + adder('qualify-add', '+ Qualifier', 'The best placed clubs of one earlier tournament.', lonely) + (t.circuit ? '' : adder('circuit-add', '+ Circuit', 'Points from several tournaments add up; the clubs with the most get in.', lonely)) + adder('ranking-add', '+ Season ranking', 'The most official season points when the field is drawn.') + '</div>';
  }

  function fillingHtml(t) {
    const region = t.regions.map((r, i) => rule('regions', i, field('Strongest clubs of', select('regions.' + i + '.id', r.id, regions()), 'tn-grow') + places('regions.' + i + '.count', r.count, 'Clubs'))).join('');
    return region + '<div class="tn-adds">' + adder('region-add', '+ Region', 'Its strongest clubs, by rating.') + adder('region-auto', '+ Share by region strength', 'Splits the places left: Europe and North America most, then MENA, then the rest.') + '</div><div class="tn-three">' +
      field('Wildcards', num('wildcards', t.wildcards, 0, 64), '', 'Clubs drawn at random.') + field('Leave out strongest', num('limits.skipTop', t.limits.skipTop, 0, 64), '', 'The world’s strongest clubs, this many, get no free place.') + field('Orgless clubs', select('limits.orgless', t.limits.orgless, Object.entries(ORGLESS)), '', 'Clubs without an organisation.') + '</div><div class="tn-note">Both limits apply to season ranking, region, wildcard and free places — not to places a club has earned.</div>';
  }

  const card = (title, about, body) => '<section class="tn-card"><h2>' + title + '</h2>' + (about ? sub(about) : '') + body + '</section>';
  const entryHtml = (t) => card('Who plays', 'Rules fill the field from top to bottom. Each club takes one place.', meterHtml(t) + section(1, 'Secured places', securedHtml(t)) + section(2, 'Qualifying', qualifyingHtml(t)) + section(3, 'Filling the field', fillingHtml(t)));

  // what the places of a stop are worth in the circuits it counts for
  function circuitHtml(t) {
    const feeds = list().filter((o) => o !== t && o.circuit && o.circuit.from.includes(t.id));
    if (!feeds.length) return '';
    const runs = [];
    for (let p = 1; p <= t.teams; p++) { const v = F.pointsByPlace(t.rewards, p), last = runs[runs.length - 1]; if (last && last.v === v) last.to = p; else runs.push({ from: p, to: p, v }); }
    const own = t.rewards.some((r) => r.cpoints);
    return '<div class="tn-box blue"><div><b>Circuit points of this tournament</b></div>' + desc('It counts for ' + feeds.map((o) => '"' + (o.name || o.id) + '"').join(', ') + '. ' + (own ? 'These are your numbers.' : 'These are the standard numbers.')) +
      '<div class="tn-checks">' + runs.map((r) => '<span class="tn-chip"><b>' + (r.to > r.from ? nth(r.from) + '–' + nth(r.to) : nth(r.from)) + '</b> ' + r.v + '</span>').join('') + '</div>' + desc('Change them under "Circuit pts" below. As soon as one row has a number, only your numbers count.') + '</div>';
  }

  // the place rows from the top, each with the places it covers
  function bandsOf(t) {
    let prev = 0;
    return t.rewards.slice().sort((a, b) => a.upTo - b.upTo).map((r) => {
      const from = prev + 1;
      prev = Math.max(prev, r.upTo);
      return [r, r.upTo > from ? from + '–' + r.upTo : nth(r.upTo)];
    });
  }

  function prizesHtml(t) {
    const rows = bandsOf(t).map(([r, places]) => {
      const i = t.rewards.indexOf(r), p = 'rewards.' + i + '.';
      return '<div class="tn-band"><div class="tn-tr"><div class="tn-upto">' + num(p + 'upTo', r.upTo, 1, 64, 'Up to place') + '<small class="tn-desc">' + places + '</small></div>' + money(p + 'prize', r.prize, F.CAPS.prize, 'Prize per club, ' + places) + num(p + 'points', r.points, 0, F.CAPS.points, 'Season points, ' + places) + num(p + 'cpoints', r.cpoints, 0, F.CAPS.cpoints, 'Circuit points, ' + places) +
        button('reward-del', '×', ' data-i="' + i + '" aria-label="Remove places ' + places + '"', 'icon') + '</div>' + bonuses(p, r) + '</div>';
    }).join('');
    const paid = [1, 2, 4, 8, 16, 32].filter((n) => n < t.teams).concat(t.teams);
    const out = F.payout(t.rewards, t.teams), pool = poolOf(t);
    return '<section class="tn-card"><h2>Prizes &amp; bonuses <em>per club</em></h2>' + sub('Money is the career’s dollars.') + circuitHtml(t) +
      '<div class="tn-fields tn-money">' + field('Prize pool', money('pool', pool, F.CAPS.prize * 64), 'tn-grow') + field('Shared', select('fill.style', fill.style, [['heavy', 'Winner takes most'], ['balanced', 'Balanced'], ['flat', 'Flat']])) + field('Places paid', select('fill.paid', paid.includes(fill.paid) ? fill.paid : paid[paid.length - 1], paid.map((n) => [n, 'Top ' + n]))) + button('auto-fill', 'Auto-fill places', '', 'primary') + '</div>' +
      sub('Auto-fill builds the places from the pool (an empty pool becomes 10,000 per club) and keeps bonuses where the last place matches.') +
      '<div class="tn-table"><div class="tn-tr tn-th"><span>Up to place</span><span>Prize per club</span><span>Season pts</span><span>Circuit pts</span><span></span></div>' + rows +
      '<div class="tn-tfoot">' + button('reward-add', '+ Add places', t.rewards.length >= F.MAX.rewards ? ' disabled' : '') + '<span' + (out !== pool ? ' class="off"' : '') + '>Paid out <b>' + thousands(out) + '</b> of ' + thousands(pool) + '</span></div></div>' +
      '<dl class="tn-help">' + [['Season points', 'Added to the official ranking: they help reach the Majors and Worlds.'], ['Circuit points', 'Count only for a circuit that lists this tournament.'], ['Followers', 'Go to the club.'], ['Morale, rating', 'Go to every player of the club; the rating gain lasts.'], ['Fixed · Percent · Random', 'The same number, a share of what they have then, or a number drawn around yours for each one.']].map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('') + '</dl></section>';
  }

  const awardName = (a) => (a.type === 'custom' ? a.name || F.AWARDS.custom : F.AWARDS[a.type]);
  function awardsHtml(t) {
    const boxes = t.awards.map((a, i) => {
      const p = 'awards.' + i + '.', label = awardName(a);
      const groups = t.stages.length && t.stages[t.stages.length - 1].type === 'groups';
      return '<div class="tn-box"><div class="tn-box-h"><div><b>' + esc(label) + (a.type === 'underdog' ? ' (a club)' : '') + '</b>' + desc(a.type === 'finalsMvp' && groups ? 'The last stage is a group, so there is no final to pick this from.' : AWARD_HELP[a.type]) + '</div>' + button('award-del', '×', ' data-i="' + i + '" aria-label="Remove ' + esc(label) + '"', 'icon') + '</div>' +
        '<div class="tn-fields">' + (a.type === 'custom' ? field('Award name', words(p + 'name', a.name || '', F.MAX.name), 'tn-grow') + field('Won by the most', select(p + 'stat', a.stat, Object.entries(F.STATS))) : '') + field(a.type === 'underdog' ? 'Prize to the club' : 'Prize', money(p + 'prize', a.prize, F.CAPS.prize)) + '</div>' + bonuses(p, a) + '</div>';
    }).join('');
    const free = Object.entries(F.AWARDS).filter(([k]) => k === 'custom' || !t.awards.some((a) => a.type === k));
    return '<section class="tn-card tn-awards"><h2>Awards</h2>' + sub('Picked from the matches.') + boxes + '<div class="tn-fields">' + field('Award', select('add.award', free.some((x) => x[0] === addType) ? addType : free[0][0], free), 'tn-grow') + button('award-add', '+ Add award', t.awards.length >= F.MAX.awards ? ' disabled' : '') + '</div></section>';
  }

  function wizardHtml() {
    return '<div class="tn-ui"><section class="tn-card"><h2>New circuit</h2>' + sub('Makes yearly stop tournaments on free dates and a Finals for the clubs with the most circuit points. Change anything in them afterwards.') +
      '<div class="tn-fields">' + field('Circuit name', words('wiz.name', wiz.name, 30), 'tn-grow') + field('Stops', num('wiz.stops', wiz.stops, 2, 8), 'tn-narrow') + field('Clubs per stop', num('wiz.clubs', wiz.clubs, 4, 64)) + field('Clubs in the Finals', num('wiz.finals', wiz.finals, 2, 64)) + '</div><div class="tn-inline">' + button('wiz-create', 'Create circuit', '', 'primary') + button('wiz-cancel', 'Cancel') + '</div></section></div>';
  }

  const basicsHtml = (t) => field('Tournament name', words('name', t.name, F.MAX.name, 'tn-big'), 'tn-grow') + field('Clubs', num('teams', t.teams, 2, F.MAX.teams, null, null, ' style="font-size:1.35em;height:2.4em"'), 'tn-clubs') +
    '<label class="tn-toggle"><input type="checkbox" data-tnf="repeat"' + (t.repeat ? ' checked' : '') + '>Every year</label>';
  const REPEAT_HELP = 'Every year: the tournament comes back on the same dates each season. Otherwise it is played once.';
  const stagesHtml = (t) => '<section class="tn-card tn-stages"><h2>Stages</h2>' + sub('Clubs that go on from a stage play the next one. "Best of 5" means the first to 3 games wins the series.') + t.stages.map((s, i) => stageHtml(t, s, i)).join('') +
    (t.stages.length < F.MAX.stages ? '<div>' + button('stage-add', '+ Add a stage') + '</div>' : '') + '</section>';

  function rightHtml() {
    const g = guided(); if (g) return guideHtml(g);
    if (wiz) return wizardHtml();
    const t = current();
    if (!t) return '<div class="tn-ui"><section class="tn-card"><h2>Your tournaments</h2>' + sub('They are part of this world: saved in it, exported and imported with it, and played in every new career started from it, next to the official season.') + '</section></div>';
    pick = t.id;
    return '<div class="tn-ui"><section class="tn-card"><div class="tn-headrow">' + basicsHtml(t) + button('copy', 'Duplicate') + button('delete', armed === t.id ? 'Delete it?' : 'Delete', '', 'danger') + '</div>' +
      sub(REPEAT_HELP) + '<div id="tn-problems">' + problemsHtml(t) + '</div></section>' +
      '<div class="tn-pair">' + entryHtml(t) + prizesHtml(t) + '</div><div class="tn-low">' + stagesHtml(t) + awardsHtml(t) + '</div></div>';
  }

  // ---------- step by step: the same controls a few at a time, then everything on one page ----------
  const nameOf = (id) => { const o = list().find((x) => x.id === id); return o ? o.name || o.id : id; };
  const regionName = (id) => (id ? (regions().find((r) => r[0] === id) || [id, id])[1] : 'Anywhere');
  const joined = (items) => items.filter(Boolean).join(' · ') || 'None';
  const extras = (o) => BONUS.map(([k, text]) => { const a = parts(o[k]); return a.mode === 'range' ? text + ' ' + a.v + ' ± ' + a.spread : a.v ? text + ' +' + a.v + (a.mode === 'pct' ? '%' : '') : ''; });
  const picking = (title, about, body) => (t) => card(title, about, meterHtml(t) + body(t));
  // each step: its name, its controls, and what was set as [label, value] rows
  const STEPS = [
    ['Basics', (t) => card('Basics', REPEAT_HELP, '<div class="tn-headrow">' + basicsHtml(t) + '</div>'),
      (t) => [['Name', t.name || 'No name'], ['Clubs', t.teams], ['Played', t.repeat ? 'Every year' : 'Once']]],
    ['Stages & dates', stagesHtml,
      (t) => t.stages.map((s, i) => ['Stage ' + (i + 1), joined([TYPE[s.type], 'Best of ' + s.bestOf, (s.type === 'single' || s.type === 'double') && 'last round best of ' + (s.finalBestOf || s.bestOf),
        s.type === 'groups' && 'groups: ' + (s.groups || 1), s.type === 'gsl' && 'clubs per group: ' + (s.groupSize || 4), s.type === 'swiss' && 'wins to go through: ' + (s.wins || 3),
        clubsInto(t, i) + ' clubs → ' + (i === t.stages.length - 1 ? 'champion' : s.advance + ' go on'), day(s.start) + ' – ' + day(s.end)])])],
    ['Secured places', picking('Secured places', 'Clubs that are in before anything else. Leave it as it is if there are none.', securedHtml),
      (t) => [['My club', t.mine ? 'Always plays' : 'No secured place'], ['Defending', t.defending ? 'Top ' + t.defending + ' of last edition' : 'None'], ['Official winners', joined(t.official.map((r) => F.OFFICIAL[r.event] + ' (' + regionName(r.region) + '): ' + r.places))]]],
    ['Qualifying', picking('Qualifying', 'Places a club earns through results.', qualifyingHtml),
      (t) => [['Qualifiers', joined(t.qualify.map((q) => nameOf(q.from) + ': ' + q.places))], ['Circuit', t.circuit ? t.circuit.places + ' places from ' + (t.circuit.from.map(nameOf).join(', ') || 'no tournaments yet') : 'None'], ['Season ranking', joined(t.ranking.map((r) => regionName(r.region) + ': ' + r.places))]]],
    ['Filling the field', picking('Filling the field', 'Who gets the places left. Without rules the strongest clubs take them.', fillingHtml),
      (t) => [['Regions', joined(t.regions.map((r) => regionName(r.id) + ': ' + r.count))], ['Wildcards', t.wildcards], ['Strongest left out', t.limits.skipTop], ['Orgless clubs', ORGLESS[t.limits.orgless]]]],
    ['Prizes & bonuses', prizesHtml,
      (t) => bandsOf(t).map(([r, places]) => [places, joined([thousands(r.prize) + ' per club', r.points && r.points + ' season pts', r.cpoints && r.cpoints + ' circuit pts', ...extras(r)])]).concat([['Paid out', thousands(F.payout(t.rewards, t.teams))]])],
    ['Awards', awardsHtml,
      (t) => (t.awards.length ? t.awards.map((a) => [awardName(a), joined([thousands(a.prize), a.type === 'custom' && 'most ' + F.STATS[a.stat], ...extras(a)])]) : [['Awards', 'None']])]
  ];
  const REVIEW = STEPS.length;
  const guided = () => (guide && list().find((t) => t.id === guide.id)) || null;

  function stepsHtml(t) {
    const items = STEPS.map((s) => s[0]).concat('Review').map((name, i) => {
      const on = i === guide.step, done = !on && i <= guide.reached;
      return '<button type="button" class="tn-item tn-step' + (on ? ' on' : done ? ' done' : '') + '" data-tn="g-step" data-i="' + i + '"' + (on ? ' aria-current="step"' : '') + '><i class="tn-num">' + (done ? '✓' : i + 1) + '</i><b>' + esc(name) + '</b></button>';
    }).join('');
    // buttons first: the game's left column gives the second block the free height
    return '<div class="tn-side tn-buttons">' + button('g-done', 'Close and keep') + button('g-cancel', armed === t.id ? 'Delete it?' : 'Cancel and delete', '', 'danger') + '</div><nav class="tn-side tn-list wed-list" aria-label="Steps">' + items + '</nav>';
  }

  function reviewHtml(t) {
    return '<div class="tn-review">' + STEPS.map(([name, body, rows], i) => (guide.open[i]
      ? '<div class="tn-open">' + body(t) + '<div>' + button('g-open', 'Done with ' + name, ' data-i="' + i + '"', 'primary') + '</div></div>'
      : card(esc(name), '', '<dl class="tn-sum">' + rows(t).map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(String(v)) + '</dd>').join('') + '</dl><div>' + button('g-open', 'Change', ' data-i="' + i + '" aria-label="Change ' + esc(name) + '"') + '</div>'))).join('') + '</div>';
  }

  function guideHtml(t) {
    const k = guide.step, last = k === REVIEW;
    return '<div class="tn-ui tn-guide">' + card(last ? 'Review' : 'Step ' + (k + 1) + ' of ' + (REVIEW + 1), last ? 'Everything you set. Change anything here, then finish.' : 'Saved as you go. Go back any time with the bar on the left.', '<div id="tn-problems">' + problemsHtml(t) + '</div>') +
      (last ? reviewHtml(t) : STEPS[k][1](t)) + '<div class="tn-nav">' + button('g-step', '‹ Back', ' data-i="' + Math.max(0, k - 1) + '"' + (k ? '' : ' disabled')) +
      (last ? button('g-done', 'Finish', '', 'primary') : button('g-step', 'Next: ' + (k + 1 === REVIEW ? 'Review' : STEPS[k + 1][0]) + ' ›', ' data-i="' + (k + 1) + '"', 'primary')) + '</div></div>';
  }

  // ---------- redraw: only the two columns, keeping scroll and the field in use ----------
  const keyOf = (el) => (el && el.dataset ? (el.dataset.tnf ? '[data-tnf="' + el.dataset.tnf + '"]' : el.dataset.tn ? '[data-tn="' + el.dataset.tn + '"]' + ['i', 'k', 'd', 'by', 'id'].filter((k) => el.dataset[k] != null).map((k) => '[data-' + k + '="' + el.dataset[k] + '"]').join('') : null) : null);
  const typed = (el) => el.type === 'number' || !!el.dataset.num; // fields that hold a number
  function redraw() {
    if (!wEd || wTab !== 'tournaments') return;
    const key = keyOf(document.activeElement);
    for (const [id, html] of [['w-left', wLeftHtml], ['w-right', wRightHtml]]) {
      const box = document.getElementById(id); if (!box) return;
      const scroller = () => (id === 'w-left' ? box.querySelector('.wed-list') : box), top = (scroller() || {}).scrollTop || 0;
      box.innerHTML = html();
      if (scroller()) scroller().scrollTop = top;
    }
    const tabCount = document.querySelector('[data-tn="tab"]'); if (tabCount) tabCount.innerHTML = tabText();
    const back = key && document.querySelector('.wed ' + key);
    if (back) { back.focus({ preventScroll: true }); if (typed(back)) back.select(); } // as Tab would have
  }
  let due = false, held = false; // a redraw waiting for the mouse button: replacing a button between press and release loses the click
  const changed = () => { due = false; wSaveSoon(); redraw(); };
  const flush = () => { if (due && !held) changed(); };
  document.addEventListener('pointerdown', () => { held = true; }, true);
  for (const up of ['pointerup', 'pointercancel']) document.addEventListener(up, () => { held = false; setTimeout(flush, 0); }, true);

  function set(t, path, el) {
    if (path === 'pool') { sharePool(t, Math.max(0, Math.round(Number(el.value) || 0))); return; }
    if (path.startsWith('circuitfrom.')) { const id = path.slice(12); t.circuit.from = t.circuit.from.filter((x) => x !== id).concat(el.checked ? [id] : []); return; }
    const [where, part] = path.split('@'), keys = where.split('.'), last = keys.pop(), obj = keys.reduce((o, k) => o && o[k], t);
    if (!obj) return;
    if (part) { // one field of an amount
      const a = parts(obj[last]);
      if (part === 'mode') { a.mode = el.value; if (a.mode === 'range' && !a.spread) a.spread = SPREAD[last]; if (a.mode === 'pct') a.v = Math.min(a.v, F.PCT[last]); } else a[part] = Number(el.value);
      obj[last] = a.mode === 'pct' ? { pct: a.v } : a.mode === 'range' ? { v: a.v, spread: a.spread } : last === 'rating' ? a.v : Math.round(a.v);
      return;
    }
    obj[last] = el.type === 'checkbox' ? el.checked : typed(el) || /^(bestOf|finalBestOf|groupSize|wins|advance|paid)$/.test(last) ? Number(el.value) : el.value;
  }
  const mineField = (e) => wEd && wTab === 'tournaments' && e.target && e.target.dataset && e.target.dataset.tnf;
  // typing words: save as you go and refresh the list and the state, without redrawing the field being typed in
  document.addEventListener('input', (e) => {
    if (!mineField(e) || e.target.type !== 'text' || e.target.dataset.num) return;
    if (e.target.dataset.tnf === 'wiz.name') { if (wiz) wiz.name = e.target.value; return; }
    const t = current(); if (!t) return;
    set(t, e.target.dataset.tnf, e.target);
    const left = document.getElementById('w-left'), notes = document.getElementById('tn-problems');
    if (left) left.innerHTML = leftHtml();
    if (notes) notes.innerHTML = problemsHtml(t);
    wSaveSoon();
  });
  document.addEventListener('change', (e) => {
    if (!mineField(e) || (e.target.type === 'text' && !e.target.dataset.num)) return;
    const el = e.target, path = el.dataset.tnf;
    if (el.dataset.num) el.value = String(Math.min(Number(el.dataset.max), Number(String(el.value).replace(/[^0-9]/g, '')) || 0));
    if (el.type === 'number') { const n = Number(el.value) || 0; el.value = Math.max(Number(el.min), Math.min(Number(el.max), el.step === '0.1' ? Math.round(n * 10) / 10 : Math.round(n))); }
    // the two forms that are not part of a tournament
    if (path === 'add.award') { addType = el.value; return; }
    if (path.startsWith('wiz.')) { if (wiz) wiz[path.slice(4)] = Number(el.value); return; }
    if (path.startsWith('fill.')) { set({ fill }, path, el); return; }
    const t = current(); if (!t) return;
    set(t, path, el);
    fit(t);
    due = true;
    wSaveSoon();
    if (!typed(el)) held = false; // a drop-down list swallows the release
    setTimeout(flush, 0); // after the focus has moved on
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-tn]');
    if (!el || !wEd || el.disabled) return;
    const a = el.dataset.tn, i = Number(el.dataset.i), t = current();
    if (a === 'tab') { wTab = 'tournaments'; wPick = null; cal = null; wiz = null; render(); return; }
    if (a === 'notes') { openNotes = !openNotes; return; }
    if (a !== 'delete' && a !== 'g-cancel') armed = null;
    if (a === 'new') { const n = blank(); wEd.world.tournaments = list().concat(n); pick = n.id; cal = null; wiz = null; changed(); return; }
    if (a === 'pick') { pick = el.dataset.id; cal = null; wiz = null; redraw(); return; }
    if (a === 'wiz') { wiz = { name: 'My circuit', stops: 2, clubs: 16, finals: 8 }; cal = null; redraw(); return; }
    if (a === 'wiz-cancel') { wiz = null; redraw(); return; }
    if (a === 'wiz-create') { if (wiz) { createCircuit(); changed(); } return; }
    if (a === 'guide') { const n = blank(); wEd.world.tournaments = list().concat(n); pick = n.id; guide = { id: n.id, step: 0, reached: 0, open: {} }; cal = null; wiz = null; changed(); return; }
    if (!t) return;
    if (a === 'g-step') {
      Object.assign(guide, { step: i, reached: Math.max(guide.reached, i), open: {} }); cal = null; redraw();
      const page = document.getElementById('w-right'); if (page) page.scrollTop = 0;
      return;
    }
    if (a === 'g-open') { guide.open[i] = !guide.open[i]; cal = null; redraw(); return; }
    if (a === 'g-done') { guide = null; cal = null; redraw(); return; }
    const other = () => (list().find((o) => o !== t) || {}).id;
    if (a === 'copy') { const n = JSON.parse(JSON.stringify(t)); n.id = nextId(); n.name = (t.name + ' copy').slice(0, F.MAX.name); wEd.world.tournaments = list().concat(n); pick = n.id; }
    else if (a === 'delete' || a === 'g-cancel') {
      if (armed !== t.id) { armed = t.id; redraw(); return; }
      wEd.world.tournaments = list().filter((o) => o !== t);
      for (const o of list()) { o.qualify = o.qualify.filter((q) => q.from !== t.id); if (o.circuit) o.circuit.from = o.circuit.from.filter((x) => x !== t.id); }
      delete pools[t.id]; // the next tournament may get this id
      armed = null; pick = null; cal = null; guide = null;
    } else if (a === 'region-add') t.regions.push({ id: regions()[0][0], count: 1 });
    else if (a === 'region-auto') t.regions = F.regionShare(Math.max(0, t.teams - (F.promised(t) - t.regions.reduce((n, r) => n + r.count, 0))), regions().map((r) => r[0]));
    else if (a === 'qualify-add') t.qualify.push({ from: other(), places: 1 });
    // a new circuit starts with every tournament that ends before this one
    else if (a === 'circuit-add') t.circuit = { from: list().filter((o) => o !== t && (o.stages[o.stages.length - 1] || {}).end < firstDay(t)).map((o) => o.id), places: Math.min(4, t.teams) };
    else if (a === 'circuit-del') t.circuit = null;
    else if (a === 'official-add') t.official.push({ event: 'major', region: '', places: 1 });
    else if (a === 'ranking-add') t.ranking.push({ region: '', places: Math.min(4, t.teams) });
    else if (a === 'rule-del') t[el.dataset.k].splice(i, 1);
    else if (a === 'stage-add') {
      const prev = t.stages[t.stages.length - 1], from = prev && prev.end ? addDays(prev.end, 1) : firstDay(blank()), [start, end] = freeDates(from, 2);
      t.stages.push({ type: 'single', bestOf: 5, finalBestOf: 7, start, end, advance: 1 });
      cal = null;
    } else if (a === 'stage-del') { t.stages.splice(i, 1); cal = null; }
    else if (a === 'auto-fill') {
      const paid = fill.paid >= t.teams ? t.teams : fill.paid, total = poolOf(t) || t.teams * 10000;
      t.rewards = F.autoPrizes(t, total, fill.style, paid);
      pools[t.id] = total;
    } else if (a === 'reward-add') t.rewards.push(band(Math.min(64, Math.max(0, ...t.rewards.map((r) => r.upTo)) * 2 || 1), 0));
    else if (a === 'reward-del') t.rewards.splice(i, 1);
    else if (a === 'award-add') {
      const free = Object.keys(F.AWARDS).filter((k) => k === 'custom' || !t.awards.some((x) => x.type === k)), type = free.includes(addType) ? addType : free[0];
      t.awards.push({ type, ...(type === 'custom' ? { name: '', stat: 'goals' } : {}), prize: 5000, followers: 0, morale: 0, rating: 0 });
    } else if (a === 'award-del') t.awards.splice(i, 1);
    else if (a === 'cal') { const s = t.stages[i]; cal = cal && cal.stage === i ? null : { stage: i, month: (s.start || careerStart()).slice(0, 7), first: null }; redraw(); return; }
    else if (a === 'cal-close') { cal = null; redraw(); return; }
    else if (a === 'month') { cal.month = addDays(cal.month + '-15', 30 * Number(el.dataset.by)).slice(0, 7); redraw(); return; }
    else if (a === 'day') {
      const s = t.stages[cal.stage], d = el.dataset.d;
      if (cal.first && d >= cal.first) { s.start = cal.first; s.end = d; cal.first = null; }
      else { s.start = s.end = d; cal.first = d; }
    } else return;
    fit(t);
    changed();
  });

  // ---------- into the game's editor ----------
  const tabText = () => 'Tournaments' + (list().length ? ' <span class="wed-count">' + list().length + '</span>' : '');
  const edHtml = worldEdHtml, left = wLeftHtml, right = wRightHtml;
  worldEdHtml = function () { // eslint-disable-line no-global-assign
    return edHtml.apply(this, arguments).replace('class="pre wed"', wTab === 'tournaments' ? 'class="pre wed tn-page"' : 'class="pre wed"').replace('</div><div id="w-status"', '<button class="wed-tab' + (wTab === 'tournaments' ? ' on' : '') + '" data-tn="tab">' + tabText() + '</button></div><div id="w-status"');
  };
  wLeftHtml = function () { return wTab === 'tournaments' ? leftHtml() : left.apply(this, arguments); }; // eslint-disable-line no-global-assign
  wRightHtml = function () { return wTab === 'tournaments' ? rightHtml() : right.apply(this, arguments); }; // eslint-disable-line no-global-assign
  if (typeof openWorld === 'function') { const open = openWorld; openWorld = function () { pick = null; cal = null; armed = null; wiz = null; guide = null; pools = {}; return open.apply(this, arguments); }; } // eslint-disable-line no-global-assign
  // on this tab the bar only says how much there is to fix (the words are in the page and in the tooltip), so it never jumps
  if (typeof wStatusHtml === 'function') {
    const status = wStatusHtml;
    wStatusHtml = function () { // eslint-disable-line no-global-assign
      if (wTab !== 'tournaments') return status.apply(this, arguments);
      const errors = (wEd && wEd.errors) || [];
      return errors.length ? '<span class="wed-warn" title="' + esc(errors.join('\n')) + '">' + errors.length + ' to fix in this world</span>' : '';
    };
  }
  if (typeof worldChangesText === 'function') {
    const text = worldChangesText;
    worldChangesText = function (w) { // eslint-disable-line no-global-assign
      const own = text.apply(this, arguments), n = w && w.tournaments;
      if (!n) return own;
      const mine = n + (n === 1 ? ' tournament' : ' tournaments');
      return w.clubs || w.players || w.squads ? own + ', ' + mine : mine;
    };
  }
})();
