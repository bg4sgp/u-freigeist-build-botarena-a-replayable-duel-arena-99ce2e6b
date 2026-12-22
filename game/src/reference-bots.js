// Bot interface: a bot is an object { id, name, version, blurb, bid(view) }.
// bid(view) returns one hidden integer bid, or null to pass. The view holds
// everything a bot may see: seed, playing (1|2), seat ('A'|'B'), orderIndex,
// ordersLeft, size, ceiling, cost, its OWN capacityLeft and scoreSoFar, and
// view.random(), a seeded PRNG that is identical on every replay.
// A bid only counts when cost < bid <= ceiling and capacityLeft >= size.

const clampBid = (view, wanted) => {
  if (view.capacityLeft < view.size) return null;
  const bid = Math.min(view.ceiling, Math.max(view.cost + 1, Math.round(wanted)));
  return bid > view.cost && bid <= view.ceiling ? bid : null;
};

export const sprintBot = {
  id: 'sprint', name: 'Sprint', version: '1.0', color: '#ffb02e',
  blurb: 'Bids low (cost + 3) to win volume while capacity lasts.',
  bid(view) {
    if ((view.ceiling - view.cost) / view.size < 1 && view.ordersLeft > 4) return null;
    return clampBid(view, view.cost + 3);
  },
};

export const margeBot = {
  id: 'marge', name: 'Marge', version: '1.0', color: '#39d0ff',
  blurb: 'Holds out for margin: bids near the ceiling, passes thin orders.',
  bid(view) {
    if (view.ceiling - view.cost < 6) return null;
    return clampBid(view, view.cost + Math.ceil((view.ceiling - view.cost) * 0.72));
  },
};

export const taktikV1Bot = {
  id: 'taktik-v1', name: 'Taktik', version: '1.0', color: '#7dff8a',
  blurb: 'Adapts margin to remaining capacity and orders left (v1).',
  bid(view) {
    const pressure = view.capacityLeft / Math.max(1, view.ordersLeft + 1);
    const share = pressure > 1.6 ? 0.25 : pressure > 0.9 ? 0.45 : 0.65;
    return clampBid(view, view.cost + Math.max(1, Math.ceil((view.ceiling - view.cost) * share)));
  },
};

export const taktikV2Bot = {
  id: 'taktik-v2', name: 'Taktik', version: '2.0', color: '#c792ff',
  blurb: 'v2: skips thin orders, prices margin by capacity pressure, spends down in the endgame.',
  bid(view) {
    // Lesson from v1: capacity is scarce (24 vs ~90 units of orders), so
    // winning cheap orders starves the rich ones. Pass thin orders early.
    if ((view.ceiling - view.cost) / view.size < 1.5 && view.ordersLeft > 5) return null;
    const pressure = view.capacityLeft / Math.max(1, view.ordersLeft + 1);
    let share = pressure > 1.4 ? 0.25 : pressure > 0.8 ? 0.5 : 0.65;
    if (view.ordersLeft <= 3 && view.capacityLeft >= view.size) share = 0.12;
    return clampBid(view, view.cost + Math.max(1, Math.ceil((view.ceiling - view.cost) * share)));
  },
};

export const zufallFixBot = {
  id: 'zufall-fix', name: 'Zufall-fix', version: '1.0', color: '#ff7d9c',
  blurb: 'Seeded pseudo-random bids: wild, but the same on every replay.',
  bid(view) {
    const roll = view.random();
    if (roll < 0.12) return null;
    return clampBid(view, view.cost + 1 + Math.floor(roll * Math.max(1, view.ceiling - view.cost)));
  },
};

export const sparfuchsBot = {
  id: 'sparfuchs', name: 'Sparfuchs', version: '1.0', color: '#ffe45e',
  blurb: 'Only takes small, rich orders; hoards capacity for bargains.',
  bid(view) {
    if (view.size > 3 && view.ordersLeft > 6) return null;
    if ((view.ceiling - view.cost) / view.size < 2.2 && view.ordersLeft > 4) return null;
    return clampBid(view, view.cost + 2);
  },
};

export const referenceBots = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot, sparfuchsBot];
export const botById = (id) => referenceBots.find((b) => b.id === id) || referenceBots[0];

// Build your own bot from parameters (developer page): no code needed.
export function makeParameterBot({ name, marginShare, minProfitPerUnit, maxSize }) {
  return {
    id: 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name, version: 'custom', color: '#f2f2f2',
    blurb: `Parameter bot: margin share ${marginShare}, min profit/unit ${minProfitPerUnit}, max size ${maxSize}.`,
    bid(view) {
      if (view.size > maxSize) return null;
      if ((view.ceiling - view.cost) / view.size < minProfitPerUnit) return null;
      return clampBid(view, view.cost + Math.max(1, Math.ceil((view.ceiling - view.cost) * marginShare)));
    },
  };
}
