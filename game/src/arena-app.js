// BotArena app: Arena (live duel), Replay, Leaderboard, Version compare and
// Developer screens, all driven by duel-engine.js. No network, no build step.
import { runDuel, exportDuelLogJson, importDuelLogJson, RULES } from './duel-engine.js';
import { referenceBots, botById, makeParameterBot } from './reference-bots.js';
import { roundRobinLeaderboard, compareBotVersions } from './leaderboard-and-compare.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  bots: [...referenceBots],
  botXId: params.get('x') || 'sprint',
  botYId: params.get('y') || 'taktik-v2',
  seed: Number(params.get('seed') || 424242),
  cursor: Number(params.get('step') || 0), // orders revealed, 0..60
  playing: false, timer: null, speed: 900,
  log: null, importedNote: '',
  compareX: 'taktik-v1', compareY: 'taktik-v2',
};
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOf = (id) => state.bots.find((b) => b.id === id) || botById(id);
const flatEvents = (log) => log.playings.flatMap((p) => p.events);

function newDuel() {
  stopPlay();
  state.log = runDuel(botOf(state.botXId), botOf(state.botYId), state.seed);
  state.cursor = Math.min(60, Math.max(0, state.cursor));
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
function playPause() {
  if (state.playing) { stopPlay(); render(); return; }
  if (state.cursor >= 60) state.cursor = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    state.cursor++;
    if (state.cursor >= 60) stopPlay();
    render();
  }, state.speed);
  render();
}

// Score/capacity picture after `cursor` revealed orders.
function snapshot(log, cursor) {
  const events = flatEvents(log).slice(0, cursor);
  let totalX = 0, totalY = 0;
  for (const e of events) {
    if (e.winnerBotId === log.botX.id) totalX += e.profit;
    if (e.winnerBotId === log.botY.id) totalY += e.profit;
  }
  const last = events[events.length - 1];
  const playing = last ? last.playing : 1;
  const seatOfX = playing === 1 ? 'A' : 'B';
  const cap = last ? last.capacityAfter : { A: 24, B: 24 };
  return { last, playing, totalX, totalY,
    capacityX: cap[seatOfX], capacityY: cap[seatOfX === 'A' ? 'B' : 'A'], seatOfX };
}

function seedStrip() {
  const log = state.log;
  $('#seedstrip').innerHTML =
    `<span><span class="lbl">SEED</span> <span class="big">${log.seed}</span></span>` +
    `<span><span class="lbl">LOG HASH</span> <span class="big hash">${log.hash}</span></span>` +
    `<span class="note">Same seed + same bots ⇒ identical log &amp; hash · ` +
    `${esc(log.botX.name)} v${esc(log.botX.version)} vs ${esc(log.botY.name)} v${esc(log.botY.version)} · ` +
    `final ${log.totalX} : ${log.totalY}${log.result === 'draw' ? ' (draw)' : ''}</span>`;
}

function botOptions(selected) {
  return state.bots.map((b) =>
    `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${esc(b.name)} v${esc(b.version)}</option>`).join('');
}
function duelControls() {
  return `<div class="controls">
    <label>Bot X (Seat A first)<select id="selX">${botOptions(state.botXId)}</select></label>
    <label>Bot Y (Seat B first)<select id="selY">${botOptions(state.botYId)}</select></label>
    <label>Seed<input id="seedIn" type="number" value="${state.seed}" style="width:130px"></label>
    <button class="act primary" id="btnNew">New duel</button>
    <button class="act" id="btnBack">⏮ Step back</button>
    <button class="act" id="btnPlay">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="act" id="btnFwd">Step forward ⏭</button>
    <label>Speed<select id="selSpeed">
      <option value="1600" ${state.speed === 1600 ? 'selected' : ''}>slow</option>
      <option value="900" ${state.speed === 900 ? 'selected' : ''}>normal</option>
      <option value="350" ${state.speed === 350 ? 'selected' : ''}>fast</option></select></label>
    <span class="kicker">Order ${Math.min(state.cursor, 60)} / 60 · two playings of 30, seats swapped</span>
  </div>`;
}
function wireDuelControls() {
  $('#selX').onchange = (e) => { state.botXId = e.target.value; state.cursor = 0; newDuel(); render(); };
  $('#selY').onchange = (e) => { state.botYId = e.target.value; state.cursor = 0; newDuel(); render(); };
  $('#btnNew').onclick = () => { state.seed = Number($('#seedIn').value || 0); state.cursor = 0; newDuel(); render(); };
  $('#btnBack').onclick = () => { stopPlay(); state.cursor = Math.max(0, state.cursor - 1); render(); };
  $('#btnFwd').onclick = () => { stopPlay(); state.cursor = Math.min(60, state.cursor + 1); render(); };
  $('#btnPlay').onclick = playPause;
  $('#selSpeed').onchange = (e) => { state.speed = Number(e.target.value); if (state.playing) { stopPlay(); playPause(); } };
}

