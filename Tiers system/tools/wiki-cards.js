'use strict';
// Parsers for the participant lists on cached Liquipedia pages ({{TeamCard}} and {{TeamParticipants|{{Opponent}}}} layouts).
function parseCards(text) {
  const out = [];
  const re = /\{\{TeamCard\s*\n([\s\S]*?)\n\}\}/g;
  let m;
  while ((m = re.exec(text))) {
    const kv = {};
    for (const line of m[1].split('\n')) {
      if (!line.startsWith('|')) continue;
      for (const seg of line.slice(1).split('|')) { const e = seg.match(/^(\w+)=(.*)$/); if (e) kv[e[1]] = e[2].trim(); }
    }
    const players = ['p1', 'p2', 'p3'].map((k, i) => (kv[k] ? { name: kv[k], link: kv[`p${i + 1}link`] || null, flag: kv[`p${i + 1}flag`] || null } : null)).filter(Boolean);
    out.push({ name: kv.team, players });
  }
  return out;
}

function parseOpponents(text) {
  const out = [];
  const parts = text.split('{{Opponent|').slice(1);
  for (const part of parts) {
    const name = part.split('\n')[0].replace(/\|.*$/, '').trim();
    const players = [];
    const re = /\{\{Person\|([^|}\n]+)((?:\|[^}\n]*)?)\}\}/g;
    let m;
    // stop at the next team: parts are already split on {{Opponent|
    while ((m = re.exec(part))) {
      const params = Object.fromEntries(m[2].split('|').filter(Boolean).map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
      if (params.type === 'staff' || params.status === 'sub') continue;
      players.push({ name: m[1].trim(), link: params.link || null, flag: params.flag || null });
    }
    out.push({ name, players });
  }
  return out;
}

module.exports = { parse: (text) => (/\{\{TeamCard\s*\n/.test(text) ? parseCards(text) : parseOpponents(text)) };
