// Round-robin leaderboard and bot version comparison, both driven by the
// same deterministic duel engine as the live arena.
import { runDuel } from './duel-engine.js';

// Every pair meets on several seeds, in both seat orders (X starts in
// Seat A, then Y does). League points: 3 per win, 1 per draw.
export function roundRobinLeaderboard(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const log = runDuel(x, y, seed);
          fixtures.push({ xId: x.id, yId: y.id, seed, totalX: log.totalX, totalY: log.totalY, hash: log.hash });
          const tx = table.get(x.id), ty = table.get(y.id);
          tx.played++; ty.played++;
          tx.scoreFor += log.totalX; tx.scoreAgainst += log.totalY;
          ty.scoreFor += log.totalY; ty.scoreAgainst += log.totalX;
          if (log.result === 'draw') { tx.draws++; ty.draws++; tx.points++; ty.points++; }
          else if (log.result === 'X') { tx.wins++; ty.losses++; tx.points += 3; }
          else { ty.wins++; tx.losses++; ty.points += 3; }
        }
      }
    }
  }
  const rows = [...table.values()].sort((a, b) =>
    b.points - a.points || (b.scoreFor - b.scoreAgainst) - (a.scoreFor - a.scoreAgainst) || b.scoreFor - a.scoreFor);
  for (const r of rows) r.averageScore = r.played ? r.scoreFor / r.played : 0;
  return { rows, fixtures, seeds };
}

// Version X and version Y face the same three opponents on the same seeds.
// Returns totals, the difference, and every order whose outcome changed.
export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const matches = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      totalX += logX.totalX; totalY += logY.totalX;
      if (logX.result === 'X') winsX++;
      if (logY.result === 'X') winsY++;
      matches.push({ opponent, seed, scoreX: logX.totalX, scoreY: logY.totalX,
        againstX: logX.totalY, againstY: logY.totalY, hashX: logX.hash, hashY: logY.hash });
      for (let p = 0; p < 2; p++) {
        for (let k = 0; k < 30; k++) {
          const ex = logX.playings[p].events[k];
          const ey = logY.playings[p].events[k];
          // The version bot sits in Seat A in playing 1, Seat B in playing 2.
          const seat = p === 0 ? 'A' : 'B';
          const bx = ex.bids.find((b) => b.seat === seat);
          const by = ey.bids.find((b) => b.seat === seat);
          const wonX = ex.winnerSeat === seat, wonY = ey.winnerSeat === seat;
          if (bx.bid !== by.bid || wonX !== wonY) {
            changedOrders.push({
              opponent: opponent.name + ' ' + opponent.version, seed,
              playing: p + 1, orderIndex: ex.orderIndex, size: ex.size, ceiling: ex.ceiling,
              bidX: bx.bid, bidY: by.bid, wonX, wonY,
              profitX: wonX ? ex.profit : 0, profitY: wonY ? ey.profit : 0,
            });
          }
        }
      }
    }
  }
  // Biggest point swings first, so the comparison leads with what mattered.
  changedOrders.sort((a, b) => Math.abs(b.profitY - b.profitX) - Math.abs(a.profitY - a.profitX));
  return { versionX, versionY, opponents, seeds, matches, changedOrders,
    totalX, totalY, difference: totalY - totalX, winsX, winsY };
}
