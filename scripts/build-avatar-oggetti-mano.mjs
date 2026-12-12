// The two wardrobe items drawn by hand instead of traced from the tavola (12/12/2026, founder:
// the «100» band and the party hat were «terribili»). Same ids, so what people own stays theirs:
//   cento → a laurel wreath (100 days in US), festa → a hairband with two hearts on springs
//   (the first year in US).
// Flat layers on the reference dome (top 22, half-width 70 at y 80), as the traced ones.
//   node scripts/build-avatar-oggetti-mano.mjs   rewrites the two entries of avatar-oggetti.js
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../avatar-oggetti.js', import.meta.url));
const f = (n) => (Math.round(n * 10) / 10).toString();
const P = (x, y) => `${f(x)} ${f(y)}`;
const rot = (x, y, cx, cy, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
const K = 0.5523;
const ell = (cx, cy, rx, ry, deg = 0) => {
  const q = (x, y) => P(...rot(x, y, cx, cy, deg));
  return `M${q(cx - rx, cy)}C${q(cx - rx, cy - ry * K)} ${q(cx - rx * K, cy - ry)} ${q(cx, cy - ry)}C${q(cx + rx * K, cy - ry)} ${q(cx + rx, cy - ry * K)} ${q(cx + rx, cy)}C${q(cx + rx, cy + ry * K)} ${q(cx + rx * K, cy + ry)} ${q(cx, cy + ry)}C${q(cx - rx * K, cy + ry)} ${q(cx - rx, cy + ry * K)} ${q(cx - rx, cy)}Z`;
};
const heart = (x, y, s, deg = 0) => { const q = (a, b) => P(...rot(a, b, x, y, deg));
  return `M${q(x, y + 10 * s)}C${q(x - 14 * s, y + 1 * s)} ${q(x - 11 * s, y - 12 * s)} ${q(x, y - 5.5 * s)}C${q(x + 11 * s, y - 12 * s)} ${q(x + 14 * s, y + 1 * s)} ${q(x, y + 10 * s)}Z`; };
// a leaf from its stem (x, y) pointing at deg; lo, hi: how far its two edges bulge (a half leaf: lo > 0)
const leaf = (x, y, len, deg, lo, hi) => { const q = (a, b) => P(...rot(a, b, x, y, deg));
  return `M${q(x, y)}Q${q(x + len * 0.45, y + lo)} ${q(x + len, y)}Q${q(x + len * 0.45, y + hi)} ${q(x, y)}Z`; };
// a ribbon of a given width along a list of points (dense points make it smooth)
const ribbon = (pts, w) => { const L = [], R = [];
  pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    L.push([p[0] - dy / n * w / 2, p[1] + dx / n * w / 2]); R.push([p[0] + dy / n * w / 2, p[1] - dx / n * w / 2]); });
  return 'M' + L.map((p) => P(...p)).join('L') + 'L' + R.reverse().map((p) => P(...p)).join('L') + 'Z'; };
const curve = (fn, n = 40) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
// the arc a hairband follows over the dome, seen from the front
const arc = (t, lift = 0) => { const a = Math.PI * (1 - t); return [100 + 68 * Math.cos(a), 86 - (50 + lift) * Math.sin(a)]; };
const item = (layers) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const l of layers) { const nums = l.d.match(/-?\d+\.?\d*/g).map(Number); for (let i = 0; i + 1 < nums.length; i += 2) { x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]); } }
  const b = [x0, y0, x1, y1].map((v) => Math.round(v * 10) / 10);
  return { kind: 'head', layers, top: b[1], base: [Math.round((b[0] + b[2]) * 5) / 10, b[3]], box: b };
};
const GOLD = '#EFBC48', GOLD_D = '#D99F3D', GOLD_L = '#F9DE94';

// ---- cento: two laurel branches that meet above the forehead -------------------------------
function alloro() {
  const whole = [], lower = [], light = [];
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
    const t = side < 0 ? 0.06 + i * 0.062 : 0.94 - i * 0.062, [x, y] = arc(t, 2), [x2, y2] = arc(t - side * 0.03, 2);
    const dir = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI, len = 19 - i * 0.7;
    for (const [off, k] of [[-30, 1], [26, 0.92]]) {
      const deg = dir - off * side;
      whole.push(leaf(x, y, len * k, deg, -5.6, 5.6));
      lower.push(leaf(x, y, len * k, deg, 1.2, 5.6));
      light.push(leaf(x + 1.5, y - 0.6, len * k * 0.55, deg - 6, -1.5, 1.5));
    }
  }
  const stem = ribbon(curve((t) => arc(0.05 + t * 0.9, 2)), 3.2);
  return item([{ d: whole.join(''), fill: GOLD }, { d: lower.join(''), fill: GOLD_D }, { d: stem, fill: GOLD_D }, { d: light.join(''), fill: GOLD_L }]);
}

// ---- festa: a hairband with two hearts on springs (band and hearts in the person's colour) ----
function antenne() {
  const band = ribbon(curve((t) => arc(0.03 + t * 0.94)), 9);
  const under = ribbon(curve((t) => { const [x, y] = arc(0.03 + t * 0.94); return [x, y + 2.6]; }), 3.6);
  const spring = (x0, y0, x1, y1) => ribbon(curve((t) => {
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, n = Math.hypot(x1 - x0, y1 - y0), w = t < 0.06 || t > 0.94 ? 0 : Math.sin(t * Math.PI * 7) * 4.2;
    return [x - (y1 - y0) / n * w, y + (x1 - x0) / n * w];
  }, 70), 2.3);
  const [ax, ay] = arc(0.34), [bx, by] = arc(0.66);
  const h = [[ax - 9, ay - 37, -12], [bx + 9, by - 37, 12]];
  return item([
    { d: band, fill: '#F6958F', tone: 0 }, { d: under, fill: '#DA7672', tone: -11 },
    { d: spring(ax, ay - 3, h[0][0], h[0][1] + 9) + spring(bx, by - 3, h[1][0], h[1][1] + 9), fill: '#C0BAB8' },
    { d: h.map(([x, y, a]) => heart(x, y, 1.25, a)).join(''), fill: '#F6958F', tone: 0 },
    // the shaded lower right of each heart: the ring between the heart and a smaller one up-left of it
    { d: h.map(([x, y, a]) => heart(x, y, 1.25, a) + heart(x - 1.6, y - 1.6, 1.12, a)).join(''), fill: '#DA7672', tone: -11, rule: 'evenodd' },
    { d: h.map(([x, y, a]) => ell(x - 6, y - 4.2, 3, 1.9, -35 + a)).join(''), fill: '#FDBFBE', tone: 12 },
  ]);
}

const src = readFileSync(FILE, 'utf8');
const m = src.match(/const data = (\{.*?\});\n/s);
if (!m) throw new Error('avatar-oggetti.js: data non trovati');
const data = JSON.parse(m[1]);
data.cento = alloro();
data.festa = antenne();
writeFileSync(FILE, src.replace(m[1], () => JSON.stringify(data)));
console.log(`cento box ${data.cento.box.join(',')} · festa box ${data.festa.box.join(',')}`);
