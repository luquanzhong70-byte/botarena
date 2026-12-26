// BotArena deterministic sealed-bid duel engine.
// Bot interface: a bot is { id, name, blurb, bid(visibleState) -> integer bid | null (pass) }.
// visibleState = { orderIndex, ordersLeft, order:{size,ceiling}, capacityLeft, cost,
//                  score, seat, leg, seed }  -- a bot never sees the rival bid or capacity.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY = "Seat A wins equal bids (fixed)";

export function seedToInt(seed) {
  let h = 2166136261 >>> 0;
  for (const ch of String(seed)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateOrders(seed) {
  const rng = mulberry32(seedToInt(seed));
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i, size: 1 + Math.floor(rng() * 5), ceiling: 8 + Math.floor(rng() * 21),
  }));
}
const clampBid = (bid, s) => {
  if (s.capacityLeft < s.order.size) return null;
  const b = Math.floor(bid);
  return b > s.cost && b <= s.order.ceiling ? b : null;
};
export const BOTS = [
  { id: "sprint", name: "Sprint", blurb: "Bids cost+1: wins volume, thin profit.",
    bid: (s) => clampBid(s.cost + 1, s) },
  { id: "marge", name: "Marge", blurb: "Bids near the ceiling: margin over volume.",
    bid: (s) => clampBid(Math.max(s.cost + 3, s.order.ceiling - 2), s) },
  { id: "taktik", name: "Taktik v1", blurb: "Adapts margin to capacity and orders left.",
    bid: (s) => {
      const scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
      const margin = scarcity < 0.8 ? 5 : scarcity < 1.4 ? 3 : 2;
      return clampBid(s.cost + margin, s);
    } },
  { id: "taktik-v2", name: "Taktik v2", blurb: "v1 + skips low-ceiling big orders, spends late.",
    bid: (s) => {
      if (s.order.size >= 4 && s.order.ceiling - s.cost <= 2 && s.ordersLeft > 6) return null;
      const scarcity = s.capacityLeft / Math.max(1, s.ordersLeft);
      const margin = s.ordersLeft <= 5 ? 1 : scarcity < 0.8 ? 4 : scarcity < 1.4 ? 2 : 1;
      return clampBid(s.cost + margin, s);
    } },
  { id: "zufall-fix", name: "Zufall-fix", blurb: "Seeded pseudo-random bid in the valid range.",
    bid: (s) => {
      if (s.capacityLeft < s.order.size || s.order.ceiling <= s.cost) return null;
      const rng = mulberry32(seedToInt(`${s.seed}|zufall|${s.leg}|${s.orderIndex}`));
      return s.cost + 1 + Math.floor(rng() * (s.order.ceiling - s.cost));
    } },
  { id: "marge-v2", name: "Marge v2", blurb: "Margin bot that undercuts late when capacity remains.",
    bid: (s) => clampBid(s.ordersLeft <= 8
      ? Math.max(s.cost + 2, s.order.ceiling - 6)
      : Math.max(s.cost + 4, s.order.ceiling - 1), s) },
];
export const botById = (id) => BOTS.find((b) => b.id === id);

export function validateBid(raw, order, capacityLeft) {
  const cost = order.size * COST_PER_UNIT;
  if (raw === null || raw === undefined) return { bid: null, valid: false, reason: "pass" };
  if (!Number.isInteger(raw)) return { bid: raw, valid: false, reason: "not an integer" };
  if (capacityLeft < order.size) return { bid: raw, valid: false, reason: "not enough capacity" };
  if (raw <= cost) return { bid: raw, valid: false, reason: `bid must exceed cost ${cost}` };
  if (raw > order.ceiling) return { bid: raw, valid: false, reason: "bid above ceiling" };
  return { bid: raw, valid: true, reason: "valid" };
}

function playLeg(seed, orders, seatA, seatB, leg) {
  const state = {
    A: { bot: seatA, capacity: START_CAPACITY, score: 0 },
    B: { bot: seatB, capacity: START_CAPACITY, score: 0 },
  };
  const rows = orders.map((order, i) => {
    const cost = order.size * COST_PER_UNIT;
    const ask = (seat) => {
      const st = state[seat];
      const visible = { orderIndex: i, ordersLeft: ORDERS_PER_DUEL - i, order,
        capacityLeft: st.capacity, cost, score: st.score, seat, leg, seed };
      let raw; try { raw = st.bot.bid(Object.freeze({ ...visible })); } catch { raw = null; }
      return validateBid(raw, order, st.capacity);
    };
    const a = ask("A"), b = ask("B"); // sealed: both asked from pre-order state
    let winner = null, why;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winner = "A"; why = `lower valid bid ${a.bid} < ${b.bid}`; }
      else if (b.bid < a.bid) { winner = "B"; why = `lower valid bid ${b.bid} < ${a.bid}`; }
      else { winner = "A"; why = `equal bids ${a.bid}: ${TIE_PRIORITY}`; }
    } else if (a.valid) { winner = "A"; why = `only valid bid (rival: ${b.reason})`; }
    else if (b.valid) { winner = "B"; why = `only valid bid (rival: ${a.reason})`; }
    else why = `no valid bid (A: ${a.reason}; B: ${b.reason}) — order goes to nobody`;
    let profit = 0;
    if (winner) {
      profit = (winner === "A" ? a.bid : b.bid) - cost;
      state[winner].capacity -= order.size;
      state[winner].score += profit;
    }
    return { leg, index: i, size: order.size, ceiling: order.ceiling, cost,
      bidA: a.bid, bidB: b.bid, validA: a.valid, validB: b.valid,
      winner, why, profit,
      capacityA: state.A.capacity, capacityB: state.B.capacity,
      scoreA: state.A.score, scoreB: state.B.score };
  });
  return { leg, seatA: seatA.id, seatB: seatB.id, rows,
    scoreA: state.A.score, scoreB: state.B.score };
}

