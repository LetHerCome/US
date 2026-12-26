/* La scia del sito vetrina (tavola approvata il 02/12/2026): moving the mouse,
   or tapping on a phone, brings out our characters one after another. They
   never appear behind or next to the logo, the title or the buttons, the
   newest is sharp and on top, the older ones soften and then fade away. */
(function () {
  'use strict';
  // On an iPhone the full button is the iPhone one (sito.css).
  if (/iPhone|iPod/.test(navigator.userAgent)) document.documentElement.classList.add('ios');
  const hero = document.getElementById('hero');
  if (!hero) return;
  const slots = [...hero.querySelectorAll('.tr')];
  const keep = [...hero.querySelectorAll('[data-keep]')];
  const hint = hero.querySelector('.hint');
  if (!slots.length) return;

  const coarse = matchMedia('(pointer: coarse)').matches;
  const phone = () => hero.clientWidth < 720;
  const state = slots.map(() => ({ on: false, k: 0, seq: 0, timer: 0 }));
  let next = 0;
  let seq = 0;
  let last = null;
  let moved = false;

  if (coarse && hint) hint.textContent = hint.dataset.touch;

  // Half a character of margin around the words with the mouse; on a phone a
  // tap right next to them is ignored, so the screen keeps some room to play.
  function blocked(x, y, touch) {
    const size = slots[0].offsetWidth || 220;
    const mx = touch ? 24 : size * 0.45;
    const my = touch ? 24 : size * 0.36;
    return keep.some((el) => {
      const b = el.getBoundingClientRect();
      return x > b.left - mx && x < b.right + mx && y > b.top - my && y < b.bottom + my;
    });
  }

  function paint() {
    state.forEach((s, i) => {
      if (!s.on) return;
      const age = seq - s.seq;
      slots[i].style.setProperty('--b', `${age > 4 ? Math.min((age - 4) * 1.6, 8) : 0}px`);
    });
  }

  function spawn(x, y, opts) {
    const i = next;
    const el = slots[i];
    const s = state[i];
    next = (next + 1) % slots.length;
    seq += 1;
    s.k += 1;
    s.seq = seq;
    s.on = true;
    const r = opts && opts.r !== undefined ? opts.r : Math.round(Math.random() * 30 - 15);
    const sc = opts && opts.s !== undefined ? opts.s : +(0.85 + Math.random() * 0.3).toFixed(2);
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.style.zIndex = String(seq);
    el.style.setProperty('--r', `${r}deg`);
    el.style.setProperty('--s', String(sc));
    el.classList.remove('on', 'a', 'b');
    void el.offsetWidth; // restart the pop
    el.classList.add('on', s.k % 2 ? 'a' : 'b');
    paint();
    clearTimeout(s.timer);
    if (!opts || !opts.stay) {
      const k = s.k;
      s.timer = setTimeout(() => {
        if (s.k !== k) return;
        s.on = false;
        el.classList.remove('on', 'a', 'b');
      }, coarse ? 2200 : 1600);
    }
  }

  function local(e) {
    const r = hero.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function after(touch) {
    if (moved || !hint) return;
    moved = true;
    hint.textContent = touch ? hint.dataset.afterTouch : hint.dataset.afterMouse;
  }

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || blocked(e.clientX, e.clientY, false)) return;
    const p = local(e);
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) <= 75) return;
    last = p;
    spawn(p[0], p[1]);
    after(false);
  });

  hero.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a')) return;
    const touch = e.pointerType !== 'mouse';
    if (blocked(e.clientX, e.clientY, touch)) return;
    const p = local(e);
    last = p;
    spawn(p[0], p[1]);
    after(touch);
  });

  // A few are already there when the page opens, away from the words.
  const w = hero.clientWidth;
  const h = hero.clientHeight;
  const start = phone()
    ? [[0.295, 0.735, -12, 1], [0.73, 0.2, 10, 0.9]]
    : [[0.117, 0.55, -10, 1], [0.883, 0.5, 8, 1.05], [0.234, 0.88, 6, 0.95], [0.773, 0.9, -8, 1]];
  const box = hero.getBoundingClientRect();
  start.forEach(([fx, fy, r, s]) => {
    const x = fx * w;
    const y = fy * h;
    if (!blocked(box.left + x, box.top + y, false)) spawn(x, y, { r, s, stay: true });
  });
})();
