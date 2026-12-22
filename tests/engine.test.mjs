// Engine checks: determinism, rules fidelity, leaderboard, compare, log IO.
// Run: node tests/engine.test.mjs
import assert from 'node:assert';
import { runDuel, ordersFromSeed, judgeBid, exportDuelLogJson, importDuelLogJson } from '../game/src/duel-engine.js';
import { referenceBots, botById } from '../game/src/reference-bots.js';
import { roundRobinLeaderboard, compareBotVersions } from '../game/src/leaderboard-and-compare.js';

// Orders: 30, size 1-5, ceiling 8-28, cost 3/unit.
const orders = ordersFromSeed(424242);
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5);
  assert.ok(o.ceiling >= 8 && o.ceiling <= 28);
  assert.equal(o.cost, o.size * 3);
}
// Determinism: same seed + bots => identical log and hash.
const a = runDuel(botById('sprint'), botById('taktik-v2'), 424242);
const b = runDuel(botById('sprint'), botById('taktik-v2'), 424242);
assert.equal(a.hash, b.hash);
assert.equal(exportDuelLogJson(a), exportDuelLogJson(b));
assert.notEqual(a.hash, runDuel(botById('sprint'), botById('taktik-v2'), 424243).hash);
console.log('seed 424242 Sprint vs Taktik v2:', a.totalX, ':', a.totalY, 'hash', a.hash);

// Rules inside every event of every pairing.
for (const x of referenceBots) for (const y of referenceBots) {
  const log = runDuel(x, y, 99);
  assert.equal(log.playings.length, 2);
  assert.equal(log.playings[0].seatA, x.id);
  assert.equal(log.playings[1].seatA, y.id); // seats swapped
  for (const p of log.playings) {
    assert.equal(p.events.length, 30);
    let capA = 24, capB = 24, scoreA = 0, scoreB = 0;
    for (const e of p.events) {
      for (const bid of e.bids) {
        if (bid.valid) assert.ok(bid.bid > e.cost && bid.bid <= e.ceiling);
      }
      const valid = e.bids.filter((v) => v.valid);
      if (!valid.length) { assert.equal(e.winnerSeat, null); assert.equal(e.profit, 0); }
      else {
        const low = Math.min(...valid.map((v) => v.bid));
        const tied = valid.filter((v) => v.bid === low);
        assert.equal(e.winnerSeat, tied.length > 1 ? 'A' : tied[0].seat); // Seat A tie priority
        assert.equal(e.profit, low - e.cost);
        if (e.winnerSeat === 'A') { capA -= e.size; scoreA += e.profit; }
        else { capB -= e.size; scoreB += e.profit; }
      }
      assert.deepEqual(e.capacityAfter, { A: capA, B: capB });
      assert.deepEqual(e.scoreAfter, { A: scoreA, B: scoreB });
      assert.ok(capA >= 0 && capB >= 0);
    }
    assert.equal(p.scoreA, scoreA); assert.equal(p.scoreB, scoreB);
  }
  assert.equal(log.totalX, log.playings[0].scoreA + log.playings[1].scoreB);
  assert.equal(log.totalY, log.playings[0].scoreB + log.playings[1].scoreA);
}
// Bid judging edges.
assert.equal(judgeBid(10, { size: 3, ceiling: 20, cost: 9 }, 24).valid, true);
assert.equal(judgeBid(9, { size: 3, ceiling: 20, cost: 9 }, 24).valid, false); // not above cost
assert.equal(judgeBid(21, { size: 3, ceiling: 20, cost: 9 }, 24).valid, false); // above ceiling
assert.equal(judgeBid(10, { size: 3, ceiling: 20, cost: 9 }, 2).valid, false); // capacity
assert.equal(judgeBid(null, { size: 3, ceiling: 20, cost: 9 }, 24).valid, false); // pass

// Leaderboard arithmetic.
const lb = roundRobinLeaderboard(referenceBots, [11, 22, 33, 44]);
assert.equal(lb.fixtures.length, 15 * 4 * 2);
for (const r of lb.rows) {
  assert.equal(r.played, 5 * 4 * 2);
  assert.equal(r.wins + r.draws + r.losses, r.played);
  assert.equal(r.points, r.wins * 3 + r.draws);
}
console.log('leaderboard:', lb.rows.map((r) => `${r.bot.name} v${r.bot.version} ${r.points}pts`).join(' · '));

// Version comparison on identical opponents/seeds.
const cmp = compareBotVersions(botById('taktik-v1'), botById('taktik-v2'),
  [botById('sprint'), botById('marge'), botById('zufall-fix')], [7, 77, 777]);
assert.equal(cmp.matches.length, 9);
assert.equal(cmp.difference, cmp.totalY - cmp.totalX);
assert.ok(cmp.changedOrders.length > 0);
console.log('compare Taktik v1->v2:', cmp.totalX, '->', cmp.totalY, 'diff', cmp.difference,
  'changed orders', cmp.changedOrders.length);

// Log export/import round-trip + tamper refusal.
assert.equal(importDuelLogJson(exportDuelLogJson(a)).hash, a.hash);
assert.throws(() => importDuelLogJson(exportDuelLogJson(a).replace('"totalX": ' + a.totalX, '"totalX": 9999')));
// Changed orders come back biggest-swing first.
const swings = cmp.changedOrders.map((c) => Math.abs(c.profitY - c.profitX));
assert.deepEqual(swings, [...swings].sort((x, y) => y - x));
console.log('ALL ENGINE TESTS PASSED');
