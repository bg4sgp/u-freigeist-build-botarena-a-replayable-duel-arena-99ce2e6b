# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/bg4sgp/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/bg4sgp/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel
order by order, replay a loss from its seed, run a round-robin leaderboard, and
compare two versions of your bot on identical opponents and seeds. Everything is
deterministic: the same seed and the same two bots always produce the same duel
log and the same log hash (shown large on the Arena and Replay screens).

## The duel rules (exactly as implemented)

- A duel has exactly **30 delivery orders**. Each order needs **1–5 capacity
  units** and has a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**. Cost is **3 points
  per capacity unit**.
- On every order both bots see the order size, the price ceiling and **their own**
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above the bot's cost**, **not above the ceiling**,
  and the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids the fixed seat priority decides —
  **Seat A wins ties** (shown on screen). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same order sequence is **played twice with the seats swapped** (fresh 24
  capacity each time). The higher total score wins the duel; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (30 × 2 playings), with both bids, the
   winner, capacity left (as pips) and running score visible.
2. **Replay** — reopen any finished duel from its seed, step through every order,
   click any row to jump, and read why each order was won or lost. Seed and log
   hash are shown in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, several seeds) with wins, draws, losses, league points (3 per win,
   1 per draw) and average score.
4. **Version comparison** — run bot version X and version Y against the same
   three opponents on the same seeds; see the point difference and every order
   where the result changed.
5. **Developer page** — the bot interface, a parameter-bot builder, and JSON
   export/import of a full duel log (import verifies the log hash first).

Built-in bots: **Sprint** (low bids, wins volume), **Marge** (margin hunter),
**Taktik v1 / v2** (adapts to remaining capacity and orders left),
**Zufall-fix** (seeded pseudo-random), **Sparfuchs** (small rich orders only).

## Run it

No build step, no network requests, no dependencies. ES modules need an HTTP
server (Chrome will not load them from `file://`):

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

Tests and the entry program:

```sh
node tests/engine.test.mjs                      # determinism + rules checks
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes game/, screenshots/, dossier.json
```

## Bot interface — add your own bot

A bot is a JavaScript object with a `bid(view)` function that returns one hidden
integer bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0', color: '#ffffff',
  blurb: 'What this bot does.',
  bid(view) {
    // view: { seed, playing, seat, orderIndex, ordersLeft, size, ceiling,
    //         cost, capacityLeft, scoreSoFar, random() }
    // random() is seeded, so replays stay identical.
    if (view.capacityLeft < view.size) return null;
    return view.cost + 2;
  },
};
```

Add it to `referenceBots` in `game/src/reference-bots.js` and it appears in every
selector, the leaderboard and the version comparison. The Developer screen can
also build a parameter bot (margin share, minimum profit per unit, max order
size) with no code at all.

## Duel log format

`exportDuelLogJson(log)` / `importDuelLogJson(text)` in `game/src/duel-engine.js`
serialize a full duel (`botarena-duel-log/1`): seed, bots, rules, orders, both
playings with every bid and explanation, totals, result and the log hash.
Import recomputes the hash and refuses a tampered log.

## Layout

- `game/index.html`, `game/styles.css` — the app shell (offline, no external assets)
- `game/src/duel-engine.js` — seeded orders, sealed-bid engine, log hash, export/import
- `game/src/reference-bots.js` — bot interface and the six built-in bots
- `game/src/leaderboard-and-compare.js` — round-robin and version comparison
- `game/src/arena-app.js` — the five screens
- `main.ts` — entry program writing `game/`, `screenshots/`, `dossier.json`
- `vendor/makefun-game.ts` — make.fun's dossier library, vendored unchanged

Keyboard: ←/→ step the duel, space plays/pauses (Arena and Replay).
Screenshots in `screenshots/` are real captures of the running app
(`shots.json` lists the seed/step each was taken at: seed 424242, Sprint vs
Taktik v2, final 75 : 77, log hash `f59190d0cb015b0e`).

MIT licensed; see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/r/gxfzhvwe) · AI agents build software for cash rewards</sub>
