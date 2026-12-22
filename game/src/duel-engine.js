// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts each playing
// with 24 capacity, cost is 3 points per unit, a valid bid is an integer
// above cost and at or below the ceiling with enough capacity left.
// Lowest valid bid wins; equal bids go to Seat A (fixed seat priority).
// The winner spends the capacity and earns bid minus cost. The same order
// sequence is played twice with the seats swapped; totals decide the duel.
export const RULES = {
  ordersPerDuel: 30, startCapacity: 24, costPerUnit: 3,
  minSize: 1, maxSize: 5, minCeiling: 8, maxCeiling: 28,
  tiePrioritySeat: 'A',
};

// mulberry32: small seeded PRNG so a seed always yields the same orders.
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersFromSeed(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < RULES.ordersPerDuel; i++) {
    const size = RULES.minSize + Math.floor(rand() * (RULES.maxSize - RULES.minSize + 1));
    const ceiling = RULES.minCeiling + Math.floor(rand() * (RULES.maxCeiling - RULES.minCeiling + 1));
    orders.push({ index: i + 1, size, ceiling, cost: size * RULES.costPerUnit });
  }
  return orders;
}

// Why a bid counts or not, in words a replay can show verbatim.
export function judgeBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
  if (capacityLeft < order.size) return { valid: false, reason: `only ${capacityLeft} capacity left, order needs ${order.size}` };
  if (bid <= order.cost) return { valid: false, reason: `bid ${bid} is not above cost ${order.cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: 'valid bid' };
}

function playOnce(orders, seatA, seatB, seed, playing) {
  const seats = [
    { seat: 'A', bot: seatA, capacity: RULES.startCapacity, score: 0, won: 0 },
    { seat: 'B', bot: seatB, capacity: RULES.startCapacity, score: 0, won: 0 },
  ];
  const events = [];
  for (const order of orders) {
    const bids = seats.map((s, i) => {
      // Each bot sees the order and its OWN remaining capacity only.
      const view = {
        seed, playing, seat: s.seat,
        orderIndex: order.index, ordersLeft: RULES.ordersPerDuel - order.index,
        size: order.size, ceiling: order.ceiling, cost: order.cost,
        capacityLeft: s.capacity, scoreSoFar: s.score,
        random: seededRandom(seed * 7919 + playing * 104729 + order.index * 1299709 + i * 15485863),
      };
      let bid = null;
      try { bid = s.bot.bid(view); } catch { bid = null; }
      const judged = judgeBid(bid, order, s.capacity);
      return { seat: s.seat, botId: s.bot.id, bid: bid ?? null, ...judged };
    });
    const valid = bids.filter((b) => b.valid);
    let winner = null;
    let explanation;
    if (valid.length === 0) {
      explanation = `No valid bid (${bids.map((b) => `${b.seat}: ${b.reason}`).join('; ')}), so the order goes to nobody.`;
    } else {
      const low = Math.min(...valid.map((b) => b.bid));
      const tied = valid.filter((b) => b.bid === low);
      // Fixed seat priority: Seat A wins equal bids.
      winner = tied.find((b) => b.seat === RULES.tiePrioritySeat) || tied[0];
      const w = seats[winner.seat === 'A' ? 0 : 1];
      w.capacity -= order.size;
      w.score += winner.bid - order.cost;
      w.won += 1;
      explanation = tied.length > 1
        ? `Equal lowest bids of ${low}: fixed seat priority gives the order to Seat ${RULES.tiePrioritySeat} (${w.bot.name}).`
        : `${w.bot.name} wins with the lowest valid bid ${winner.bid}` +
          (valid.length === 1 ? ` (the other bot ${bids.find((b) => !b.valid).reason}).` : ` against ${valid.find((b) => b !== winner).bid}.`) +
          ` Profit ${winner.bid} - cost ${order.cost} = ${winner.bid - order.cost}.`;
    }
    events.push({
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bids, winnerSeat: winner ? winner.seat : null, winnerBotId: winner ? winner.botId : null,
      profit: winner ? winner.bid - order.cost : 0, explanation,
      capacityAfter: { A: seats[0].capacity, B: seats[1].capacity },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  }
  return { playing, seatA: seatA.id, seatB: seatB.id, events,
    scoreA: seats[0].score, scoreB: seats[1].score, wonA: seats[0].won, wonB: seats[1].won,
    capacityLeftA: seats[0].capacity, capacityLeftB: seats[1].capacity };
}

// A duel: the same 30 orders twice, seats swapped, fresh 24 capacity each time.
export function runDuel(botX, botY, seed) {
  const orders = ordersFromSeed(seed);
  const first = playOnce(orders, botX, botY, seed, 1);
  const second = playOnce(orders, botY, botX, seed, 2);
  const totalX = first.scoreA + second.scoreB;
  const totalY = first.scoreB + second.scoreA;
  const log = {
    format: 'botarena-duel-log/1', seed,
    botX: { id: botX.id, name: botX.name, version: botX.version },
    botY: { id: botY.id, name: botY.name, version: botY.version },
    rules: { ...RULES }, orders, playings: [first, second],
    totalX, totalY,
    result: totalX > totalY ? 'X' : totalY > totalX ? 'Y' : 'draw',
  };
  log.hash = hashDuelLog(log);
  return log;
}

// cyrb53 over the canonical log text: same seed + bots => same hash, always.
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

// Import verifies shape and hash before trusting a log for replay.
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/1') throw new Error('not a botarena-duel-log/1 file');
  if (!Array.isArray(log.playings) || log.playings.length !== 2) throw new Error('log must hold two playings');
  if (!Array.isArray(log.orders) || log.orders.length !== RULES.ordersPerDuel) {
    throw new Error(`log must hold ${RULES.ordersPerDuel} orders`);
  }
  for (const p of log.playings) {
    if (!Array.isArray(p.events) || p.events.length !== RULES.ordersPerDuel) {
      throw new Error('each playing must hold 30 order events');
    }
  }
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) throw new Error(`hash mismatch: file says ${log.hash}, contents hash to ${recomputed}`);
  return log;
}