function pips(capacity, color) {
  let html = `<div class="pips" style="color:${color}">`;
  for (let i = 0; i < RULES.startCapacity; i++) html += `<span class="pip ${i < capacity ? 'on' : ''}"></span>`;
  return html + '</div>';
}
function botCard(bot, seat, score, capacity, bidInfo, isWinner) {
  return `<section class="card ${isWinner ? 'winner' : ''}">
    <div class="seat">Seat ${seat}${seat === 'A' ? ' · wins equal bids' : ''}</div>
    <div class="botname" style="color:${bot.color}">${esc(bot.name)} <small>v${esc(bot.version)}</small></div>
    <div class="blurb">${esc(bot.blurb)}</div>
    <div class="scoreline"><span class="score">${score}</span><small>points so far<br>capacity ${capacity} / 24</small></div>
    ${pips(capacity, bot.color)}
    <div class="bidbox"><div class="seat">Hidden bid revealed</div>
      <div class="bid">${bidInfo ? (bidInfo.bid === null ? 'PASS' : bidInfo.bid) : '—'}</div>
      <div class="why">${bidInfo ? esc(bidInfo.valid ? (isWinner ? '★ wins this order' : 'valid, but not lowest') : bidInfo.reason) : 'waiting…'}</div>
    </div></section>`;
}
function orderStrip(log, cursor) {
  const events = flatEvents(log);
  return `<div class="strip">` + events.map((e, i) => {
    const cls = i >= cursor ? '' : e.winnerBotId === log.botX.id ? 'x' : e.winnerBotId === log.botY.id ? 'y' : 'none';
    return `<span class="chip ${cls} ${i === cursor - 1 ? 'now' : ''} ${i === 30 ? 'swap' : ''}" title="Playing ${e.playing} order ${e.orderIndex}">${e.orderIndex}</span>`;
  }).join('') + `</div><div class="kicker">Playing 1 (X in Seat A) &nbsp;·&nbsp; Playing 2 (seats swapped, Y in Seat A) — amber = X won, blue = Y won, grey = nobody</div>`;
}

function renderArena() {
  const log = state.log, snap = snapshot(log, state.cursor), e = snap.last;
  const botX = botOf(log.botX.id), botY = botOf(log.botY.id);
  const bidOf = (bot) => e ? e.bids.find((b) => b.botId === bot.id) : null;
  const done = state.cursor >= 60;
  $('#app').innerHTML = duelControls() + `<div class="duelgrid">
    ${botCard(botX, snap.seatOfX, snap.totalX, snap.capacityX, bidOf(botX), e && e.winnerBotId === botX.id)}
    <section class="card ordercard">
      <div class="ord">${e ? `PLAYING ${e.playing} · ORDER ${e.orderIndex} OF 30` : 'READY — STEP OR PRESS PLAY'}</div>
      <div class="crates">${e ? '📦'.repeat(e.size) : '📦📦📦'}</div>
      <div class="ordernums">
        <div><b>${e ? e.size : '–'}</b><span>capacity units</span></div>
        <div><b>${e ? e.ceiling : '–'}</b><span>price ceiling</span></div>
        <div><b>${e ? e.cost : '–'}</b><span>cost (3/unit)</span></div>
      </div>
      <div class="verdict">${done
        ? `🏁 Duel over: <b>${esc(botX.name)} ${log.totalX} : ${log.totalY} ${esc(botY.name)}</b> — ` +
          (log.result === 'draw' ? 'a draw.' : `<b>${esc(log.result === 'X' ? botX.name : botY.name)}</b> wins.`) +
          ` Replay it any time from seed ${log.seed}.`
        : e ? esc(e.explanation)
        : 'Both bots submit one hidden integer bid per order (or pass). Lowest valid bid wins; the winner spends capacity and earns bid − cost.'}
      </div>
      <p class="kicker" style="margin-top:10px">Sealed bids · lowest valid wins · tie → Seat A</p>
    </section>
    ${botCard(botY, snap.seatOfX === 'A' ? 'B' : 'A', snap.totalY, snap.capacityY, bidOf(botY), e && e.winnerBotId === botY.id)}
  </div>` + orderStrip(log, state.cursor);
  wireDuelControls();
}

