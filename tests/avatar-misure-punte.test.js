// Patch 1.7.2 (tavola approvata il 18/12/2026, punto 7): the small avatars in three sizes, never
// below 32 px, the whole face inside the round frames, and rounded tips for the haircuts that had
// sharp locks (Corti, Ciuffo, Spettinati), with the same shape.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, pageFor } = require('./helpers/countdown-browser');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const A = require('../avatar.js');
const TRACED = require('../avatar-capelli.js');

// the outline of a path, walked: points every ~0.5 units
const walk = (d) => {
  const pts = [];
  let pen = null, start = null;
  const re = /([MLQZ])([^MLQZ]*)/g;
  let m;
  while ((m = re.exec(d))) {
    const n = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : [];
    if (m[1] === 'M') { pen = start = [n[0], n[1]]; pts.push(pen); }
    else if (m[1] === 'L') { pen = [n[0], n[1]]; pts.push(pen); }
    else if (m[1] === 'Q') { for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; pts.push([u * u * pen[0] + 2 * u * t * n[0] + t * t * n[2], u * u * pen[1] + 2 * u * t * n[1] + t * t * n[3]]); } pen = [n[2], n[3]]; }
    else pen = start;
  }
  return pts;
};
const box = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const frontIn = (svg, traced) => {
  // the hair front is the path drawn in the hair colour right after the face
  const ds = [...svg.matchAll(/<path d="(M[^"]+)"/g)].map((m) => m[1]);
  return ds;
};

