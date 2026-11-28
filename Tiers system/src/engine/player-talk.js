'use strict';
// Player Career talks and relationships: the hired coach, the hired agent, teammates and other players, ranked duos and the
// messages they send first. What a relationship is worth over time is in player-bonds.js. Pure rules, shared by the engine and
// the page (injected as window.__playerTalk). Stored in state.playerTalk. The engine answers placeBet 'uxc:{"a":"talk",..}'.

// Anti-farming limits, all UNCONFIRMED placeholders: talks a day, days before the same person talks again, days before the
// same kind of effect can happen again
const PER_DAY = 3;
const PERSON_WAIT = 5;
const EFFECT_WAIT = { trust: 7, form: 7, followers: 3 };
const KEEP = 16; // messages kept per person
const SHOWN = 5; // subjects offered at a time; the choice changes daily

// Relationship 0-100, starting in the middle. All numbers below are UNCONFIRMED placeholders.
const START = 50, GOOD = 70, CLOSE = 85, BAD = 30;
const FRIEND = 80; // above this a player is a friend
const RIVAL = 25; // below this a player is a rival
const SNIPE = 12; // what firing back at a mean message costs
const FADE_AFTER = 14, FADE_EVERY = 3; // days without contact before it drifts back to the middle, a point per so many days
const STAR = 80; // rating from which a player shows a personality and a playstyle
const DUO_WAIT = 2; // days before the same person queues again; one ranked session a day
const SYNERGY_FADE_AFTER = 21, SYNERGY_FADE_EVERY = 5;
const REPLY_DAYS = 5; // a message left unanswered this long costs IGNORED relationship
const IGNORED = 4, MAX_WAITING = 3;

// the subjects: id, button, tone, effect of a good talk. Everything that is said is in player-lines.js ('kind id').
const L = (typeof window !== 'undefined' && window.__playerLines) || require('./player-lines');
const T = (id, label, tone, effect) => ({ id, label, tone, effect });
const TOPICS = {
  coach: [
    T('review', 'Ask for a review', 'ask', { form: 1 }),
    T('extra', 'Ask for extra work', 'work', { form: 1 }),
    T('nerves', 'Talk about nerves', 'open', { form: 1 }),
    T('manager', 'Ask about the manager', 'ask', { trust: 1 }),
    T('thanks', 'Say thanks', 'praise', null),
    T('kickoff', 'Drill kickoffs', 'work', { form: 1 }),
    T('mindset', 'Reset after a bad run', 'open', { form: 1 }),
    T('rotation', 'Talk rotations', 'ask', { form: 1 }),
    T('target', 'Ask for a target', 'bold', { form: 1 }),
    T('joke', 'Make them laugh', 'fun', null),
    T('praise', 'Credit their work', 'praise', { trust: 1 })
  ],
  agent: [
    T('market', 'Ask about interest', 'ask', null),
    T('brand', 'Work on my profile', 'work', { followers: 1 }),
    T('club', 'Smooth things with the club', 'open', { trust: 1 }),
    T('plan', 'Talk about the plan', 'ask', null),
    T('thanks', 'Say thanks', 'praise', null),
    T('money', 'Talk money', 'bold', null),
    T('worries', 'Share a worry', 'open', { trust: 1 }),
    T('news', 'Swap market gossip', 'ask', null),
    T('media', 'Offer to do more media', 'work', { followers: 1 }),
    T('coffee', 'Grab a coffee', 'fun', null)
  ],
  mate: [
    T('praise', 'Praise them', 'praise', { form: 1 }),
    T('scrim', 'Extra practice together', 'work', { form: 1 }),
    T('air', 'Clear the air', 'open', { trust: 1 }),
    T('advice', 'Ask for advice', 'ask', { trust: 1 }),
    T('joke', 'Joke around', 'fun', { form: 1 }),
    T('duo', 'Queue ranked together', 'fun', null),
    T('callouts', 'Fix the callouts', 'work', { trust: 1 }),
    T('hype', 'Hype them up', 'bold', { form: 1 }),
    T('checkin', 'Check on them', 'open', { trust: 1 }),
    T('food', 'Order food together', 'fun', { form: 1 }),
    T('setup', 'Compare settings', 'ask', null),
    T('credit', 'Give them the credit', 'praise', { trust: 1 }),
    T('rival', 'Plan for the next side', 'work', { form: 1 })
  ],
  other: [
    T('gg', 'Say good game', 'praise', { followers: 1 }),
    T('duo', 'Queue ranked together', 'fun', null),
    T('tips', 'Ask for a tip', 'ask', { form: 1 }),
    T('banter', 'Friendly trash talk', 'bold', { followers: 1 }),
    T('watch', 'Praise a clip', 'praise', { followers: 1 }),
    T('collab', 'Suggest a stream', 'fun', { followers: 1 }),
    T('advice', 'Ask about their route', 'ask', null),
    T('honest', 'Admit a slump', 'open', { form: 1 }),
    T('versus', 'Call out a 1v1', 'bold', { followers: 1 }),
    T('practice', 'Compare practice', 'work', { form: 1 })
  ]
};
for (const kind of Object.keys(TOPICS)) {
  for (const t of TOPICS[kind]) { const x = L.TALK[kind + ' ' + t.id]; t.says = x.say; t.say = x.say[0]; t.good = x.good; t.flat = x.flat; }
}