function renderReplay() {
  const log = state.log, snap = snapshot(log, state.cursor), e = snap.last;
  const rows = flatEvents(log).map((ev, i) => {
    const bx = ev.bids.find((b) => b.botId === log.botX.id);
    const by = ev.bids.find((b) => b.botId === log.botY.id);
    const winner = ev.winnerBotId === log.botX.id ? log.botX.name : ev.winnerBotId === log.botY.id ? log.botY.name : 'nobody';
    return `<tr class="${i === state.cursor - 1 ? 'now' : ''}" data-step="${i + 1}" style="cursor:pointer">
      <td>${ev.playing}.${ev.orderIndex}</td><td>${ev.size} 📦</td><td>${ev.ceiling}</td><td>${ev.cost}</td>
      <td>${bx.bid ?? 'pass'}${bx.valid ? '' : ' ✗'}</td><td>${by.bid ?? 'pass'}${by.valid ? '' : ' ✗'}</td>
      <td>${esc(winner)}${ev.profit ? ` (+${ev.profit})` : ''}</td>
      <td>${ev.capacityAfter.A}/${ev.capacityAfter.B}</td></tr>`;
  }).join('');
  $('#app').innerHTML = duelControls() + `<div class="grid2">
    <section class="panel"><h2>↺ Replay from seed ${log.seed}</h2>
      <p>Every order of both playings, exactly as the engine produced it. Click any row to jump there.
      Log hash <b style="font-family:Consolas,monospace;color:#7dffc4">${log.hash}</b> — re-running seed ${log.seed}
      with these bots must reproduce it bit for bit.</p>
      <div class="scrollbox" style="max-height:430px"><table>
      <tr><th>Order</th><th>Size</th><th>Ceil</th><th>Cost</th><th>${esc(log.botX.name)} bid</th><th>${esc(log.botY.name)} bid</th><th>Winner</th><th>Cap A/B</th></tr>
      ${rows}</table></div></section>
    <section class="panel"><div class="kicker">Why this order went the way it did</div>
      <h2>${e ? `Playing ${e.playing}, order ${e.orderIndex}` : 'Not started'}</h2>
      <p style="font-size:19px">${e ? esc(e.explanation) : 'Step forward to walk the duel order by order.'}</p>
      <p>Running total after this order: <b>${esc(log.botX.name)} ${snap.totalX} : ${snap.totalY} ${esc(log.botY.name)}</b>
      (capacity left ${snap.capacityX} vs ${snap.capacityY} in this playing).</p>
      <p>Final: <b>${log.totalX} : ${log.totalY}</b>${log.result === 'draw' ? ' — draw' : ''}.
      Export this log on the Developer screen; importing it verifies the hash before replaying.</p>
    </section></div>`;
  wireDuelControls();
  document.querySelectorAll('tr[data-step]').forEach((tr) =>
    tr.onclick = () => { stopPlay(); state.cursor = Number(tr.dataset.step); render(); });
  // Scroll only the table box (never the page, so seed/hash stay visible).
  const nowRow = document.querySelector('tr.now');
  const box = document.querySelector('.scrollbox');
  if (nowRow && box) box.scrollTop = Math.max(0, nowRow.offsetTop - box.clientHeight / 2);
}

