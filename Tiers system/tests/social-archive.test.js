'use strict';
// The post archive (newest first) loses the mod's oldest posts when it grows too long; recent history and the game's posts stay.
const assert = require('assert');
const { trimArchive } = require('../src/engine/ux-social');

// id 10 is the newest, 1 the oldest; even ids are the mod's posts
const list = Array.from({ length: 10 }, (_, i) => ({ id: 10 - i, ux: (10 - i) % 2 === 0 }));
const ids = (a) => a.map((p) => p.id);
assert.strictEqual(trimArchive(list, 10, 2), list, 'nothing to drop');
assert.deepStrictEqual(ids(trimArchive(list, 8, 2)), [10, 9, 8, 7, 6, 5, 3, 1], 'the two oldest posts of the mod go');
assert.deepStrictEqual(ids(trimArchive(list, 3, 2)), [10, 9, 8, 7, 5, 3, 1], 'the newest posts (index 0..2) and the game\'s own always stay');
// past the hard cap the game's oldest posts go too, but never the newest, your own (mine) or ones you liked
const own = (p) => p.id === 1 || p.id === 3;
assert.deepStrictEqual(ids(trimArchive(list, 3, 2, 5, own)), [10, 9, 8, 3, 1], 'hard cap: oldest game posts go after the mod\'s, kept ones stay');
assert.deepStrictEqual(ids(trimArchive(list, 3, 2, 2, () => true)), ids(list), 'everything kept: nothing goes');
console.log('social archive ok');
