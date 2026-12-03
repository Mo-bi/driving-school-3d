/**
 * Two-tab browser end-to-end test for the LAN arena (local Chrome or Win7 Edge).
 *
 * It joins two players, plays a full 10-question match, checks the result
 * boards and sound toggle, then rematches. Questions are resolved against the
 * bank served by the same origin, so it works with AI-generated questions.
 *
 * Requires Node 18+ and a Chromium CDP endpoint. Run from the repo root:
 *
 *   ARENA_CDP=http://127.0.0.1:9333 \
 *   ARENA_URL=http://127.0.0.1:4173/arena.html?v=e2e \
 *   node tests/arena_ui_e2e.mjs
 */
import fs from 'node:fs';

const CDP = process.env.ARENA_CDP || 'http://127.0.0.1:9333';
const PAGE = process.env.ARENA_URL || 'http://127.0.0.1:4173/arena.html?v=ui1';
const BASE = new URL(PAGE).origin;
const BANK_FILES = ['arena-questions.json', 'arena-generated.json'];
async function loadBank() {
  const m = new Map();
  for (const name of BANK_FILES) {
    try {
      const r = await fetch(BASE + '/assets/data/' + name + '?t=' + Date.now());
      if (!r.ok) continue;
      const raw = await r.json();
      for (const q of raw.questions || []) m.set(q.q, q);
    } catch (e) {}
  }
  return m;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Tab {
  constructor(name) { this.name = name; }
  async open() {
    const t = await fetch(CDP + '/json/new?about:blank', { method: 'PUT' }).then((r) => r.json());
    this.targetId = t.id;
    this.ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.seq = 0;
    this.pending = new Map();
    this.errors = [];
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(msg.params.exceptionDetails.text + ' ' +
          (msg.params.exceptionDetails.exception?.description || ''));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.errors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
      }
    });
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await this.send('Page.navigate', { url: PAGE });
    await this.waitFor("document.readyState === 'complete' && !!document.getElementById('btn-join')", 10000, 'page load');
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('CDP timeout: ' + method));
        }
      }, 12000);
    });
  }
  async js(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('JS error: ' + JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  }
  async waitFor(expr, timeout = 15000, label = expr) {
    const end = Date.now() + timeout;
    let lastErr = null;
    while (Date.now() < end) {
      try {
        if (await this.js(expr)) return true;
      } catch (e) { lastErr = e; }
      await sleep(150);
    }
    throw new Error(`[${this.name}] timeout: ${label}${lastErr ? ' (' + lastErr.message + ')' : ''}`);
  }
  async shot(path) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path, Buffer.from(r.data, 'base64'));
  }
  async close() {
    try { await fetch(CDP + '/json/close/' + this.targetId); } catch (e) {}
    try { this.ws.close(); } catch (e) {}
  }
}

function fail(msg) { throw new Error(msg); }