export function runDuel(seed, botAId, botBId) {
  const botA = botById(botAId), botB = botById(botBId);
  if (!botA || !botB) throw new Error("unknown bot");
  const orders = generateOrders(seed);
  const legs = [playLeg(seed, orders, botA, botB, 1), playLeg(seed, orders, botB, botA, 2)];
  const totalA = legs[0].scoreA + legs[1].scoreB;
  const totalB = legs[0].scoreB + legs[1].scoreA;
  const log = { format: "botarena-duel/v1", seed: String(seed), botA: botAId, botB: botBId,
    tiePriority: TIE_PRIORITY, orders, legs, totalA, totalB,
    winner: totalA > totalB ? botAId : totalB > totalA ? botBId : "draw" };
  log.hash = hashLog(log);
  return log;
}
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function hashLog(log) {
  const { hash, ...rest } = log;
  const text = canonical(rest);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
// Anti-cheat: an imported log is trusted only if re-running seed+bots reproduces it exactly.
export function verifyImportedLog(log) {
  if (!log || log.format !== "botarena-duel/v1") return { ok: false, error: "not a botarena-duel/v1 log" };
  let fresh; try { fresh = runDuel(log.seed, log.botA, log.botB); }
  catch (e) { return { ok: false, error: String(e.message || e) }; }
  if (canonical(fresh) !== canonical(log))
    return { ok: false, error: `tampered or stale log: recomputed hash ${fresh.hash} != claimed ${log.hash}` };
  return { ok: true, log: fresh };
}
export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }
export function importDuelLogJson(text) { return verifyImportedLog(JSON.parse(text)); }

export function roundRobin(seeds = ["league-1", "league-2", "league-3"]) {
  const table = new Map(BOTS.map((b) => [b.id,
    { id: b.id, name: b.name, w: 0, d: 0, l: 0, points: 0, score: 0, games: 0 }]));
  for (const a of BOTS) for (const b of BOTS) {
    if (a.id >= b.id) continue;
    for (const seed of seeds) {
      const log = runDuel(seed, a.id, b.id); // duel already plays both seat orders
      const ta = table.get(a.id), tb = table.get(b.id);
      ta.games++; tb.games++; ta.score += log.totalA; tb.score += log.totalB;
      if (log.winner === a.id) { ta.w++; tb.l++; ta.points += 3; }
      else if (log.winner === b.id) { tb.w++; ta.l++; tb.points += 3; }
      else { ta.d++; tb.d++; ta.points++; tb.points++; }
    }
  }
  return [...table.values()].map((r) => ({ ...r, avg: r.score / r.games }))
    .sort((x, y) => y.points - x.points || y.avg - x.avg);
}
export function compareVersions(xId, yId, opponentIds, seeds) {
  const rows = [], changed = [];
  for (const opp of opponentIds) for (const seed of seeds) {
    const x = runDuel(seed, xId, opp), y = runDuel(seed, yId, opp);
    rows.push({ opp, seed, xScore: x.totalA, yScore: y.totalA, xOpp: x.totalB, yOpp: y.totalB,
      diff: y.totalA - x.totalA });
    x.legs.forEach((leg, li) => leg.rows.forEach((r, ri) => {
      const s = y.legs[li].rows[ri];
      const xWin = r.winner === "A", yWin = s.winner === "A";
      if (xWin !== yWin || r.profit !== s.profit)
        changed.push({ opp, seed, leg: li + 1, order: ri + 1, size: r.size, ceiling: r.ceiling,
          xBid: r.bidA, yBid: s.bidA, oppBid: r.bidB, xProfit: xWin ? r.profit : 0, yProfit: yWin ? s.profit : 0 });
    }));
  }
  return { rows, changed,
    xTotal: rows.reduce((n, r) => n + r.xScore, 0),
    yTotal: rows.reduce((n, r) => n + r.yScore, 0) };
}
