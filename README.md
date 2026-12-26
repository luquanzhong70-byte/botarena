[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/luquanzhong70-byte/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/luquanzhong70-byte/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Built for the [make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

# BotArena — replayable sealed-bid duel arena

A complete, offline browser app where autonomous bot strategies bid on delivery
orders. Watch a duel, replay a loss order by order, and compare two versions of
your bot on identical tasks. No network, no money, no sign-in, no build step.

## Open it

```sh
node serve.ts          # then open http://localhost:8080
# or serve game/ with any static HTTP server
```

## Rules (exact)

- A duel is exactly **30 delivery orders**; each needs **1–5 capacity units**
  and pays at most **8–28 points** (the ceiling).
- Each bot starts each leg with **24 capacity units**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass (sealed,
  simultaneous settlement — neither sees the rival bid).
- A bid is valid only if it is **above cost (3 points per capacity unit)**,
  **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**; equal bids go to **Seat A (fixed priority,
  shown in the UI)**. No valid bid → the order goes to nobody.
- The winner spends the capacity and earns **its own bid minus cost**.
- The same order sequence is played **twice with seats swapped**; higher total
  wins, equal totals draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play / pause / step
   forward / back, bids, winner, capacity and running score visible.
2. **Replay** — step through every order with the reason it was won or lost;
   seed and duel-log hash shown large.
3. **Leaderboard** — round-robin of all built-in bots (both seat orders),
   W/D/L, league points (3/1/0) and average score.
4. **Version comparison** — X vs Y against the same three opponents on the
   same seeds, score difference and every order where the result changed.
5. **Developer page** — bot interface, JSON export/import of a full duel log.

Built-in deterministic bots: **Sprint** (volume), **Marge** (margin),
**Taktik v1/v2** (adaptive), **Zufall-fix** (seeded pseudo-random),
**Marge v2**.

## Determinism & anti-cheat

Same seed + same bots always produce exactly the same duel log and hash
(cyrb53 over the canonical log). Importing a log re-runs the duel from its
seed and bots and accepts it only if the recomputed log matches byte-for-byte;
tampered logs are rejected.

## Bot interface / add a bot

A bot is a JavaScript function/module that receives the visible state and
returns a bid or pass:

```js
export const myBot = {
  id: "my-bot", name: "MyBot", blurb: "…",
  bid({ order, capacityLeft, cost, ordersLeft, score, seat, leg, seed }) {
    if (capacityLeft < order.size) return null; // pass
    return cost + 2; // valid iff cost < bid ≤ order.ceiling
  }
};
```

Add it to `BOTS` in `game/src/bot-interface-and-duel-engine.js`; every screen
picks it up. Keep it deterministic — seed any randomness from `seed`.

## Tests & entry program

```sh
node --test tests/engine.test.mjs                       # engine tests
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes game/, screenshots/, dossier.json
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `dossier.json` with the vendored make.fun library.
MIT licensed — see `LICENSE`. No third-party libraries.
