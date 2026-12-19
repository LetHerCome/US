// Play Us (28/11/2026): the maze rules as approved (made easier on request), and the
// client wired to the server functions, the live channels and Gioca.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const Maze = require('../play-us-maze.js');

test('the maze: 13×13, 2 slow clouds that wait 3 s, 4 Ti penso, a hit costs only 5', () => {
  assert.equal(Maze.MAZE.length, 13);
  assert.ok(Maze.MAZE.every((r) => r.length === 13));
  const count = (ch) => Maze.MAZE.join('').split(ch).length - 1;
  assert.equal(count('C'), 2);
  assert.equal(count('T'), 4);
  assert.equal(count('P'), 1);
  assert.deepEqual({ cloudSpeed: Maze.RULES.cloudSpeed, cloudsWait: Maze.RULES.cloudsWait, wander: Maze.RULES.wander, hit: Maze.RULES.hit, power: Maze.RULES.power }, { cloudSpeed: 2.5, cloudsWait: 3, wander: 0.5, hit: -5, power: 3 });
  // Every free tile is reachable from the start (no closed house).
  const N = 13, seen = new Set(['1,1']), queue = [[1, 1]];
  while (queue.length) { const [x, y] = queue.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (Maze.MAZE[ny]?.[nx] && Maze.MAZE[ny][nx] !== '#' && !seen.has(nx + ',' + ny)) { seen.add(nx + ',' + ny); queue.push([nx, ny]); } } }
  const free = Maze.MAZE.join('').split('').filter((c) => c !== '#').length;
  assert.equal(seen.size, free);
  void N;
});

test('the maze: walking collects hearts, clouds stay home for 3 s, same seed same game', () => {
  const a = Maze.createGame({ seed: 7 }), b = Maze.createGame({ seed: 7 });
  for (let i = 0; i < 40; i++) { a.step(0.05); b.step(0.05); }
  assert.ok(a.st.score >= 10, 'hearts along the first corridor');
  assert.deepEqual(a.g.clouds.map((c) => [c.px, c.py]), a.g.clouds.map((c) => c.home), 'the clouds wait 3 s at home');
  for (let i = 0; i < 200; i++) { a.step(0.05); b.step(0.05); }
  assert.equal(a.st.score, b.st.score);
  assert.deepEqual(a.g.clouds.map((c) => [c.x, c.y]), b.g.clouds.map((c) => [c.x, c.y]));
});

