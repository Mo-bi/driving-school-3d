/**
 * Short two-tab smoke test for Win7 Edge 106 (or any Chromium) against a
 * running arena server. It checks the AI preparing phase when present, starts
 * a match, opens the first AI question, answers it correctly and verifies the
 * reveal. The bank is fetched from the same origin.
 *
 * Requirements: Node 18+, a CDP endpoint, and ARENA_URL pointing at a server
 * reachable from the browser. For the Win7 shop PC, 127.0.0.1 is the Win7
 * machine itself, so pass the server's LAN URL explicitly:
 *
 *   ARENA_CDP=http://127.0.0.1:9223 \
 *   ARENA_URL=http://<server-ip>:4173/arena.html?v=win7 \
 *   node tests/arena_win7_smoke.mjs
 */
import fs from 'node:fs';

const CDP = process.env.ARENA_CDP || 'http://127.0.0.1:9223';
const PAGE = process.env.ARENA_URL || 'http://127.0.0.1:4173/arena.html?v=win7-ai1';
const BASE = new URL(PAGE).origin;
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
    await this.waitFor("document.readyState === 'complete' && !!document.getElementById('btn-join')", 20000, 'page load');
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
      }, 15000);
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

async function getJson(path) {
  const r = await fetch(BASE + path + (path.includes('?') ? '&' : '?') + 't=' + Date.now());
  if (!r.ok) throw new Error('GET ' + path + ' -> ' + r.status);
  return r.json();
}

async function bankMap() {
  const m = new Map();
  for (const name of ['arena-questions.json', 'arena-generated.json']) {
    try {
      const raw = await getJson('/assets/data/' + name);
      for (const q of raw.questions || []) m.set(q.q, q);
    } catch (e) {
      console.log('skip bank', name, e.message);
    }
  }
  return m;
}

async function main() {
  fs.mkdirSync('/tmp/arena-shots', { recursive: true });
  const A = new Tab('A');
  const B = new Tab('B');
  await A.open();
  await B.open();

  await A.js(`document.getElementById('join-name').value='Win7甲'; document.getElementById('btn-join').click(); true`);
  await A.waitFor("document.getElementById('view-lobby').hidden === false", 10000, 'A lobby');
  await B.js(`document.getElementById('join-name').value='Win7乙'; document.getElementById('btn-join').click(); true`);
  await B.waitFor("document.getElementById('view-lobby').hidden === false", 10000, 'B lobby');
  await A.waitFor("document.querySelectorAll('#lobby-players .player').length === 2", 10000, 'both players');
  await A.js("document.getElementById('btn-ready').click(); true");
  await B.js("document.getElementById('btn-ready').click(); true");

  await A.waitFor("document.getElementById('view-game').hidden === false", 12000, 'game view');
  let sawPrepare = false;
  try {
    await A.waitFor("document.getElementById('prepare-card').hidden === false", 1500, 'prepare card');
    sawPrepare = true;
    const title = await A.js("document.querySelector('.prepare-title').textContent");
    const roundAI = await A.js("document.getElementById('round-ai').hidden === false");
    console.log('preparing:', title, 'round-ai', roundAI);
    if (!roundAI) throw new Error('prepare phase missing round-ai label');
    await A.shot('/tmp/arena-shots/win7-ai-preparing.png');
  } catch (e) {
    console.log('no prepare card (AI batch already buffered)');
  }

  await A.waitFor("document.getElementById('countdown-card').hidden === false || document.getElementById('question-card').hidden === false", 25000, 'countdown or question');
  const cd = await A.js("document.getElementById('countdown-card').hidden === false");
  console.log('countdown visible:', cd);
  if (cd) await A.shot('/tmp/arena-shots/win7-ai-countdown.png');

  await A.waitFor("document.getElementById('question-card').hidden === false && document.querySelectorAll('#options .option').length === 4", 25000, 'question options');
  const qText = await A.js("document.getElementById('q-text').textContent");
  const round = await A.js("document.getElementById('game-round').textContent");
  const bank = await bankMap();
  const q = bank.get(qText);
  if (!q) throw new Error('AI question not found in served bank: ' + qText);
  const pidA = await A.js("sessionStorage.getItem('ds3d.arena.pid')");
  const pidB = await B.js("sessionStorage.getItem('ds3d.arena.pid')");
  const state = await getJson('/api/arena/state?id=' + pidA);
  console.log('round', round, 'phase', state.phase, 'bankSize', state.bankSize, 'q:', qText.slice(0, 42));
  if (!(state.bankSize > 30)) throw new Error('bank did not grow: ' + state.bankSize);
  const generated = await getJson('/assets/data/arena-generated.json');
  if (!generated.questions || generated.questions.length < 10) throw new Error('generated bank missing on server');
  console.log('served generated bank:', generated.questions.length, 'items');

  await A.js(`document.querySelector('#options .option[data-idx="${q.a}"]').click(); true`);
  await A.waitFor("document.getElementById('explain').hidden === false", 8000, 'reveal');
  const status = await A.js("document.getElementById('status-line').textContent");
  const explain = await A.js("document.getElementById('explain').textContent");
  const correctMarked = await A.js("!!document.querySelector('#options .option.correct')");
  console.log('status:', status, '| correct marked:', correctMarked, '| explain:', explain.slice(0, 34));
  if (!correctMarked || !status.includes('抢答成功')) throw new Error('correct answer flow failed');
  await A.shot('/tmp/arena-shots/win7-ai-reveal.png');

  console.log('errors A:', A.errors);
  console.log('errors B:', B.errors);
  if (A.errors.length || B.errors.length) throw new Error('page errors present');

  // reset the room
  for (const pid of [pidA, pidB]) {
    try {
      await fetch(BASE + '/api/arena/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pid, type: 'leave' }),
      });
    } catch (e) {}
  }
  await A.close();
  await B.close();
  console.log(sawPrepare ? 'WIN7 AI TEST OK (preparing seen)' : 'WIN7 AI TEST OK');
}

main().catch((err) => {
  console.error('WIN7 AI TEST FAILED:', err.stack || err.message);
  process.exit(1);
});
