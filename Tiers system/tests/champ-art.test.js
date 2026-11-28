'use strict';
// Champion pictures: the images are there, and the right one is picked for an event or a headline.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const art = {};
for (const key of ['kickoff', 'winter', 'ewc', 'lcq', 'challenger', 'open1v1', 'open2v2', 'worlds1v1', 'worlds2v2']) {
  const b = fs.readFileSync(path.join(SRC, 'champions', key + '.jpg'));
  assert(b[0] === 0xff && b[1] === 0xd8 && b.length < 900000, key + ': a JPEG of reasonable size');
  art[key] = 'data:' + key;
}
const career = { currentDate: '2027-06-14', userRegion: 'eu', duels: { events: [
  { id: 1, mode: 1, kind: 'open', regionId: 'eu', stage: 'done', championId: 1, championName: 'zen', endDate: '2027-06-13', name: 'RLCS 1v1 Open' },
  { id: 2, mode: 2, kind: 'open', regionId: 'na', stage: 'done', championId: 1, endDate: '2027-06-13', name: 'other region' },
  { id: 3, mode: 2, kind: 'finals', regionId: null, stage: 'done', championId: 1, endDate: '2027-06-01', name: 'long ago' }] } };
const page = { __champArt: art, trophyArtHtml: () => 'game', teamById: () => ({ name: 'Team <X>' }), crest: () => '', esc: (s) => String(s).replace(/</g, '&lt;'), C: () => career,
  tl: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), S: { headlines: [{ id: 9 }] } };
let drawn = null;
page.newsHeroHtml = () => { drawn = page.S.headlines.slice(); return 'hero'; };
page.window = page;
vm.runInNewContext(fs.readFileSync(path.join(SRC, 'ui', 'champ-art-ui.js'), 'utf8'), page);
const draw = (headline, event) => page.trophyArtHtml({ headline, teamId: 1 }, event || null);
for (const [h, key] of [['A win the Kick-Off Weekend', 'kickoff'], ['A win the EU Winter Cup', 'winter'], ['A win the Esports World Cup', 'ewc'], ['A win Last Chance Qualifier', 'lcq']]) assert(draw(h).includes('data:' + key) && draw(h).includes('Team &lt;X>'), h);
assert(draw('x', { kind: 'lcq', name: 'Last Chance Qualifier' }).includes('data:lcq'));
assert(draw('x', { kind: 'challenger', winter: true, name: 'EU Winter Cup' }).includes('data:winter'));
assert(draw('A win the EU Challenger Cup 1').includes('data:challenger'));
for (const [mode, kind, key] of [[1, 'open', 'open1v1'], [2, 'open', 'open2v2'], [1, 'finals', 'worlds1v1'], [2, 'finals', 'worlds2v2']]) assert(draw('x', { mode, kind, name: 'n' }).includes('data:' + key), key);
assert.strictEqual(draw('x', { kind: 'open', name: 'Open 1' }), 'game', 'the Opens keep the picture of the game');
// the 1v1 winner leads the Home news for a few days, without staying in the headlines
page.newsHeroHtml();
assert.deepStrictEqual(drawn.map((x) => x.id), ['champ-1', 9]);
assert.strictEqual(drawn[0].headline, 'zen win the RLCS 1v1 Open');
assert.strictEqual(page.S.headlines.length, 1);
assert.strictEqual(draw('A win the Esports World Cup', { kind: 'major', name: 'Boston Major' }), 'game');
console.log('champion art ok');
