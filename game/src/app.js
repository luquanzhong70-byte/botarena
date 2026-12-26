import { BOTS, botById, runDuel, roundRobin, compareVersions,
  exportDuelLogJson, importDuelLogJson, TIE_PRIORITY } from "./bot-interface-and-duel-engine.js";

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => BOTS.map((b) =>
  `<option value="${b.id}" ${b.id === sel ? "selected" : ""}>${b.name}</option>`).join("");

const state = {
  tab: q.get("tab") || "arena",
  botA: q.get("a") || "taktik-v2", botB: q.get("b") || "marge",
  seed: q.get("seed") || "arena-42",
  step: Math.min(60, Math.max(0, Number(q.get("step") ?? 17))),
  playing: false, timer: null, imported: null,
};
const log = () => state.imported || runDuel(state.seed, state.botA, state.botB);
const flat = (l) => l.legs.flatMap((leg) => leg.rows);

function hashBar(l) {
  return `<div class="hashbar"><small>SEED&nbsp;&nbsp;·&nbsp;&nbsp;DUEL LOG HASH (deterministic)</small>
    ${esc(l.seed)}&nbsp;&nbsp;#${l.hash}</div>`;
}
function duelView(l, step, title) {
  const rows = flat(l), r = rows[Math.max(0, step - 1)], done = step >= 60;
  const leg = step <= 30 ? l.legs[0] : l.legs[1];
  const nameA = botById(leg.seatA).name, nameB = botById(leg.seatB).name;
  const capA = r ? r.capacityA : 24, capB = r ? r.capacityB : 24;
  const scA = r ? r.scoreA : 0, scB = r ? r.scoreB : 0;
  const card = (name, seat, bid, valid, cap, score) => `<div class="bot ${r && r.winner === seat ? "win" : ""}">
    <div class="muted">SEAT ${seat}${seat === "A" ? " · tie priority" : ""}</div><h2>${name}</h2>
    <div class="muted">${botById(seat === "A" ? leg.seatA : leg.seatB).blurb}</div>
    <div class="big">${r ? (bid ?? "pass") : "—"}</div>
    <div class="${valid ? "good" : "bad"}">${r ? (valid ? "valid sealed bid" : "invalid / pass") : "waiting"}</div>
    <p>Capacity left <b>${cap}</b>/24</p><div class="bar"><i style="width:${cap / 24 * 100}%"></i></div>
    <p>Leg score <b class="gold" style="font-size:26px">${score}</b></p></div>`;
  return `<h1>${title}</h1>${hashBar(l)}
  <div class="card"><b>Leg ${leg.leg} of 2</b> (seats swap in leg 2) ·
    Order <b>${Math.min(step, 60)}/60</b>${r ? ` · size <b>${r.size}</b> units · ceiling <b>${r.ceiling}</b> · cost <b>${r.cost}</b>` : ""}
    <div class="vs">${card(nameA, "A", r?.bidA, r?.validA, capA, scA)}
      <div style="align-self:center;font-size:34px;font-weight:900">VS</div>
      ${card(nameB, "B", r?.bidB, r?.validB, capB, scB)}</div>
    <p style="font-size:20px">${r ? `🏁 <b>${r.winner ? botById(r.winner === "A" ? leg.seatA : leg.seatB).name + " wins" : "Nobody wins"}</b> — ${esc(r.why)}${r.profit ? ` · profit <b class="good">+${r.profit}</b>` : ""}` : "Press play or step →"}</p>
    ${done ? `<p style="font-size:24px">🏆 Totals: ${botById(l.botA).name} <b>${l.totalA}</b> — <b>${l.totalB}</b> ${botById(l.botB).name}
      → <b class="gold">${l.winner === "draw" ? "DRAW" : botById(l.winner).name + " WINS THE DUEL"}</b></p>` : ""}
  </div>`;
}
function controls() {
  return `<div class="controls">
    <button class="btn" id="back" aria-label="Step back one order">⏮ Back</button>
    <button class="btn" id="play" aria-label="Play or pause the duel">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn" id="fwd" aria-label="Step forward one order">Step ⏭</button>
    <input type="range" id="scrub" min="0" max="60" value="${state.step}" aria-label="Scrub through the 60 orders">
    <button class="btn" id="restart" aria-label="Restart from order zero">↺ Restart</button></div>
  <p class="muted">Keyboard: ←/→ step one order, space play/pause, R restart.</p>`;
}
function picker() {
  return `<div class="card row">
    <div><label>Bot A</label><select id="botA" aria-label="Bot A">${botOptions(state.botA)}</select></div>
    <div><label>Bot B</label><select id="botB" aria-label="Bot B">${botOptions(state.botB)}</select></div>
    <div><label>Seed</label><input id="seed" aria-label="Seed" value="${esc(state.seed)}"></div>
    <button class="btn" id="run">Run duel</button>
    <span class="muted">${TIE_PRIORITY}. Invalid: bid ≤ cost, bid &gt; ceiling, or capacity &lt; size.</span></div>`;
}
function orderTable(l, step) {
  const rows = flat(l).slice(0, Math.max(step, 1)).map((r, i) => `<tr class="${i === step - 1 ? "cur" : ""}">
    <td>L${r.leg} #${r.index + 1}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>
    <td>${r.bidA ?? "pass"}</td><td>${r.bidB ?? "pass"}</td>
    <td>${r.winner ? botById(r.winner === "A" ? l.legs[r.leg - 1].seatA : l.legs[r.leg - 1].seatB).name : "—"}</td>
    <td>${r.profit || ""}</td><td style="text-align:left">${esc(r.why)}</td></tr>`).join("");
  return `<div class="card"><table><tr><th>Order</th><th>Size</th><th>Ceil</th><th>Cost</th>
    <th>Bid A</th><th>Bid B</th><th>Winner</th><th>Profit</th><th style="text-align:left">Why</th></tr>${rows}</table></div>`;
}
function renderArena() {
  const l = log();
  $("#tab-arena").innerHTML = picker() + duelView(l, state.step, "⚔ Live duel") + controls() + orderTable(l, state.step);
  wireDuel();
}
function renderReplay() {
  const l = log();
  $("#tab-replay").innerHTML = picker() + duelView(l, state.step, "⏪ Replay — step through every order")
    + controls() + `<div class="card"><b>Why this order?</b> ${state.step ? esc(flat(l)[state.step - 1].why) : "Step forward."}
    <p class="muted">Replay is recomputed from seed + bots only; if the hash above matches, the log is identical.</p></div>`
    + orderTable(l, 60);
  wireDuel();
}
function wireDuel() {
  $("#run").onclick = () => { state.botA = $("#botA").value; state.botB = $("#botB").value;
    state.seed = $("#seed").value || "arena-42"; state.imported = null; state.step = 0; render(); };
  $("#fwd").onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  $("#back").onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  $("#restart").onclick = () => { state.step = 0; render(); };
  $("#scrub").oninput = (e) => { state.step = Number(e.target.value); render(); };
  $("#play").onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      state.step++; if (state.step >= 60) { state.step = 60; state.playing = false; clearInterval(state.timer); }
      render();
    }, 650);
    render();
  };
}
function renderLeague() {
  const rows = roundRobin().map((r, i) => `<tr><td>${["🥇","🥈","🥉"][i] || i + 1} <b>${r.name}</b></td>
    <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><b class="gold">${r.points}</b></td>
    <td>${r.avg.toFixed(1)}</td><td>${r.games}</td></tr>`).join("");
  $("#tab-league").innerHTML = `<h1>🏆 Leaderboard — round-robin, both seat orders</h1>
    <p class="muted">Every pair, seeds league-1..3 (each duel already swaps seats). 3 pts win · 1 pt draw.</p>
    <div class="card"><table><tr><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Duels</th></tr>${rows}</table></div>
    <div class="card">${BOTS.map((b) => `<p><b>${b.name}</b> — ${b.blurb}</p>`).join("")}</div>`;
}
function renderCompare() {
  const x = q.get("x") || "taktik", y = q.get("y") || "taktik-v2";
  const opps = BOTS.filter((b) => b.id !== x && b.id !== y).slice(0, 3).map((b) => b.id);
  const c = compareVersions(x, y, opps, ["cmp-1", "cmp-2", "cmp-3"]);
  $("#tab-compare").innerHTML = `<h1>🔀 Version comparison — identical tasks</h1>
    <div class="card row"><div><label>Version X</label><select id="vx">${botOptions(x)}</select></div>
    <div><label>Version Y</label><select id="vy">${botOptions(y)}</select></div>
    <button class="btn" id="cmpRun">Compare</button>
    <span>Same 3 opponents (${opps.map((o) => botById(o).name).join(", ")}) × same 3 seeds.</span></div>
    <div class="hashbar"><small>TOTAL SCORE X → Y</small>${botById(x).name} ${c.xTotal} → ${botById(y).name} ${c.yTotal}
    <span class="${c.yTotal >= c.xTotal ? "good" : "bad"}">(${c.yTotal - c.xTotal >= 0 ? "+" : ""}${c.yTotal - c.xTotal})</span></div>
    <div class="card"><table><tr><th>Opponent</th><th>Seed</th><th>X</th><th>Y</th><th>Diff</th></tr>
    ${c.rows.map((r) => `<tr><td>${botById(r.opp).name}</td><td>${r.seed}</td><td>${r.xScore}</td><td>${r.yScore}</td>
      <td class="${r.diff >= 0 ? "good" : "bad"}">${r.diff >= 0 ? "+" : ""}${r.diff}</td></tr>`).join("")}</table></div>
    <div class="card"><h2>Orders where the result changed (${c.changed.length})</h2>
    <table><tr><th>Vs</th><th>Seed</th><th>Leg/Order</th><th>Size/Ceil</th><th>X bid</th><th>Y bid</th><th>Opp bid</th><th>X profit</th><th>Y profit</th></tr>
    ${c.changed.slice(0, 24).map((r) => `<tr><td>${botById(r.opp).name}</td><td>${r.seed}</td><td>L${r.leg} #${r.order}</td>
      <td>${r.size}/${r.ceiling}</td><td>${r.xBid ?? "pass"}</td><td>${r.yBid ?? "pass"}</td><td>${r.oppBid ?? "pass"}</td>
      <td>${r.xProfit}</td><td>${r.yProfit}</td></tr>`).join("")}</table></div>`;
  $("#cmpRun").onclick = () => { location.search = `?tab=compare&x=${$("#vx").value}&y=${$("#vy").value}`; };
}
function renderDev() {
  const l = log();
  $("#tab-dev").innerHTML = `<h1>🧑‍💻 Developer page</h1>${hashBar(l)}
  <div class="card"><h2>Bot interface</h2>
  <p>A bot is a JavaScript function/module receiving only the visible state and returning an integer bid or <code>null</code> to pass.
  It never sees the rival bid or capacity (sealed bids, simultaneous settlement).</p>
  <pre>export const myBot = {
  id: "my-bot", name: "MyBot", blurb: "…",
  bid({ order, capacityLeft, cost, ordersLeft, score, seat, leg, seed }) {
    if (capacityLeft &lt; order.size) return null;   // pass
    return cost + 2;                                // valid iff cost &lt; bid ≤ order.ceiling
  }
};</pre>
  <p>Add it to <code>BOTS</code> in <code>game/src/bot-interface-and-duel-engine.js</code> — arena, replay,
  leaderboard and comparison pick it up automatically. Keep it deterministic (seed any randomness from <code>seed</code>).</p></div>
  <div class="card"><h2>Export duel log (JSON)</h2>
  <textarea id="exportBox" readonly>${esc(exportDuelLogJson(l))}</textarea>
  <div class="controls"><button class="btn" id="dl">⬇ Download log</button></div>
  <h2>Import &amp; verify (anti-cheat)</h2>
  <p class="muted">Import re-runs seed + bots and accepts only if the recomputed log and hash match byte-for-byte. Tampered logs are rejected.</p>
  <textarea id="importBox" placeholder="Paste a botarena-duel/v1 JSON log…"></textarea>
  <div class="controls"><button class="btn" id="imp">Import &amp; verify</button><span id="impMsg"></span></div></div>`;
  $("#dl").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportDuelLogJson(l)], { type: "application/json" }));
    a.download = `botarena-${l.seed}-${l.hash}.json`; a.click();
  };
  $("#imp").onclick = () => {
    try {
      const v = importDuelLogJson($("#importBox").value);
      if (!v.ok) { $("#impMsg").innerHTML = `<b class="bad">✗ Rejected: ${esc(v.error)}</b>`; return; }
      state.imported = v.log; state.seed = v.log.seed; state.botA = v.log.botA; state.botB = v.log.botB; state.step = 60;
      $("#impMsg").innerHTML = `<b class="good">✓ Verified #${v.log.hash} — open Replay.</b>`;
    } catch (e) { $("#impMsg").innerHTML = `<b class="bad">✗ ${esc(e.message)}</b>`; }
  };
}
function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === state.tab));
  for (const t of ["arena", "replay", "league", "compare", "dev"])
    $(`#tab-${t}`).hidden = t !== state.tab;
  ({ arena: renderArena, replay: renderReplay, league: renderLeague,
     compare: renderCompare, dev: renderDev })[state.tab]();
}
document.querySelectorAll("#tabs button").forEach((b) =>
  b.onclick = () => { state.tab = b.dataset.tab; render(); });
// Keyboard stepping for arena/replay: arrows step, space toggles play, R restarts.
// Ignored while typing in a field so seed entry and log import stay usable.
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select")) return;
  if (state.tab !== "arena" && state.tab !== "replay") return;
  const click = (id) => document.getElementById(id)?.click();
  if (e.key === "ArrowRight") { e.preventDefault(); click("fwd"); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); click("back"); }
  else if (e.key === " ") { e.preventDefault(); click("play"); }
  else if (e.key === "r" || e.key === "R") click("restart");
});
render();
