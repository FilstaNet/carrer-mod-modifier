'use strict';
// The Player Career lines as a plain text file to edit by hand.
//   node tools/player-lines-text.js export   writes player-lines.txt from src/engine/player-lines.js
//   node tools/player-lines-text.js import   reads player-lines.txt back into src/engine/player-lines.js
const fs = require('fs');
const path = require('path');
const JS = path.join(__dirname, '..', 'src', 'engine', 'player-lines.js');
const TXT = path.join(__dirname, '..', 'player-lines.txt');

const GUIDE = `# Player Career lines. One line of text = one message. Add as many as you like under any [section].
# Do not change or add [section] names. Lines starting with # are ignored. Apostrophes and quotes are fine.
#
# ANSWERS are written like this:      + what you say | what they say back
#   + friendly (relationship up), = neutral (a little up), - cold (down)
#   Put "> " in front to continue that conversation, ">> " to go one step further:
#       + Looks sharp. Send a pic. | sending it now
#       > + Clean. Keep that one. | knew you had taste
#
# TALK / <who> <subject> / say    what you say (one is picked each day)
# TALK / <who> <subject> / good   their answer when it goes well      (it must fit every "say" line of that subject)
# TALK / <who> <subject> / flat   their answer when it does not
# TALK / <who> <subject> / goodReplies, flatReplies   what you can say to their answer (answer format above)
# PERSONA / <type> / good, flat   extra words a better player with that personality adds
# STYLES / <playstyle>            answers about that playstyle
# INCOMING / <type>               conversations they start. "? their first message" opens one, its answers follow.
#                                 Types: chat, win, loss, duo (a friendly first answer plays ranked), advice, praise, banter,
#                                 trash (mean ones, a cold answer makes a rival), leaving, benched, slump, away (they worry),
#                                 headsup (a friend offers to mention you to their manager)
# NOTEREPLY / <kind>              what you can say to their news
# NOTES / word, recommend, look, tip, follow   messages about favours, your agent, a follow ({clubs} = club names)
# SOCIAL / reply...               answers under your Y posts (about a win, a loss, practice, anything)
# SOCIAL / ...Post                posts about you; {you} becomes your Y handle
# POSTS / <group>                 ready-made Y posts ({team} = your club, {opp} = next opponent)
`;

const HEADER = `'use strict';
// Player Career words: everything said in the Chat talks and the ready-made Y posts. Data only, shared by the engine and the
// page (injected as window.__playerLines). To edit comfortably: node tools/player-lines-text.js export / import.
`;

const isLeaf = (v) => typeof v === 'string' || Array.isArray(v);
function leaves(node, at = []) {
  return isLeaf(node) ? [[at, node]] : Object.entries(node).flatMap(([k, v]) => leaves(v, at.concat(k)));
}
const format = (data) => GUIDE + leaves(data).map(([at, v]) => '\n[' + at.join(' / ') + ']\n' + [].concat(v).join('\n') + '\n').join('');

// data: the current lines; sections absent from the text keep theirs
function parse(text, data) {
  const out = JSON.parse(JSON.stringify(data)), known = new Map(leaves(out).map(([at, v]) => [at.join(' / '), { at, one: typeof v === 'string' }]));
  const found = new Map();
  let section = null;
  text.replace(/^﻿/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line[0] === '#') return;
    const head = line.match(/^\[(.+)\]$/);
    if (head) {
      section = head[1].split('/').map((x) => x.trim()).join(' / ');
      if (!known.has(section)) throw new Error('line ' + (i + 1) + ': no such section [' + section + ']');
      if (!found.has(section)) found.set(section, []);
    } else {
      if (!section) throw new Error('line ' + (i + 1) + ': text before the first [section]');
      found.get(section).push(line);
    }
  });
  for (const [name, lines] of found) {
    const { at, one } = known.get(name);
    if (!lines.length || (one && lines.length > 1)) throw new Error('[' + name + '] needs ' + (one ? 'exactly one line' : 'at least one line'));
    // answers and conversations must keep their shape, or the game would drop them silently
    const answers = /Replies$|^NOTEREPLY|^INCOMING/.test(name);
    const bad = answers && lines.find((x) => !(/^(?:>\s*)*[+=-]\s*.+\|.+$/.test(x) || (at[0] === 'INCOMING' && /^\?\s*\S/.test(x))));
    if (bad) throw new Error('[' + name + '] not understood: ' + bad);
    if (at[0] === 'INCOMING' && lines[0][0] !== '?') throw new Error('[' + name + '] must start with a "? their message" line');
    at.slice(0, -1).reduce((o, k) => o[k], out)[at[at.length - 1]] = one ? lines[0] : lines;
  }
  return out;
}

const writeJs = (data) => fs.writeFileSync(JS, HEADER + '\nmodule.exports = ' + JSON.stringify(data, null, 1) + ';\n');

module.exports = { format, parse, writeJs, leaves };

if (require.main === module) {
  const data = require(JS), what = process.argv[2];
  if (what === 'export') { fs.writeFileSync(TXT, '﻿' + format(data)); console.log('written ' + TXT); }
  else if (what === 'import') {
    try {
      const next = parse(fs.readFileSync(TXT, 'utf8'), data);
      writeJs(next);
      console.log('imported: ' + leaves(next).reduce((a, [, v]) => a + [].concat(v).length, 0) + ' lines');
    } catch (e) { console.error(e.message); process.exit(1); }
  } else { console.error('use: export or import'); process.exit(1); }
}
