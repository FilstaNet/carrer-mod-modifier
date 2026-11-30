'use strict';
// Attaches the Tier B mod to a RUNNING game, from inside the game's main process. Shared by:
//  - launcher/start.js  (evaluates tryAttach() through the inspector port)
//  - tiers-shim.js      (direct launch: the shim lives in resources/app and polls tryAttach() itself)
// No game file is edited: it wraps the loaded engine module in memory and adds the UI code to each game page.
// tryAttach() returns 'wait' (engine not loaded yet, e.g. beta gate still open), 'already', 'wrapped', 'no-require',
// 'error: ...' or, with opts.probe, a JSON diagnostic string.
const fs = require('fs');
const path = require('path');
const Module = require('module');

const SRC = path.join(__dirname, '..');
const LOGOS = path.join(SRC, 'teams_logos');
const UI = ['ui/tier-ui.js', 'engine/academy.js', 'ui/academy-ui.js', 'ui/matches-ui.js', 'ui/player-story-ui.js', 'ui/logos-ui.js', 'ui/ux-ui.js', 'ui/ux-season-ui.js', 'ui/ux-office-ui.js', 'ui/ux-social-ui.js', 'engine/ux-persona.js', 'ui/ux-bets-ui.js', 'engine/ux-bets-rules.js', 'ui/world-ui.js', 'ui/ux-club-ui.js', 'ui/ux-staff-ui.js', 'ui/late-texts.js', 'ui/late-ui.js', 'ui/late-host-ui.js', 'ui/late-legacy-ui.js', 'ui/late-manager-ui.js', 'ui/ux-awards-ui.js', 'ui/double-groups-ui.js', 'ui/u64-ui.js', 'ui/ux-update-ui.js', 'ui/ux-scrims-ui.js', 'ui/ux-thread-ui.js', 'ui/ux-fastsim-ui.js', 'ui/player-vanilla-ui.js', 'ui/player-extras-ui.js', 'engine/player-talk.js', 'ui/player-talk-ui.js', 'engine/player-lines.js', 'ui/champ-art-ui.js', 'ui/season-recap-ui.js', 'ui/ux-gala-ui.js', 'ui/ux-standings-ui.js', 'ui/ux-bracket-path-ui.js', 'engine/ux-trophies.js', 'ui/ux-cabinet-ui.js', 'engine/ct-format.js', 'ui/ct-editor-ui.js', 'ui/ct-career-ui.js', 'ui/ux-broadcast-ui.js', 'engine/ux-almanac.js', 'ui/ux-almanac-ui.js', 'ui/ux-deals-ui.js', 'ui/ux-overview-ui.js', 'ui/ux-music-ui.js', 'ui/player-agency-ui.js']
  .map((f) => path.join(SRC, f));

// The page scripts run as one script. One that fails (a newer game renamed something, say) must not take every script after it down too.
const guard = (name, code) => 'try{\n' + code + '\n}catch(e){(window.__modErrors=window.__modErrors||[]).push(' + JSON.stringify(name) + '+": "+(e&&e.message||e));console.error(e)}';