function renderLeaderboard() {
  const seeds = [11, 22, 33, 44];
  const { rows, fixtures } = roundRobinLeaderboard(referenceBots, seeds);
  const maxPts = Math.max(...rows.map((r) => r.points));
  $('#app').innerHTML = `<section class="panel">
    <h2>🏆 Round-robin leaderboard</h2>
    <p>All ${referenceBots.length} built-in bots, every pair on seeds ${seeds.join(', ')} in both seat orders
    (${fixtures.length} duels, each duel = 30 orders played twice with seats swapped).
    League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th></th><th>Avg score</th><th>For : Against</th></tr>
    ${rows.map((r, i) => `<tr><td>${i + 1}</td>
      <td><b style="color:${r.bot.color}">${esc(r.bot.name)}</b> v${esc(r.bot.version)}<br><small style="color:#8fa3cf">${esc(r.bot.blurb)}</small></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b style="font-size:22px">${r.points}</b></td>
      <td><div class="bar"><i style="width:${Math.round(100 * r.points / maxPts)}%"></i></div></td>
      <td>${r.averageScore.toFixed(1)}</td><td>${r.scoreFor} : ${r.scoreAgainst}</td></tr>`).join('')}
    </table></section>`;
}

function renderCompare() {
  const opponents = [botOf('sprint'), botOf('marge'), botOf('zufall-fix')];
  const seeds = [7, 77, 777];
  const cmp = compareBotVersions(botOf(state.compareX), botOf(state.compareY), opponents, seeds);
  const changed = cmp.changedOrders.slice(0, 16);
  $('#app').innerHTML = `<div class="controls">
      <label>Version X<select id="cmpX">${botOptions(state.compareX)}</select></label>
      <label>Version Y<select id="cmpY">${botOptions(state.compareY)}</select></label>
      <span class="kicker">Same 3 opponents (Sprint, Marge, Zufall-fix) · same seeds ${seeds.join(', ')}</span></div>
    <div class="grid2"><section class="panel">
      <h2>⇄ ${esc(cmp.versionX.name)} v${esc(cmp.versionX.version)} → v${esc(cmp.versionY.version)}</h2>
      <p>Total score over ${cmp.matches.length} duels: <b>${cmp.totalX}</b> (X, ${cmp.winsX} duel wins)
      vs <b>${cmp.totalY}</b> (Y, ${cmp.winsY} duel wins)</p>
      <div class="diff ${cmp.difference >= 0 ? 'pos' : 'neg'}">${cmp.difference >= 0 ? '+' : ''}${cmp.difference} points for Y</div>
      <table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Y score</th><th>Δ</th></tr>
      ${cmp.matches.map((m) => `<tr><td>${esc(m.opponent.name)}</td><td>${m.seed}</td><td>${m.scoreX} (vs ${m.againstX})</td>
        <td>${m.scoreY} (vs ${m.againstY})</td><td class="${m.scoreY - m.scoreX >= 0 ? 'pos' : 'neg'}">${m.scoreY - m.scoreX >= 0 ? '+' : ''}${m.scoreY - m.scoreX}</td></tr>`).join('')}
      </table>
      <p class="kicker" style="margin-top:12px">Developer: bid(view) interface · JSON log export/import — see Developer tab</p>
    </section><section class="panel">
      <h2>Orders where the result changed (${cmp.changedOrders.length})</h2>
      <div class="scrollbox" style="max-height:460px"><table>
      <tr><th>Vs</th><th>Seed</th><th>Order</th><th>Size/Ceil</th><th>X bid</th><th>Y bid</th><th>Outcome</th></tr>
      ${changed.map((c) => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td><td>${c.playing}.${c.orderIndex}</td>
        <td>${c.size} / ${c.ceiling}</td><td>${c.bidX ?? 'pass'}${c.wonX ? ' ★' : ''}</td><td>${c.bidY ?? 'pass'}${c.wonY ? ' ★' : ''}</td>
        <td>${c.profitX} → ${c.profitY} pts</td></tr>`).join('')}
      </table></div>
      ${cmp.changedOrders.length > changed.length ? `<p>…and ${cmp.changedOrders.length - changed.length} more changed orders.</p>` : ''}
    </section></div>`;
  $('#cmpX').onchange = (e) => { state.compareX = e.target.value; render(); };
  $('#cmpY').onchange = (e) => { state.compareY = e.target.value; render(); };
}

function renderDeveloper() {
  $('#app').innerHTML = `<div class="grid2">
    <section class="panel"><h2>&lt;/&gt; Bot interface</h2>
      <p>A bot is a JavaScript object with a <b>bid(view)</b> function. It receives only what it may see —
      the order and its <i>own</i> remaining capacity — and returns one hidden integer bid, or <b>null</b> to pass.
      A bid counts only when <b>cost &lt; bid ≤ ceiling</b> and capacity suffices; lowest valid bid wins,
      equal bids go to Seat A.</p>
      <pre class="code">export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  bid(view) {
    // view: { seed, playing, seat, orderIndex, ordersLeft,
    //         size, ceiling, cost, capacityLeft, scoreSoFar,
    //         random() }  // seeded: same on every replay
    if (view.capacityLeft &lt; view.size) return null; // pass
    return view.cost + 2; // bid 2 above cost
  },
};</pre>
      <p>Add it to <b>referenceBots</b> in <b>src/reference-bots.js</b>, or build one from parameters:</p>
      <div class="controls">
        <label>Name<input id="pbName" value="Ada" style="width:110px"></label>
        <label>Margin share<input id="pbMargin" type="number" step="0.05" min="0" max="1" value="0.35" style="width:90px"></label>
        <label>Min profit/unit<input id="pbMin" type="number" step="0.5" value="1.5" style="width:90px"></label>
        <label>Max size<input id="pbMax" type="number" min="1" max="5" value="4" style="width:70px"></label>
        <button class="act primary" id="pbAdd">Add bot &amp; duel</button>
      </div>
      <p id="devNote">${esc(state.importedNote)}</p>
    </section>
    <section class="panel"><h2>⇅ Duel log JSON export / import</h2>
      <p>Export the current duel (seed ${state.log.seed}, hash <b style="font-family:Consolas,monospace">${state.log.hash}</b>)
      as JSON, or paste a log to import it — the hash is verified before it replays.</p>
      <textarea id="logText" placeholder="Duel log JSON appears here on export; paste one here to import."></textarea>
      <div class="controls" style="margin-top:10px">
        <button class="act primary" id="btnExport">Export current log</button>
        <button class="act" id="btnDownload">Download .json</button>
        <button class="act" id="btnImport">Import &amp; verify hash</button>
      </div>
      <p id="importNote"></p>
    </section></div>`;
  $('#pbAdd').onclick = () => {
    const bot = makeParameterBot({ name: $('#pbName').value || 'Custom',
      marginShare: Number($('#pbMargin').value), minProfitPerUnit: Number($('#pbMin').value),
      maxSize: Number($('#pbMax').value) });
    state.bots = state.bots.filter((b) => b.id !== bot.id).concat(bot);
    state.botXId = bot.id; state.cursor = 0; state.screen = 'arena'; newDuel(); render();
  };
  $('#btnExport').onclick = () => { $('#logText').value = exportDuelLogJson(state.log); };
  $('#btnDownload').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportDuelLogJson(state.log)], { type: 'application/json' }));
    a.download = `botarena-seed-${state.log.seed}-${state.log.hash}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  $('#btnImport').onclick = () => {
    try {
      const log = importDuelLogJson($('#logText').value);
      state.log = log; state.seed = log.seed; state.botXId = log.botX.id; state.botYId = log.botY.id;
      state.cursor = 60; state.screen = 'replay';
      state.importedNote = `Imported log verified: hash ${log.hash} matches its contents.`;
      render();
    } catch (err) {
      $('#importNote').innerHTML = `<span class="neg">Import refused: ${esc(err.message)}</span>`;
    }
  };
}

function render() {
  document.querySelectorAll('#tabs .tab').forEach((t) =>
    t.classList.toggle('active', t.dataset.screen === state.screen));
  seedStrip();
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     compare: renderCompare, developer: renderDeveloper })[state.screen]();
}
document.querySelectorAll('#tabs .tab').forEach((t) =>
  t.onclick = () => { stopPlay(); state.screen = t.dataset.screen; render(); });
// Arrow keys step the duel, space plays/pauses (arena and replay screens).
document.addEventListener('keydown', (e) => {
  if (!['arena', 'replay'].includes(state.screen)) return;
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (e.key === 'ArrowRight') { stopPlay(); state.cursor = Math.min(60, state.cursor + 1); render(); }
  if (e.key === 'ArrowLeft') { stopPlay(); state.cursor = Math.max(0, state.cursor - 1); render(); }
  if (e.key === ' ') { e.preventDefault(); playPause(); }
});

if (state.screen === 'arena' && !params.get('step')) state.cursor = 0;
newDuel();
render();