async function main() {
  fs.mkdirSync('/tmp/arena-shots', { recursive: true });
  const A = new Tab('A');
  const B = new Tab('B');
  await A.open();
  await B.open();

  // join both
  await A.js(`document.getElementById('join-name').value='甲'; document.getElementById('btn-join').click(); true`);
  await A.waitFor("document.getElementById('view-lobby').hidden === false", 8000, 'A lobby');
  await B.js(`document.getElementById('join-name').value='乙'; document.getElementById('btn-join').click(); true`);
  await B.waitFor("document.getElementById('view-lobby').hidden === false", 8000, 'B lobby');
  await A.waitFor("document.querySelectorAll('#lobby-players .player').length === 2", 8000, 'A sees both players');
  await B.waitFor("document.querySelectorAll('#lobby-players .player').length === 2", 8000, 'B sees both players');
  await sleep(500);

  const cardsA = await A.js("document.querySelectorAll('#lobby-players .player').length");
  const cardsB = await B.js("document.querySelectorAll('#lobby-players .player').length");
  if (cardsA !== 2 || cardsB !== 2) fail(`lobby player count A=${cardsA} B=${cardsB}`);
  const hint = await A.js("document.getElementById('lobby-hint').textContent");
  console.log('lobby hint:', hint);
  await A.shot('/tmp/arena-shots/1-lobby.png');

  // ready both
  await A.js("document.getElementById('btn-ready').click(); true");
  await sleep(500);
  const readyTxt = await B.js("document.getElementById('btn-ready').textContent");
  const readyCards = await B.js("document.querySelectorAll('#lobby-players .player.ready').length");
  console.log('after A ready:', readyTxt, 'ready cards', readyCards);
  if (readyCards !== 1) fail('expected one ready player');
  await B.shot('/tmp/arena-shots/2-ready.png');
  await B.js("document.getElementById('btn-ready').click(); true");

  // AI preparing may appear before countdown; either way wait for a live card.
  await A.waitFor("document.getElementById('view-game').hidden === false", 8000, 'A game view');
  let sawPrepare = false;
  try {
    await A.waitFor("document.getElementById('prepare-card').hidden === false", 1500, 'prepare card');
    sawPrepare = true;
  } catch (e) {}
  if (sawPrepare) {
    const prepTitle = await A.js("document.querySelector('.prepare-title').textContent");
    const prepRound = await A.js("document.getElementById('round-ai').hidden === false");
    console.log('prepare card:', prepTitle, 'round-ai:', prepRound);
    if (!prepRound) fail('prepare phase did not show AI round label');
    await A.shot('/tmp/arena-shots/2b-preparing.png');
  }
  await A.waitFor("document.getElementById('countdown-card').hidden === false || document.getElementById('question-card').hidden === false", 20000, 'countdown or question');
  await sleep(250);
  const cdVisible = await A.js("document.getElementById('countdown-card').hidden === false");
  const qVisible = await A.js("document.getElementById('question-card').hidden === false");
  const cdNum = await A.js("document.getElementById('countdown-num').textContent");
  console.log('prepare seen:', sawPrepare, 'countdown visible:', cdVisible, 'num:', cdNum, 'question visible:', qVisible);
  if (!cdVisible && !qVisible) fail('neither countdown nor question card visible');
  if (cdVisible) await A.shot('/tmp/arena-shots/3-countdown.png');

  const winners = { A: 0, B: 0 };
  let rounds = 0;
  while (true) {
    const done = await A.js("document.getElementById('view-result').hidden === false");
    if (done) break;
    const ready = await A.js("document.getElementById('question-card').hidden === false && document.getElementById('q-text').textContent.length > 2");
    if (!ready) { await sleep(200); continue; }
    const key = await A.js("document.getElementById('game-round').textContent + '|' + document.getElementById('q-text').textContent");
    const round = parseInt(await A.js("document.getElementById('game-round').textContent"), 10);
    const qText = await A.js("document.getElementById('q-text').textContent");
    const q = (await loadBank()).get(qText);
    if (!q) fail('question not in bank: ' + qText);
    if (round !== rounds + 1) fail(`round jumped ${rounds} -> ${round}`);
    rounds = round;

    const winner = round % 2 === 1 ? 'A' : 'B';
    const loser = winner === 'A' ? 'B' : 'A';
    const winnerTab = winner === 'A' ? A : B;
    const loserTab = loser === 'A' ? A : B;
    const wrong = (q.a + 1) % 4;

    // wait until this round's options exist and are enabled
    await winnerTab.waitFor(`document.querySelectorAll('#options .option').length === 4 && !document.querySelector('#options .option').disabled`, 6000, 'options enabled');
    await loserTab.js(`document.querySelector('#options .option[data-idx="${wrong}"]').click(); true`);
    await sleep(450);
    const wrongMarked = await loserTab.js("!!document.querySelector('#options .option.wrong')");
    const statusAfterWrong = await loserTab.js("document.getElementById('status-line').textContent");
    if (!wrongMarked) fail('wrong option not marked on ' + loserTab.name);
    if (!statusAfterWrong.includes('答错')) fail('status after wrong: ' + statusAfterWrong);

    if (round === 1) {
      await loserTab.shot('/tmp/arena-shots/4-wrong.png');
      await winnerTab.shot('/tmp/arena-shots/5-question.png');
    }

    await winnerTab.js(`document.querySelector('#options .option[data-idx="${q.a}"]').click(); true`);
    await winnerTab.waitFor("document.getElementById('explain').hidden === false", 5000, 'reveal explain');
    const correctMarked = await winnerTab.js("!!document.querySelector('#options .option.correct')");
    const explainText = await winnerTab.js("document.getElementById('explain').textContent");
    const statusText = await winnerTab.js("document.getElementById('status-line').textContent");
    if (!correctMarked) fail('correct option not marked');
    if (!explainText.includes('正确答案')) fail('explain missing: ' + explainText);
    if (!statusText.includes('抢答成功')) fail('winner status: ' + statusText);
    const myScore = await winnerTab.js("document.querySelector('.score-chip.me em').textContent");
    if (Number(myScore) !== winners[winner] + 1) fail(`score expected ${winners[winner] + 1} got ${myScore}`);
    winners[winner] += 1;
    console.log(`round ${round} winner=${winner} scoreA=${winners.A} scoreB=${winners.B} : ${explainText.slice(0, 34)}`);
    if (round === 1) {
      await winnerTab.shot('/tmp/arena-shots/6-reveal.png');
      await loserTab.shot('/tmp/arena-shots/7-reveal-loser.png');
    }
    // wait for either next question or result
    await A.waitFor("document.getElementById('view-result').hidden === false || document.getElementById('game-round').textContent !== '" + round + "'", 9000, 'next round');
    await sleep(250);
  }

  await A.waitFor("document.getElementById('view-result').hidden === false", 6000, 'result view');
  await sleep(400);
  const ranks = await A.js("[...document.querySelectorAll('#result-rank .rank-item')].map(li => li.querySelector('.rank-name').textContent + ':' + li.querySelector('.rank-score').textContent)");
  const sessionRows = await A.js("[...document.querySelectorAll('#result-session .rank-item')].map(li => li.querySelector('.rank-name').textContent + ':' + li.querySelector('.rank-score').textContent)");
  const sub = await A.js("document.getElementById('result-sub').textContent");
  console.log('result ranks:', ranks, '| session:', sessionRows, '| sub:', sub);
  if (ranks.length !== 2 || winners.A + winners.B !== 10) fail('unexpected result ' + JSON.stringify({ ranks, winners }));
  if (sessionRows.length !== 2) fail('session leaderboard missing: ' + JSON.stringify(sessionRows));
  if (!/1\s*胜/.test(sessionRows[0])) fail('session leaderboard has no match win: ' + sessionRows[0]);
  const soundTitle = await A.js("document.getElementById('btn-sound').title");
  if (!soundTitle) fail('sound button missing');
  await A.js("document.getElementById('btn-sound').click(); true");
  const muted = await A.js("localStorage.getItem('ds3d.arena.sound')");
  if (muted !== '0') fail('sound toggle did not persist: ' + muted);
  await A.js("document.getElementById('btn-sound').click(); true");
  await A.shot('/tmp/arena-shots/8-result.png');

  // rematch
  await A.js("document.getElementById('btn-rematch').click(); true");
  await A.waitFor("document.getElementById('view-lobby').hidden === false", 6000, 'rematch lobby');
  await sleep(400);
  const rematchReady = await A.js("document.querySelectorAll('#lobby-players .player.ready').length");
  console.log('rematch lobby ready count:', rematchReady);
  if (rematchReady !== 1) fail('rematch expected self ready');
  await B.waitFor("document.getElementById('view-lobby').hidden === false", 6000, 'B rematch lobby');
  await B.js("document.getElementById('btn-ready').click(); true");
  await A.waitFor("document.getElementById('view-game').hidden === false", 8000, 'rematch game');
  await A.waitFor("document.getElementById('countdown-card').hidden === false || document.getElementById('question-card').hidden === false", 20000, 'rematch live card');
  await sleep(200);
  const rematchCd = await A.js("document.getElementById('countdown-card').hidden === false || document.getElementById('question-card').hidden === false");
  console.log('rematch live card visible:', rematchCd);
  if (!rematchCd) fail('rematch live card missing');

  console.log('errors A:', A.errors);
  console.log('errors B:', B.errors);
  if (A.errors.length || B.errors.length) fail('page errors present');

  await A.close();
  await B.close();
  console.log('UI TEST OK');
}

main().catch(async (err) => {
  console.error('UI TEST FAILED:', err.stack || err.message);
  process.exit(1);
});
