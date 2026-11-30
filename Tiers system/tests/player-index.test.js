'use strict';
// The indexed playerById must answer like the game's own search, whatever happens to the player list.
const assert = require('assert');
const { indexPlayers } = require('../src/engine/btier-state');

let searches = 0;
const engine = { playerById: (s, id) => { searches++; return s.players.find((p) => p.id === id) || null; } };
const plain = engine.playerById;
indexPlayers(engine);
const st = { players: [1, 2, 3, 4, 5].map((id) => ({ id })) };
const check = (what, s = st) => { for (let id = 0; id <= 8; id++) { const got = engine.playerById(s, id); assert.strictEqual(got, plain(s, id), what + ', id ' + id); } };

check('fresh list');
searches = 0; engine.playerById(st, 4); engine.playerById(st, 2);
assert.strictEqual(searches, 0, 'known players are not searched for again');
st.players.push({ id: 6 }); check('player added');
st.players.splice(1, 1); check('player removed');
st.players[0] = { id: st.players[0].id }; check('player object replaced');
st.players.sort((a, b) => b.id - a.id); check('list reordered');
st.players = st.players.slice(1); check('new list');
check('second career', { players: [{ id: 3 }, { id: 8 }] });
console.log('player index ok');
