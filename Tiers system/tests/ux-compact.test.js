'use strict';
// Old seasons in the history lose other clubs' per-game player lines and empty stat blocks; your matches, scores and the newest seasons stay.
const assert = require('assert');
const C = require('../src/engine/ux-compact');

const line = (id) => ({ id, goals: 1, assists: 0, saves: 0, shots: 2, points: 100 });
const game = (h, a) => ({ homeGoals: 2, awayGoals: 1, overtime: false, homeScorers: [h], awayScorers: [a], homeLines: [line(h)], awayLines: [line(a)] });
const season = (n) => ({
  season: n, userTeamId: 1, userPlayerId: 99,
  teams: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 50, entry: true, duelSide: true }],
  fixtures: [
    { id: 1, homeId: 1, awayId: 2, homeWins: 3, awayWins: 1, games: [game(10, 20)] }, // your club
    { id: 2, homeId: 2, awayId: 3, homeWins: 3, awayWins: 2, games: [game(20, 30)] }, // others
    { id: 3, homeId: 3, awayId: 4, games: [game(99, 40)] }, // you played in it (a loan, a national side ...)
    { id: 4, homeId: 50, awayId: 3, games: [game(77, 30)] } // your 1v1 / 2v2 entry
  ],
  players: [{ id: 10, season: { games: 4, goals: 3 } }, { id: 11, season: { games: 0, goals: 0 } }, { id: 12 }]
});

const state = { seasonHistory: [season(1), season(2), season(3), season(4)] };
assert.strictEqual(C.compactHistory(state), 2, 'the two oldest seasons are made smaller, the newest KEEP_FULL stay');
const [s1, , s3] = state.seasonHistory;
const g = (h, id) => h.fixtures.find((f) => f.id === id).games[0];
assert.ok(!g(s1, 2).homeLines && !g(s1, 2).awayLines, 'lines of a match without you are gone');
assert.deepStrictEqual([g(s1, 2).homeGoals, g(s1, 2).awayGoals, g(s1, 2).homeScorers[0]], [2, 1, 20], 'game score and scorers stay');
assert.strictEqual(s1.fixtures[1].homeWins, 3, 'series score stays');
for (const id of [1, 3, 4]) assert.ok(g(s1, id).homeLines && g(s1, id).awayLines, 'your matches stay whole (' + id + ')');
assert.deepStrictEqual(s1.players.map((p) => !!p.season), [true, false, false], 'only empty stat blocks go');
assert.ok(g(s3, 2).homeLines && !s3.uxLite, 'a recent season is untouched');
assert.strictEqual(C.compactHistory(state), 0, 'nothing twice');

// installed: runs after the game's own advance / season change
const calls = [];
const engine = { advance: (s) => { calls.push('advance'); return { stopped: 'day' }; }, startNextSeason: (s) => { calls.push('next'); s.seasonHistory.push(season(5)); } };
C.install(engine);
const st = { seasonHistory: [season(1), season(2)] };
assert.deepStrictEqual(engine.advance(st), { stopped: 'day' }, 'the game\'s answer is passed on');
assert.ok(!st.seasonHistory[0].uxLite, 'two seasons: both kept whole');
engine.startNextSeason(st);
assert.ok(st.seasonHistory[0].uxLite && !st.seasonHistory[1].uxLite, 'the season change makes the oldest one smaller');
assert.deepStrictEqual(calls, ['advance', 'next']);
console.log('ux-compact ok');
