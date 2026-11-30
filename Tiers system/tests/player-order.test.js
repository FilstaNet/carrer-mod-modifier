'use strict';
// Retired players sit behind the active ones while days pass (shorter lookups); the season change still sees them in id order.
const assert = require('assert');
const { parkRetired } = require('../src/engine/btier-state');

const seen = [];
const ids = (s) => s.players.map((p) => p.id);
const engine = {
  advance: (s) => { seen.push(ids(s)); return 'day'; },
  startNextSeason: (s) => { seen.push(ids(s)); s.players.find((p) => p.id === 4).retired = true; s.players.push({ id: 6 }); if (s.fail) throw new Error('roll failed'); return 'rolled'; }
};
parkRetired(engine);
const st = { players: [1, 2, 3, 4, 5].map((id) => ({ id, retired: id === 1 || id === 3 })) };
const list = st.players;
assert.strictEqual(engine.advance(st), 'day');
assert.deepStrictEqual(seen.pop(), [2, 4, 5, 1, 3], 'a loaded career: retired behind, each group in id order');
assert.strictEqual(engine.startNextSeason(st), 'rolled');
assert.deepStrictEqual(seen.pop(), [1, 2, 3, 4, 5], 'the season change sees id order');
assert.deepStrictEqual(ids(st), [2, 5, 6, 1, 3, 4], 'then the newly retired move back too');
st.fail = true; st.players.splice(2, 1); // take the new player (id 6) out again
assert.throws(() => engine.startNextSeason(st), /roll failed/);
assert.deepStrictEqual(ids(st).slice(-3), [1, 3, 4], 'also after a failed season change');
assert.strictEqual(st.players, list, 'the same list throughout');
console.log('player order ok');