// personalities (engine/ux-persona.js): tones they like, tones they dislike
const TASTE = {
  hype: [['praise', 'fun'], ['ask']], humble: [['work', 'praise'], ['bold']], trash: [['bold', 'fun'], ['praise']],
  meme: [['fun', 'bold'], ['work']], analyst: [['work', 'ask'], ['fun']], wholesome: [['praise', 'open'], ['bold']],
  salty: [['open', 'praise'], ['fun']], cryptic: [['ask'], ['open']], streamer: [['fun', 'praise'], ['work']]
};
const STYLES = L.STYLES; // a star with a playstyle in the game can be asked about it
const styleTopic = { id: 'style', label: 'Ask about their playstyle', tone: 'ask', says: L.TALK['any style'].say, flat: L.TALK['any style'].flat, effect: { form: 1 } };
const INCOMING = L.INCOMING;
// Answers as written in player-lines.js: '<mark> your line | their reaction'; mark + friendly, = neutral, - cold.
// Each '>' in front puts the line under the nearest one above with one '>' less: what you can say to that reaction.
function tree(lines) {
  const top = [], at = [top];
  for (const raw of lines || []) {
    const m = String(raw).match(/^((?:>\s*)*)([+=-])\s*(.+?)\s*\|\s*(.+)$/);
    if (!m) continue;
    const depth = (m[1].match(/>/g) || []).length;
    if (!at[depth]) continue;
    const node = { mark: m[2], mine: m[3], theirs: m[4], next: [] };
    at[depth].push(node); at[depth + 1] = node.next; at.length = depth + 2;
  }
  return top;
}
// the conversations of one kind of message: '? their opening line', then the answers
function convos(type) {
  const out = [];
  for (const line of INCOMING[type] || []) {
    if (line[0] === '?') out.push({ open: line.slice(1).trim(), lines: [] });
    else if (out.length) out[out.length - 1].lines.push(line);
  }
  return out.map((c) => ({ open: c.open, next: tree(c.lines) })).filter((c) => c.next.length);
}
// With many lines to choose from, the ones sharing words with what was said fit best; a line that talks about words from
// other messages of the same subject fits worst. Returns the best-fitting ones (all of them when nothing tells them apart).
const PLAIN = new Set('that this with have your what when just from they them about would could should will been were there then than into over some more most very much only also here good like make take come going want need know does done even back still next time today tonight week'.split(' '));
const words = (t) => new Set((String(t).toLowerCase().match(/[a-z']{4,}/g) || []).filter((w) => !PLAIN.has(w)).map((w) => w.replace(/(ing|ed|s)$/, '')));
function fitting(list, said, others, textOf = (x) => x) {
  if (list.length < 2) return list;
  const here = words(said), elsewhere = new Set(others.flatMap((o) => [...words(o)]).filter((w) => !here.has(w)));
  const scored = list.map((x) => [x, [...words(textOf(x))].reduce((a, w) => a + (here.has(w) ? 3 : elsewhere.has(w) ? -1 : 0), 0)]);
  const best = Math.max(...scored.map((x) => x[1]));
  return scored.filter((x) => x[1] >= Math.min(best, 0) && (best <= 0 || x[1] > 0)).map((x) => x[0]);
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const personas = () => (typeof window !== 'undefined' && window.__uxPersona) || require('./ux-persona');

const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const keyOf = (c) => (c.kind === 'coach' || c.kind === 'agent' ? c.kind : 'p' + c.id);
const EMPTY = () => ({ threads: {}, bond: {}, last: {}, seen: {}, effects: {}, duo: {}, synergy: {}, pending: {}, unread: {}, day: null, today: 0, duoDay: null });
const read = (state) => Object.assign(EMPTY(), state.playerTalk);
const store = (state) => { const u = state.playerTalk || (state.playerTalk = EMPTY()); for (const [k, v] of Object.entries(EMPTY())) if (u[k] === undefined) u[k] = v; return u; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const playerOf = (state, id) => (state.players || []).find((p) => p.id === Number(id));

// who this is: 'coach', 'agent', 'mate' or 'other' (null: nobody to talk to)
function kindOf(state, c) {
  if (c.kind === 'coach') return state.coach ? 'coach' : null;
  if (c.kind === 'agent') return state.agent ? 'agent' : null;
  const p = playerOf(state, c.id);
  if (!p || p.retired || p.id === state.userPlayerId) return null;
  const team = (state.teams || []).find((t) => t.id === state.userTeamId);
  return team && (team.playerIds || []).indexOf(p.id) >= 0 ? 'mate' : 'other';
}
// why this person can not be talked to today (null: they can). A ranked invite has its own limits: duoBlocked.
function blocked(state, c) {
  const u = read(state), now = state.currentDate;
  if (u.day === now && u.today >= PER_DAY) return 'You have had ' + PER_DAY + ' talks today. More tomorrow.';
  const last = u.last[keyOf(c)];
  if (last && days(last, now) < PERSON_WAIT) return 'You spoke recently. Try again in ' + (PERSON_WAIT - days(last, now)) + ' days.';
  return null;
}
function duoBlocked(state, c) {
  const u = read(state), now = state.currentDate;
  if (u.duoDay === now) return 'You already played a ranked session today.';
  if (u.day === now && u.today >= PER_DAY) return 'You have had ' + PER_DAY + ' talks today. More tomorrow.';
  const last = u.duo[keyOf(c)];
  if (last && days(last, now) < DUO_WAIT) return 'You queued together recently. Try again in ' + (DUO_WAIT - days(last, now)) + ' days.';
  return null;
}
const faded = (since, now, after, every) => (since ? Math.max(0, Math.floor((days(since, now) - after) / every)) : 0);
// the relationship today: drifts back to the middle when there is no contact for a while
function bondOf(state, c) {
  const u = read(state), key = keyOf(c), was = u.bond[key];
  if (was == null) return START;
  const fade = faded(u.seen[key] || u.last[key], state.currentDate, FADE_AFTER, FADE_EVERY);
  return was > START ? Math.max(START, was - fade) : Math.min(START, was + fade);
}
const levelOf = (n) => (n <= 20 ? 'Hostile' : n <= BAD ? 'Cold' : n < GOOD ? 'Neutral' : n < CLOSE ? 'Good' : 'Close');
// duo synergy with a player, 0-100
function synergyOf(state, id) {
  const x = read(state).synergy[Number(id)];
  return x ? Math.max(0, x.n - faded(x.on, state.currentDate, SYNERGY_FADE_AFTER, SYNERGY_FADE_EVERY)) : 0;
}
// personality of a better player (null for everybody else)
function personaFor(state, c) {
  if (c.kind === 'coach' || c.kind === 'agent') return null;
  const p = playerOf(state, c.id);
  return p && p.rating >= STAR ? personas().personaOf(p.name) : null;
}
// the subjects on offer today (style: the star's playstyle id, known to the page). A ranked invite is always offered.
function offered(state, c, style) {
  const kind = kindOf(state, c);
  if (!kind) return [];
  const seed = state.currentDate + keyOf(c), duo = TOPICS[kind].filter((t) => t.id === 'duo');
  const list = duo.concat(TOPICS[kind].filter((t) => t.id !== 'duo').sort((a, b) => hash(seed + a.id) - hash(seed + b.id)).slice(0, SHOWN));
  if (personaFor(state, c) && Object.prototype.hasOwnProperty.call(STYLES, style || '')) list.push(Object.assign({}, styleTopic, { good: STYLES[style] }));
  return list.map((t) => Object.assign({}, t, { say: t.says[hash('say' + seed + t.id) % t.says.length] }));
}

function say(u, key, now, mine, text) {
  u.threads[key] = (u.threads[key] || []).concat([{ mine, text, date: now }]).slice(-KEEP);
  u.seen[key] = now;
}
function moveBond(state, c, step) {
  const u = store(state), key = keyOf(c), was = bondOf(state, c);
  u.bond[key] = clamp(was + step, 0, 100);
  u.seen[key] = state.currentDate;
  return u.bond[key] - was;
}
const signed = (n) => (n >= 0 ? '+' : '') + n;
// one simulated ranked session together: builds synergy whether it is won or lost
function session(state, c, rand) {
  const u = store(state), key = keyOf(c), me = playerOf(state, state.userPlayerId), p = playerOf(state, c.id);
  const won = rand() < clamp(0.5 + (((me ? me.rating : 60) + (p ? p.rating : 60)) / 2 - 72) / 60, 0.2, 0.85);
  const was = synergyOf(state, c.id), now = clamp(was + (won ? 8 : 5), 0, 100);
  u.synergy[Number(c.id)] = { n: now, on: state.currentDate };
  u.duo[key] = state.currentDate; u.duoDay = state.currentDate;
  return [won ? 'Ranked session won' : 'Ranked session lost', 'Synergy +' + (now - was)];
}

function talk(state, c, topicId, rand = Math.random, style) {
  const kind = kindOf(state, c), topic = kind && offered(state, c, style).find((t) => t.id === topicId);
  if (!topic) return { ok: false, error: 'There is nobody to say that to.' };
  const duo = topic.id === 'duo', no = duo ? duoBlocked(state, c) : blocked(state, c);
  if (no) return { ok: false, error: no };
  const u = store(state), now = state.currentDate, key = keyOf(c);
  const bond = bondOf(state, c), persona = personaFor(state, c), taste = persona && TASTE[persona.id];
  const likes = taste ? (taste[0].indexOf(topic.tone) >= 0 ? 1 : taste[1].indexOf(topic.tone) >= 0 ? -1 : 0) : 0;
  const good = rand() < clamp(0.62 + (bond - START) / 250 + (likes > 0 ? 0.18 : likes < 0 ? -0.25 : 0), 0.2, 0.92);
  const pick = (a) => a[Math.floor(rand() * a.length) % a.length];
  const bank = good ? topic.good : topic.flat;
  let reply = pick(fitting(bank, topic.say, topic.says || [])); // the answer that fits what you said
  const answered = reply;
  if (persona && L.PERSONA[persona.id] && rand() < 0.5) reply += ' ' + pick(L.PERSONA[persona.id][good ? 'good' : 'flat']);
  const step = good ? 6 + (likes > 0 ? 3 : 0) + Math.floor(rand() * 5) : -(3 + (likes < 0 ? 3 : 0) + Math.floor(rand() * 5));
  u.today = u.day === now ? u.today + 1 : 1;
  u.day = now;
  if (!duo) u.last[key] = now;
  say(u, key, now, true, topic.say); say(u, key, now, false, reply);
  delete u.unread[key];
  // their answer can be answered (an open message of theirs is dropped: you changed the subject)
  const line = (topic.id === 'style' ? 'any style' : kind + ' ' + topic.id);
  u.pending[key] = { type: 'follow', topic: line, good, to: answered, seed: now, path: [], date: now };
  const effects = ['Relationship ' + signed(moveBond(state, c, step))], me = playerOf(state, state.userPlayerId);
  if (duo && good) effects.push(...session(state, c, rand));
  const fresh = (name) => !u.effects[name] || days(u.effects[name], now) >= EFFECT_WAIT[name];
  for (const name of good && topic.effect && me ? Object.keys(topic.effect) : []) {
    if (!fresh(name)) continue;
    if (name === 'trust') {
      const was = Number(state.trust) || 0;
      state.trust = clamp(was + 1, 0, 100);
      if (state.trust !== was) effects.push('Manager\'s trust +1');
    } else if (name === 'form') {
      const was = me.form || 0;
      me.form = clamp(was + 1, -5, 5);
      if (me.form !== was) effects.push('Form +1');
    } else {
      const other = c.id != null ? playerOf(state, c.id) : null;
      const gain = clamp(Math.round(((other && other.followers) || me.followers || 0) * 0.002), 20, 2000);
      me.followers = (me.followers || 0) + gain;
      effects.push('+' + gain + ' followers');
    }
    u.effects[name] = now;
  }
  return { ok: true, reply, good, effects, bond: u.bond[key] };
}

// what you can answer right now, for any open exchange with this person ([] when there is none)
function replies(state, c) {
  const p = read(state).pending[keyOf(c)];
  if (!p) return [];
  let list = [];
  if (p.type === 'follow') {
    const t = L.TALK[p.topic] || {}, all = tree(t[p.good ? 'goodReplies' : 'flatReplies']), others = (p.good ? t.good : t.flat) || [];
    list = ['+', '=', '-'].map((mark) => {
      const of = fitting(all.filter((x) => x.mark === mark), p.to || '', others, (x) => x.mine);
      return of[hash((p.seed || p.date) + keyOf(c) + mark) % of.length];
    }).filter(Boolean);
  }
  else if (p.type === 'note') list = tree(L.NOTEREPLY[p.note]);
  else list = (convos(p.type).find((x) => x.open === p.open) || { next: [] }).next;
  for (const i of p.path || []) list = (list[i] || { next: [] }).next;
  return list;
}
// a message that wants an answer, not just the rest of a talk
const asks = (p) => !!p && p.type !== 'follow' && p.type !== 'note' && !(p.path || []).length;

// someone writes first; false when they still wait for an answer, or too many do
// allow(opening line): false for one that does not match what happened (a sweep that was not one)
function receive(state, c, type, rand = Math.random, allow = null) {
  const u = store(state), key = keyOf(c), list = convos(type).filter((x) => !allow || allow(x.open));
  if (!list.length || !kindOf(state, c) || asks(u.pending[key]) || Object.values(u.pending).filter(asks).length >= MAX_WAITING) return false;
  const used = new Set((u.threads[key] || []).map((m) => m.text)), fresh = list.filter((x) => !used.has(x.open));
  const from = fresh.length ? fresh : list, chosen = from[Math.floor(rand() * from.length) % from.length];
  say(u, key, state.currentDate, false, chosen.open);
  u.pending[key] = { type, open: chosen.open, path: [], date: state.currentDate }; u.unread[key] = true;
  return true;
}
// your answer (pick: which of replies()). The talk goes on while their reaction can be answered.
function answer(state, c, pick, rand = Math.random) {
  const u = store(state), key = keyOf(c), p = u.pending[key], chosen = replies(state, c)[pick];
  if (!chosen || !kindOf(state, c)) return { ok: false, error: 'There is nothing to answer.' };
  const opening = asks(p), queue = p.type === 'duo' && opening && chosen.mark === '+';
  if (queue && u.duoDay === state.currentDate) return { ok: false, error: 'You already played a ranked session today.' };
  delete u.unread[key];
  say(u, key, state.currentDate, true, chosen.mine);
  say(u, key, state.currentDate, false, chosen.theirs);
  if (chosen.next.length) { p.path = (p.path || []).concat(pick); p.date = state.currentDate; } else delete u.pending[key];
  const base = chosen.mark === '+' ? 2 : chosen.mark === '=' ? 1 : -2; // the first answer to a message counts double
  const mean = p.type === 'trash';
  const step = opening ? (chosen.mark === '+' ? 4 + Math.floor(rand() * 3) : chosen.mark === '=' ? (mean ? 0 : 1) : mean ? -SNIPE : -4) : base;
  if (p.type === 'headsup' && opening) {
    // yes: they will try (player-bonds.js); no: they drop it for this season
    if (chosen.mark === '+') (u.headsup || (u.headsup = {}))[c.id] = state.currentDate;
    else if (chosen.mark === '-') (u.recommended || (u.recommended = {}))[c.id] = state.season;
  }
  const effects = ['Relationship ' + signed(moveBond(state, c, step))];
  if (queue) effects.push(...session(state, c, rand));
  return { ok: true, effects };
}
// messages left too long are gone, and noticed
function expire(state) {
  const u = state.playerTalk;
  if (!u || !u.pending) return;
  for (const key of Object.keys(u.pending)) {
    const p = u.pending[key], cost = asks(p) && p.open;
    if (days(p.date, state.currentDate) <= (cost ? REPLY_DAYS : 1)) continue;
    delete u.pending[key];
    if (!cost) continue;
    delete u.unread[key];
    moveBond(state, key[0] === 'p' ? { kind: 'player', id: Number(key.slice(1)) } : { kind: key }, -IGNORED);
  }
}
// a line from them with news (kind: which answers go with it)
function note(state, c, text, kind) {
  const u = store(state), key = keyOf(c);
  say(u, key, state.currentDate, false, text); u.unread[key] = true;
  if (kind && !asks(u.pending[key])) u.pending[key] = { type: 'note', note: kind, path: [], date: state.currentDate };
}
function markRead(state, c) { if (state.playerTalk && state.playerTalk.unread) delete state.playerTalk.unread[keyOf(c)]; return { ok: true, effects: [] }; }

function install(engine) {
  const placeBet = engine.placeBet;
  engine.placeBet = function playerTalks(state, kind) {
    if (!state || state.mode !== 'player' || typeof kind !== 'string' || kind.indexOf('uxc:{"a":"talk"') !== 0) return placeBet.apply(this, arguments);
    let o = null;
    try { o = JSON.parse(kind.slice(4)); } catch (e) { return { ok: false, error: 'That could not be sent.' }; }
    const c = { kind: o.who, id: o.id };
    let r;
    if (o.region !== undefined) r = engine.lookRegion ? engine.lookRegion(state, o.region) : { ok: false, error: 'That could not be sent.' };
    else if (o.read) r = markRead(state, c);
    else if (o.pick !== undefined) r = answer(state, c, Number(o.pick));
    else r = talk(state, c, o.topic, Math.random, o.style);
    return { ok: r.ok, error: r.error, talk: r };
  };
}

module.exports = { TOPICS, INCOMING, STYLES, PER_DAY, PERSON_WAIT, EFFECT_WAIT, REPLY_DAYS, GOOD, CLOSE, BAD, FRIEND, RIVAL, STAR, kindOf, blocked, duoBlocked, keyOf, bondOf, levelOf, synergyOf, personaFor, offered, talk, receive, answer, replies, asks, convos, tree, fitting, expire, note, markRead, moveBond, install };
