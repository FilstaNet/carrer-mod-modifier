'use strict';
// The 64-team Play-In bracket (pure logic), played many times with random results.
const assert = require('assert');
const S = require('../src/engine/ux-swiss');
let seed = 3; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const seeds = Array.from({ length: 64 }, (_, i) => i + 1);

for (let run = 0; run < 2000; run++) {
  const sw = S.newPlayIn(seeds);
  const met = new Set();
  const sizes = [];
  while (!S.isDone(sw)) {
    const pairs = S.nextPairs(sw);
    sizes.push(pairs.length);
    const used = new Set();
    for (const [a, b] of pairs) {
      assert(a != null && b != null && !used.has(a) && !used.has(b), 'each club once a round');
      used.add(a); used.add(b);
      assert(!met.has(Math.min(a, b) + '-' + Math.max(a, b)), 'no rematch');
      met.add(Math.min(a, b) + '-' + Math.max(a, b));
      assert.deepStrictEqual([sw.rec[a].w, sw.rec[a].l], [sw.rec[b].w, sw.rec[b].l], 'equal records meet');
      if (sw.round === 0) assert.strictEqual(a + b, 65, '1 v 64 ... 32 v 33');
      const w = run === 0 ? Math.min(a, b) : rand() < 0.5 ? a : b; // run 0: no upsets
      S.record(sw, w, w === a ? b : a);
    }
    S.endRound(sw);
  }
  assert.deepStrictEqual(sizes, [32, 32, 16]); // upper 1 | upper 2 + lower 1 | lower 2
  const q = S.qualifiedOf(sw);
  assert.strictEqual(q.length, 32);
  assert(q.slice(0, 16).every((id) => sw.rec[id].w === 2 && sw.rec[id].l === 0), 'seeds 1-16 are the 2-0 clubs');
  assert(q.slice(16).every((id) => sw.rec[id].w === 2 && sw.rec[id].l === 1), 'seeds 17-32 are the 2-1 clubs');
  const out = seeds.filter((id) => !q.includes(id));
  assert.strictEqual(out.filter((id) => sw.rec[id].w === 0).length, 16, '49th-64th');
  assert.strictEqual(out.filter((id) => sw.rec[id].w === 1).length, 16, '33rd-48th');
  if (run === 0) assert.deepStrictEqual(q.slice().sort((a, b) => a - b), seeds.slice(0, 32), 'without upsets the top 32 seeds go through');
}
console.log('u64-playin: ok');
