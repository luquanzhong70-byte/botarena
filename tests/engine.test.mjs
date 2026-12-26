import { test } from "node:test";
import assert from "node:assert/strict";
import { BOTS, runDuel, generateOrders, validateBid, roundRobin,
  compareVersions, exportDuelLogJson, importDuelLogJson } from "../game/src/bot-interface-and-duel-engine.js";

test("orders: 30, size 1-5, ceiling 8-28, deterministic", () => {
  const a = generateOrders("s1"), b = generateOrders("s1");
  assert.deepEqual(a, b); assert.equal(a.length, 30);
  for (const o of a) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); }
});
test("determinism: same seed+bots = identical log and hash", () => {
  assert.deepEqual(runDuel("arena-42", "taktik-v2", "marge"), runDuel("arena-42", "taktik-v2", "marge"));
  assert.notEqual(runDuel("arena-42", "sprint", "marge").hash, runDuel("arena-43", "sprint", "marge").hash);
});
test("rules: capacity, profit, totals, seat swap", () => {
  const l = runDuel("x", "sprint", "taktik");
  assert.equal(l.legs[0].seatA, "sprint"); assert.equal(l.legs[1].seatA, "taktik");
  for (const leg of l.legs) for (const r of leg.rows) {
    assert.ok(r.capacityA >= 0 && r.capacityB >= 0);
    if (r.winner) assert.equal(r.profit, (r.winner === "A" ? r.bidA : r.bidB) - r.cost);
    else assert.equal(r.profit, 0);
  }
  assert.equal(l.totalA, l.legs[0].scoreA + l.legs[1].scoreB);
});
test("bid validation boundaries", () => {
  const o = { size: 2, ceiling: 20 }; // cost 6
  assert.equal(validateBid(6, o, 24).valid, false);
  assert.equal(validateBid(7, o, 24).valid, true);
  assert.equal(validateBid(21, o, 24).valid, false);
  assert.equal(validateBid(10, o, 1).valid, false);
  assert.equal(validateBid(10.5, o, 24).valid, false);
  assert.equal(validateBid(null, o, 24).valid, false);
});
test("at least four deterministic bots", () => { assert.ok(BOTS.length >= 4); });
test("export/import round-trip and tamper rejection", () => {
  const l = runDuel("arena-42", "taktik-v2", "marge");
  assert.equal(importDuelLogJson(exportDuelLogJson(l)).ok, true);
  const tampered = { ...l, totalA: l.totalA + 100 };
  assert.equal(importDuelLogJson(JSON.stringify(tampered)).ok, false);
});
test("leaderboard and version comparison", () => {
  const table = roundRobin();
  assert.equal(table.length, BOTS.length);
  assert.ok(table[0].points >= table.at(-1).points);
  const c = compareVersions("taktik", "taktik-v2", ["sprint", "marge", "zufall-fix"], ["cmp-1"]);
  assert.equal(c.rows.length, 3); assert.ok(Array.isArray(c.changed));
});