function tryAttach(opts = {}) {
  const LOG = opts.log || path.join(process.env.TEMP || '.', 'btier-injector.log');
  const log = (m) => { try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch (e) { /* logging must never break the game */ } };
  const keys = Object.keys(Module._cache);
  const lk = keys.find((k) => /engine[\\/]league\.js$/.test(k));
  if (opts.probe) return JSON.stringify({ node: process.version, modules: keys.length, league: !!lk, type: process.type });
  if (!lk) return 'wait';
  const engine = Module._cache[lk].exports;
  if (engine.__btier) return 'already';
  const ek = keys.find((k) => /engine[\\/]events\.js$/.test(k));
  try {
    const { wrapEngine } = require(path.join(SRC, 'engine', 'btier-state.js'));
    const tk = keys.find((k) => /engine[\\/]titles\.js$/.test(k));
    let broken = ek ? 0 : 1; // engine parts that did not install (a newer game, say): said under the version label
    const attachLog = (m) => { if (/^btier: .* failed:/.test(m)) broken++; log(m); };
    wrapEngine(engine, { log: attachLog, u64: true, titles: tk ? Module._cache[tk].exports : null, events: ek ? Module._cache[ek].exports : null, brandsFile: path.join(path.dirname(lk), '..', 'data', 'media-brands.json') });
    log('hooked engine (generateLeague, advance, startNextSeason); events module ' + (ek ? 'found' : 'MISSING'));
    try { // World editor: Tier B teams and players editable like Tier A (btier-world.js wraps the game's world module in memory)
      const wk = keys.find((k) => /engine[\\/]world\.js$/.test(k));
      if (wk) { require(path.join(SRC, 'engine', 'btier-world.js')).wrapWorld(Module._cache[wk].exports, { log }); require(path.join(SRC, 'engine', 'ct-format.js')).wrapWorld(Module._cache[wk].exports, { log }); log('world editor: Tier B and custom tournaments hooked'); } else log('world editor: engine/world.js not loaded, Tier B not editable');
    } catch (e) { log('world editor hook failed: ' + e.stack); }
    try { // self-check inside the real runtime on a throw-away league (never saved, never touches the loaded career)
      const real = JSON.parse(fs.readFileSync(path.join(path.dirname(lk), '..', 'data', 'rlcs-2027.json'), 'utf8'));
      let sd = 1; const rnd = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
      const st = engine.generateLeague({ teamName: real.regions[0].teams[0].name, real, startDate: engine.careerStartFor(2027), calendar: 'rlcs', economy: 'real' }, rnd);
      log('selfcheck: teams ' + st.teams.length + ', regions ' + st.regions.length + ', unified ' + !!st.u64 + ', orgless ' + st.teams.filter((t) => t.orgless).length);
    } catch (e) { broken++; log('selfcheck failed: ' + e.stack); }
    try { // Player Career: the game's main process answers its betting and creator calls for a manager only
      const { ipcMain } = require('electron');
      const open = (channels, tries) => {
        const handlers = ipcMain._invokeHandlers;
        const left = channels.filter((channel) => {
          const own = handlers && handlers.get(channel);
          if (own) handlers.set(channel, engine.openToPlayer(own));
          return !own;
        });
        if (!left.length) return;
        if (tries) setTimeout(() => open(left, tries - 1), 500); else log('player extras: not opened: ' + left.join(', '));
      };
      if (engine.openToPlayer) open(require(path.join(SRC, 'engine', 'player-extras.js')).CHANNELS, 20);
    } catch (e) { log('player extras: channels not opened: ' + e.stack); }
    try { // renderer side: injected into the game window each time its page finishes loading (also after the beta gate)
      const { app, BrowserWindow } = require('electron');
      const [tierUi, acadSrc, acadUi, matchesUi, storyUi, logosUi, uxUi, uxSeasonUi, uxOfficeUi, uxSocialUi, personaSrc, uxBetsUi, betRulesSrc, worldUi, clubUi, staffUi, lateTexts, lateUi, lateHostUi, lateLegacyUi, lateManagerUi, awardsUi, dgUi, u64Ui, updateUi, scrimsUi, threadUi, fastSimUi, playerUi, extrasUi, talkSrc, talkUi, linesSrc, champUi, recapUi, galaUi, liveUi, pathUi, trophySrc, cabinetUi, ctFormatSrc, ctEditorUi, ctCareerUi, broadcastUi, almSrc, almUi, dealsUi, overviewUi, musicUi, agencyUi] = UI.map((f) => {
        const code = fs.readFileSync(f, 'utf8'); // files shared with the engine are wrapped as modules below
        return path.basename(path.dirname(f)) === 'ui' ? guard(path.basename(f), code) : code;
      });
      // Tier B club logos (src/teams_logos): club name -> svg text; file = abbreviation without special characters
      const logoMap = {};
      try {
        const ab = JSON.parse(fs.readFileSync(path.join(LOGOS, 'tier_b_team_abbreviations.json'), 'utf8'));
        for (const k of Object.keys(ab)) {
          const f = [k, k.replace(/[^A-Za-z0-9]/g, '')].map((n) => path.join(LOGOS, 'output_logos', n + '.svg')).find((x) => fs.existsSync(x));
          if (f) logoMap[ab[k]] = fs.readFileSync(f, 'utf8');
        }
      } catch (e) { log('logos failed: ' + e.message); }
      let prize = {}; try { prize = require(path.join(SRC, 'engine', 'ux-prize.js'))(ek ? Module._cache[ek].exports : null); } catch (e) { log('prize tables failed: ' + e.message); }
      let worldBase = [];
      try {
        const ab = JSON.parse(fs.readFileSync(path.join(LOGOS, 'tier_b_team_abbreviations.json'), 'utf8')), byName = {};
        for (const k of Object.keys(ab)) byName[ab[k]] = k;
        worldBase = require(path.join(SRC, 'engine', 'btier-world.js')).editorRegions(undefined, engine.clubStars, byName);
      } catch (e) { log('world editor base failed: ' + e.message); }
      let worldExtraA = {};
      try {
        const ab = JSON.parse(fs.readFileSync(path.join(LOGOS, 'tier_b_team_abbreviations.json'), 'utf8')), byName = {};
        for (const k of Object.keys(ab)) byName[ab[k]] = k;
        const realFile = path.join(path.dirname(lk), '..', 'data', 'rlcs-2027.json');
        worldExtraA = require(path.join(SRC, 'engine', 'btier-world.js')).editorExtraA(JSON.parse(fs.readFileSync(realFile, 'utf8')), engine.clubStars, byName);
      } catch (e) { log('world editor extra Tier A failed: ' + e.message); }
      let ctCalendar = {};
      try { // World editor: official event dates for the tournament calendar
        const realFile = path.join(path.dirname(lk), '..', 'data', 'rlcs-2027.json');
        ctCalendar = require(path.join(SRC, 'engine', 'ct-engine.js')).officialCalendar(engine, JSON.parse(fs.readFileSync(realFile, 'utf8')), [2026, 2027]);
      } catch (e) { log('tournament calendar failed: ' + e.message); }
      // champion pictures for our events: the page may only load its own files or data URLs
      const champArt = {};
      for (const key of ['kickoff', 'winter', 'ewc', 'lcq', 'challenger', 'open1v1', 'open2v2', 'worlds1v1', 'worlds2v2']) {
        try { champArt[key] = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(SRC, 'champions', key + '.jpg')).toString('base64'); } catch (e) { log('champion picture ' + key + ' failed: ' + e.message); }
      }
      let modVer = '0.0.0'; try { modVer = require('../../version.json').version; } catch (e) { /* label only */ }
      // second version label under the game's own (same look): the Modifier's version
      const modLabel = '(function(){var g=document.querySelector(".version-label");if(!g||document.querySelector(".mod-version-label"))return;var e=document.createElement("div");e.className="version-label mod-version-label"+(g.classList.contains("version-label-frameless")?" version-label-frameless":"");e.style.top="34px";e.textContent="v' + modVer + ' Modifier"+(' + broken + '||window.__modErrors?" (part of it did not load)":"");document.body.appendChild(e);})();';
      // academy.js is shared with the engine; in the page it is exposed as window.__academy
      const ui = 'window.__uxPrize=' + JSON.stringify(prize) + ';(function(){const module={exports:{}};' + personaSrc + ';window.__uxPersona=module.exports;})();(function(){const module={exports:{}};' + betRulesSrc + ';window.__uxBetRules=module.exports;})();window.__btierLogos=' + JSON.stringify(logoMap) + ';' + tierUi + ';(function(){const module={exports:{}};' + acadSrc + ';window.__academy=module.exports;})();' + acadUi + ';' + matchesUi + ';' + storyUi + ';' + logosUi + ';' + uxUi + ';' + uxSeasonUi + ';' + uxOfficeUi + ';' + uxSocialUi + ';' + threadUi + ';' + uxBetsUi + ';window.__btierWorldBase=' + JSON.stringify(worldBase) + ';window.__btierWorldExtraA=' + JSON.stringify(worldExtraA) + ';' + worldUi + ';' + clubUi + ';' + staffUi + ';' + lateTexts + ';' + lateUi + ';' + lateHostUi + ';' + lateLegacyUi + ';' + lateManagerUi + ';' + awardsUi + ';' + dgUi + ';' + u64Ui + ';' + scrimsUi + ';' + fastSimUi + ';' + updateUi + ';' + playerUi + ';' + extrasUi + ';(function(){const module={exports:{}};' + linesSrc + ';window.__playerLines=module.exports;})();(function(){const module={exports:{}};' + talkSrc + ';window.__playerTalk=module.exports;})();' + talkUi + ';window.__champArt=' + JSON.stringify(champArt) + ';' + champUi + ';' + recapUi + ';' + galaUi + ';' + liveUi + ';' + pathUi + ';' + '(function(){const module={exports:{}};' + trophySrc + ';window.__cabinetRules=module.exports;})();' + cabinetUi + ';(function(){const module={exports:{}};' + ctFormatSrc + ';window.__ctFormat=module.exports;})();window.__ctCalendar=' + JSON.stringify(ctCalendar) + ';' + ctEditorUi + ';' + ctCareerUi + ';' + broadcastUi + ';(function(){const module={exports:{}};' + almSrc + ';window.__almanacRules=module.exports;})();' + almUi + ';' + dealsUi + ';' + overviewUi + ';' + musicUi + ';' + agencyUi + ';' + modLabel;
      // the page's own functions, before any mod file: Player Career gets them back (ui/player-vanilla-ui.js)
      // taken once per page: a second injection would otherwise save the mod's own wrappers as "the game's functions"
      const snapshot = 'if(!window.__gameFns){window.__gameFns={};Object.keys(window).forEach(function(k){if(typeof window[k]==="function")window.__gameFns[k]=window[k]});}';
      const updater = require(path.join(SRC, 'engine', 'ux-update.js'));
      const music = require(path.join(SRC, 'engine', 'ux-music.js'));
      const run = snapshot + ui + ';(window.__modErrors||[]).join("; ")';
      const inject = (wc) => { try { if (/renderer.index.html/.test(wc.getURL())) { updater.bridge(wc, log); music.bridge(wc, log); wc.executeJavaScript(run).then((failed) => { if (failed) log('ui parts failed: ' + failed); }).catch((e) => log('ui inject failed: ' + e.message)); } } catch (e) { log('ui inject error: ' + e.message); } };
      const watch = (w) => { inject(w.webContents); w.webContents.on('did-finish-load', () => inject(w.webContents)); };
      BrowserWindow.getAllWindows().forEach(watch);
      app.on('browser-window-created', (e, w) => w.webContents.on('did-finish-load', () => inject(w.webContents)));
      log('ui hook installed');
    } catch (e) { log('ui hook failed: ' + e.stack); }
    // later, not now: closing inside this call drops its answer, and the launcher would report a failed attach
    if (opts.closeInspector) setTimeout(() => { try { require('inspector').close(); } catch (e) { /* not open */ } }, 1500);
    return 'wrapped';
  } catch (e) { log('hook failed: ' + e.stack); return 'error: ' + e.message; }
}

module.exports = { tryAttach, guard, UI };