test('the sizes: 32 in the pills, 44 at the top, 64 in the cards', () => {
  const P = read('personaggi.js');
  assert.match(P, /const AV_SIZE = Object\.freeze\(\{ pill: 32, isola: 36, top: 44, card: 64 \}\);/);
  assert.match(P, /put\(el, signedIn \? character\(role, \{ size: AV_SIZE\.top, react: true \}\) : ''\);/);
  assert.match(P, /character\(role, \{ size: AV \? AV_SIZE\.isola : 38, live: true,/);
  assert.match(P, /return Object\.freeze\(\{ AV_SIZE, /);
  assert.match(read('member-status.js'), /faceOf\(w\.UsPersonaggi\?\.AV_SIZE\?\.pill \|\| 32\)/);
  assert.match(read('lavagna.js'), /size:w\.UsPersonaggi\.AV_SIZE\?\.card\|\|64/);
  const css = read('struttura.css');
  assert.match(css, /\.us-me\{width:44px;height:44px;overflow:hidden\}/);
  assert.match(read('member-status.css'), /\.us-status-face\{[^}]*width:32px;height:32px;border-radius:50%;overflow:hidden/);
});

test('rounded tips: only the four haircuts, the same box, no new points, cached', () => {
  const hairs = ['corti', 'corti_lui', 'ciuffo', 'spettinati'];
  for (const id of hairs) {
    const g = id === 'corti' ? 'lei' : 'lui';
    const svg = A.svg({ face: A.FACES[g][0].id, hair: id, hairColor: 'castano', skin: 'latte' }, { size: 100, uid: 't' });
    assert.ok(!svg.includes(TRACED[id].front), `${id}: the traced front is replaced`);
    assert.ok(!svg.includes(TRACED[id].back), `${id}: the darker layer too`);
    // the rounded outline: inside the traced one's box (nothing grows), a tip shorter at most
    const o = box(walk(TRACED[id].front));
    const inside = (d) => { const b = box(walk(d)); return b[0] >= o[0] - 0.3 && b[1] >= o[1] - 0.3 && b[2] <= o[2] + 0.3 && b[3] <= o[3] + 0.3 && b.every((v, i) => Math.abs(v - o[i]) < 4); };
    assert.ok(frontIn(svg).some(inside), `${id}: an outline in the same place, no larger`);
    const again = A.svg({ face: A.FACES[g][0].id, hair: id, hairColor: 'castano', skin: 'latte' }, { size: 100, uid: 't' });
    assert.equal(again, svg, `${id}: the same drawing every time`);
  }
  // every other haircut is the traced one, untouched
  for (const id of Object.keys(TRACED).filter((k) => !hairs.includes(k))) {
    const g = A.HAIRS.lei.some((h) => h.id === id) ? 'lei' : 'lui';
    const svg = A.svg({ face: A.FACES[g][0].id, hair: id, hairColor: 'castano', skin: 'latte' }, { size: 100, uid: 't' });
    assert.ok(svg.includes(TRACED[id].front), `${id}: untouched`);
  }
  assert.match(read('avatar-vivo.js'), /const VERSION = 'v6';/, 'the live heads are built again with the new tips');
});

test('rounded tips: the points of the locks are no longer needles (the notches stay)', () => {
  // the points of the outline (turning the way the outline goes round) sharper than 120 degrees,
  // measured over 3 units on each side
  const needles = (d) => {
    const pts = walk(d);
    let area = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
    let count = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      let a = i, b = i, la = 0, lb = 0;
      while (la < 3 && a > 0) { la += Math.hypot(pts[a][0] - pts[a - 1][0], pts[a][1] - pts[a - 1][1]); a--; }
      while (lb < 3 && b < pts.length - 1) { lb += Math.hypot(pts[b + 1][0] - pts[b][0], pts[b + 1][1] - pts[b][1]); b++; }
      if (la < 3 || lb < 3) continue;
      const v1 = [p[0] - pts[a][0], p[1] - pts[a][1]], v2 = [pts[b][0] - p[0], pts[b][1] - p[1]];
      if ((v1[0] * v2[1] - v1[1] * v2[0]) * area <= 0) continue;
      const c = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
      if (Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI > 120) count++;
    }
    return count;
  };
  for (const id of ['corti_lui', 'ciuffo', 'spettinati']) {
    const svg = A.svg({ face: A.FACES.lui[0].id, hair: id, hairColor: 'castano', skin: 'latte' }, { size: 100, uid: 't' });
    const o = box(walk(TRACED[id].front));
    const d = frontIn(svg).find((x) => { const b = box(walk(x)); return b[0] >= o[0] - 0.3 && b[2] <= o[2] + 0.3 && b.every((v, i) => Math.abs(v - o[i]) < 4) && x !== TRACED[id].back; });
    const before = needles(TRACED[id].front), after = needles(d);
    assert.ok(before > 5, `${id}: the traced one has needle points (${before})`);
    assert.ok(after <= before / 2, `${id}: ${before} -> ${after}`);
  }
});

test('in the app: the faces fill their circles, chin inside; the pills are 32 px', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    await page.waitForTimeout(4000);
    const got = await page.evaluate(() => {
      const inCircle = (frame) => {
        const svg = frame.querySelector('svg.us-avatar'), f = frame.getBoundingClientRect(), r = svg.getBoundingClientRect();
        // the chin: the bottom of the face, at 0.964 of the drawing's box (personaggi.js AV_BOX)
        const chin = r.top + r.height * (184 - 22) / 168;
        return { w: Math.round(r.width), frame: Math.round(f.width), round: getComputedStyle(frame).borderRadius === '50%', clip: getComputedStyle(frame).overflow, chinInside: chin < f.bottom - 1 };
      };
      return {
        me: inCircle(document.querySelector('.top .us-me')),
        chip: inCircle(document.querySelector('#usOggiPartner [data-status-face]')),
        // the card breathes (a small scale): the size asked, not the one on screen
        daily: [...document.querySelectorAll('#usDailyRitual .us-daily-duo :is(.r-me,.r-you) > svg')].map((s) => getComputedStyle(s).width)
      };
    });
    assert.deepEqual(got.me, { w: 42, frame: 44, round: true, clip: 'hidden', chinInside: true });
    assert.deepEqual(got.chip, { w: 32, frame: 32, round: true, clip: 'hidden', chinInside: true });
    assert.deepEqual(got.daily, ['32px', '32px']);
    await page.evaluate(() => document.getElementById('usIsola')?.click());
    await page.waitForTimeout(1200);
    const isola = await page.evaluate(() => [...document.querySelectorAll('#usIsola .us-isola-window svg.us-avatar')].map((s) => {
      const r = s.getBoundingClientRect(), w = s.parentElement.getBoundingClientRect();
      return [Math.round(r.width), r.top >= w.top, r.top + r.height * (184 - 22) / 168 <= w.bottom];
    }));
    assert.ok(isola.length === 0 || isola.every(([w, top, chin]) => w === 36 && top && chin), JSON.stringify(isola));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