test('the client: server functions, live channels, Gioca card, safe uploads', () => {
  const src = read('play-us.js');
  for (const fn of ['play_us_today', 'play_us_invite', 'play_us_answer', 'play_us_move', 'play_us_advance', 'play_us_abandon']) assert.ok(src.includes(`'${fn}'`), fn);
  assert.match(src, /table: 'play_us_sessions', filter: `couple_id=eq\.\$\{cid\(\)\}`/);
  assert.match(src, /table: 'play_us_moves', filter: `couple_id=eq\.\$\{cid\(\)\}`/);
  assert.match(src, /client\.channel\(`us-couple:\$\{cid\(\)\}`, \{ config: \{ private: true, presence: \{ key: me\(\) \} \} \}\)/);
  assert.match(src, /sendWebPushEvent\?\.\('play_invite', session\.id\)/);
  assert.match(src, /const folder = \(\) => `\$\{cid\(\)\}\/\$\{me\(\)\}\/play-us\/\$\{session\.id\}`;/, 'uploads under your own folder, as the server checks');
  assert.match(src, /const dot = !presenceReady \?/, 'the green dot only when presence works');
  assert.match(src, /minimized !== s\.id/, 'a reduced game is not reopened by a refresh');
  assert.match(read('games.js'), /<div id="usPlayUsCard" class="us-play-slot"><\/div>/);
  assert.match(read('games.js'), /window\.UsPlayUs\?\.paintCard\?\.\(\);/);
  const html = read('index.html');
  for (const f of ['play-us.css', 'play-us-maze.js', 'play-us.js']) assert.ok(html.includes(`/${f}?v=`), f);
  const sw = read('service-worker.js');
  for (const f of ['play-us.css', 'play-us-maze.js', 'play-us.js']) assert.ok(sw.includes(`versioned("/${f}")`), f);
  for (const b of ['scripts/build-capacitor-web.mjs', 'scripts/build-cloudflare-pages.mjs']) for (const f of ['play-us.css', 'play-us-maze.js', 'play-us.js']) assert.ok(read(b).includes(`'${f}'`), `${b} ${f}`);
  assert.match(read('play-us.css'), /@media \(prefers-reduced-motion:reduce\)\{\.us-play \*/);
});

// ---- Blocco D1 (piano Antigravity, 18/12/2026): the two blockers of play-us.js, in a small
// fake page (tests/helpers/mini-dom.js) with fake timers, a fake Supabase and fake presence.
const vm = require('node:vm');
const { createDocument, fire, fakeTimers, flush } = require('./helpers/mini-dom');

async function playUsPage({ step = 5, media = {} } = {}) {
  const clock = fakeTimers();
  const document = createDocument();
  const iso = () => new clock.Date(clock.now()).toISOString();
  const rpcCalls = [];
  const channels = [];
  let session = { id: 's1', couple_id: 'c1', status: 'playing', invited_by: 'me', step, step_started_at: iso(), step_seconds: 600, moves: [], items: [], seed: 7, day: '2026-12-19' };
  const rows = { then: (ok) => ok({ data: [{ id: 'partner' }], error: null }) };
  for (const k of ['select', 'eq', 'neq', 'limit', 'order']) rows[k] = () => rows;
  const sb = {
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      if (name === 'play_us_today') return { data: { session: { ...session, server_now: iso() }, server_now: iso(), limit: 1, spent_today: 0, can_invite: false }, error: null };
      if (name === 'play_us_abandon') session = { ...session, status: 'abandoned' };
      return { data: { ...session, server_now: iso() }, error: null };
    },
    from: () => rows,
    channel(name) {
      const ch = { name, handlers: [], state: {}, sent: [],
        on(type, filter, cb) { this.handlers.push({ type, cb }); return this; },
        subscribe(cb) { Promise.resolve().then(() => cb?.('SUBSCRIBED')); return this; },
        presenceState() { return this.state; },
        track: async () => {}, untrack: async () => {}, send(msg) { this.sent.push(msg); } };
      channels.push(ch);
      return ch;
    },
    removeChannel() {}
  };
  const toasts = [];
  const sandbox = {
    console: { warn() {}, info() {}, log() {} },
    document, sb, Date: clock.Date,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, setInterval: clock.setInterval, clearInterval: clock.clearInterval,
    usProfile: { id: 'me', couple_id: 'c1', role: 'francesco' },
    UsIdentity: { current: () => ({ partnerName: 'Bea' }) },
    toast: (t) => toasts.push(t),
    Image: class { decode() { return Promise.resolve(); } },
    navigator: { mediaDevices: media.getUserMedia ? { getUserMedia: media.getUserMedia } : undefined },
    MediaRecorder: media.MediaRecorder,
    addEventListener() {}, dispatchEvent() {}
  };
  sandbox.window = sandbox;
  vm.runInContext(read('play-us.js'), vm.createContext(sandbox), { filename: 'play-us.js' });
  // The idle boot (1.2 s), then the server says a game is being played: the inviter is taken in.
  await flush(); clock.advance(1300); await flush();
  const couple = channels.find((c) => c.name.startsWith('us-couple:'));
  const presence = (partnerIn) => {
    couple.state = partnerIn ? { me: [{}], partner: [{}] } : { me: [{}] };
    couple.handlers.find((h) => h.type === 'presence').cb();
  };
  const abandons = () => rpcCalls.filter((c) => c.name === 'play_us_abandon').length;
  return { api: sandbox.UsPlayUs, document, clock, presence, abandons, toasts, rpcCalls };
}

