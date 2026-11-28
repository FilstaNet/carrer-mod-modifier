'use strict';
// Champion pictures for the tournaments the game has none for: the Kick-Off Weekend, the Challenger and Winter Cups, the
// Esports World Cup, the Last Chance Qualifier and the 1v1 / 2v2 events. The images (src/champions, handed over as data URLs in window.__champArt) are drawn in the game's
// own champion-poster layout, with the winner in the empty space under the title. Injected last.
(function () {
  const art = window.__champArt || {};
  if (window.__champArtUI || typeof trophyArtHtml !== 'function') return;
  window.__champArtUI = true;
  // where the winner goes: left, top, width, height in per cent of the picture (most have a panel painted for it)
  const BOX = { default: [8, 57, 52, 28], challenger: [8, 61, 52, 27], open1v1: [7, 55, 51, 32], worlds1v1: [7.5, 58, 51, 27], open2v2: [7, 57, 46, 28], worlds2v2: [7, 58, 53, 30] };
  const NAMES = [['kickoff', /Kick-Off Weekend/i], ['winter', /Winter Cup/i], ['challenger', /Challenger Cup/i], ['ewc', /Esports World Cup/i], ['lcq', /Last Chance Qualifier/i]];
  // which picture: by the event when the story names one; our own events' stories carry only the headline
  const keyOf = (story, event) => {
    if (event) {
      if (event.mode === 1 || event.mode === 2) return (event.kind === 'finals' ? 'worlds' : 'open') + event.mode + 'v' + event.mode;
      return event.winter ? 'winter' : ['kickoff', 'ewc', 'lcq', 'challenger'].indexOf(event.kind) >= 0 ? event.kind : null;
    }
    const hit = NAMES.find(([, re]) => re.test(String((story && story.headline) || '')));
    return hit ? hit[0] : null;
  };
  const poster = trophyArtHtml;
  window.trophyArtHtml = function (story, event) {
    const key = keyOf(story, event), url = key && art[key];
    const team = url && story && story.teamId != null ? teamById(story.teamId) : null;
    if (!url || !team) return poster.apply(this, arguments);
    const [left, top, width, height] = BOX[key] || BOX.default;
    const what = event ? event.name : (String(story.headline).match(/\bwin (?:the )?(.+?)\.?$/i) || [])[1] || '';
    const picture = 'url(\'' + url + '\')', dark = typeof crestIsDark === 'function' && crestIsDark(team);
    return '<div class="hero-champ-poster" data-champ="' + key + '"><div class="hcp-under" style="background-image:' + picture + '"></div><div class="hcp-stage" style="background-image:' + picture + '">' +
      '<div class="hcp-club ink-white" style="left:' + left + '%;top:' + top + '%;width:' + width + '%;height:' + height + '%">' +
      '<div class="hcp-crest' + (dark ? ' on-dark' : '') + '">' + crest(team, 'big') + '</div><div class="hcp-text"><div class="hcp-name' + (team.name.length > 16 ? ' long' : '') + '">' + esc(team.name) + '</div>' +
      '<div class="hcp-what">' + esc(what) + '</div></div></div></div></div>';
  };
  window.__champArtKey = keyOf;

  // The game announces a 1v1 / 2v2 winner as a line of news only. For a few days after your region's Open and the World
  // Championship, Home also leads with the champion card. Added to the page's headlines while drawing; nothing is saved.
  const DAYS = 4;
  const winners = () => {
    const c = C(), now = Date.parse((c || {}).currentDate);
    return (((c || {}).duels || {}).events || []).filter((e) => {
      const since = (now - Date.parse(e.endDate)) / 86400000;
      return e.stage === 'done' && e.championId != null && since >= 0 && since <= DAYS && art[keyOf(null, e)] && (e.kind === 'finals' || e.regionId === c.userRegion) && teamById(e.championId);
    }).map((e) => ({ id: 'champ-' + e.id, kind: 'title', eventId: e.id, teamId: e.championId, headline: tl('{champ} win the {event}', { champ: e.championName || teamById(e.championId).name, event: e.name }), body: '' }));
  };
  if (typeof newsHeroHtml === 'function') {
    const hero = newsHeroHtml;
    window.newsHeroHtml = function () {
      const own = S && S.headlines;
      let extra = [];
      try { extra = winners(); } catch (e) { extra = []; }
      if (!extra.length) return hero.apply(this, arguments);
      S.headlines = extra.concat(own || []);
      try { return hero.apply(this, arguments); } finally { S.headlines = own; }
    };
  }
})();