test('D1 presenza: l’altra persona esce dopo più di 60 s dall’avvio, i 60 s partono da quando se ne va', async () => {
  const page = await playUsPage();
  assert.equal(page.api.isOpen(), true, 'la partita in corso è aperta');
  page.presence(true);
  page.clock.advance(120000); await flush();
  assert.equal(page.document.querySelector('.us-play-missing'), null, 'con l’altra persona dentro, nessun avviso');

  page.presence(false);
  page.clock.advance(250); await flush();
  assert.equal(page.abandons(), 0, 'play_us_abandon NON parte al primo tick dopo l’uscita');
  assert.equal(page.document.querySelector('.us-play-missing'), null, 'sotto i 6 s nessun avviso');

  page.clock.advance(10000); await flush();
  const missing = page.document.querySelector('.us-play-missing');
  assert.ok(missing, 'dopo 10 s l’avviso c’è');
  assert.match(missing.textContent, /Bea non è più nell’app… aspettiamo ancora 50 s/);
  assert.equal(page.abandons(), 0);

  page.clock.advance(45000); await flush();
  assert.equal(page.abandons(), 0, 'a 55 s si aspetta ancora');
  page.clock.advance(6000); await flush();
  assert.equal(page.abandons(), 1, 'a 60 s dall’uscita la partita si chiude, una volta sola');
});

test('D1 rientro: se l’altra persona torna prima dei 60 s, l’avviso sparisce e la partita resta', async () => {
  const page = await playUsPage();
  page.presence(true);
  page.clock.advance(90000); await flush();
  page.presence(false);
  page.clock.advance(20000); await flush();
  assert.ok(page.document.querySelector('.us-play-missing'));
  page.presence(true);
  page.clock.advance(250); await flush();
  assert.equal(page.document.querySelector('.us-play-missing'), null);
  page.clock.advance(120000); await flush();
  assert.equal(page.abandons(), 0);
});

test('D1 Tappa 5: il dito alzato mentre getUserMedia aspetta non avvia MediaRecorder e ferma le tracce', async () => {
  const asks = [];
  const recorders = [];
  class MediaRecorder {
    constructor(stream) { this.stream = stream; recorders.push(this); }
    static isTypeSupported() { return true; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.onstop?.(); }
  }
  const getUserMedia = () => new Promise((resolve) => asks.push(resolve));
  const stream = () => { const track = { stops: 0, stop() { this.stops += 1; } }; return { track, getTracks: () => [track] }; };
  const page = await playUsPage({ step: 5, media: { getUserMedia, MediaRecorder } });
  const mic = page.document.querySelector('[data-play-mic]');
  assert.ok(mic, 'la Tappa 5 è disegnata');

  // Controllo del banco: col dito giù il microfono registra davvero, e alzato presto si ferma.
  fire(mic, 'pointerdown'); await flush();
  const held = stream();
  asks[0](held); await flush();
  assert.equal(recorders.length, 1, 'col dito giù la registrazione parte');
  assert.equal(recorders[0].state, 'recording');
  fire(mic, 'pointerup'); await flush();
  assert.equal(held.track.stops, 1, 'alzato prima di 0,9 s: registrazione buttata e traccia ferma');
  asks.length = 0; recorders.length = 0;

  // Premi, il permesso del microfono tarda, alzi il dito: poi il microfono arriva.
  fire(mic, 'pointerdown'); await flush();
  assert.equal(asks.length, 1, 'il microfono è stato chiesto');
  fire(mic, 'pointerup'); await flush();
  const first = stream();
  asks[0](first); await flush();
  assert.equal(recorders.length, 0, 'nessun MediaRecorder dopo il dito alzato');
  assert.equal(first.track.stops, 1, 'la traccia del microfono è fermata');
  assert.equal(mic.classList.contains('is-rec'), false);

  // Premi di nuovo e riduci Play Us mentre il microfono si apre: niente registrazione.
  fire(mic, 'pointerdown'); await flush();
  assert.equal(asks.length, 2, 'un secondo tocco richiede il microfono');
  page.api.close(); await flush();
  const second = stream();
  asks[1](second); await flush();
  assert.equal(recorders.length, 0, 'nessun MediaRecorder dopo aver ridotto Play Us');
  assert.equal(second.track.stops, 1);
});
