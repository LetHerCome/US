// Il pizzico nel calendario di Noi (1.7.0, tavola 3kGWj1mkGVp9LCfQ8YQ6fZ):
// two real fingers (CDP) on the month of the app with the fake Supabase.
// Closing: the Anno, twelve small months with the Ricordi days, the dots of
// the commitments and today ringed. A month opens it again; opening on a day
// opens its week (the lavagna, closed by Back). Ctrl − / Ctrl + and leaving Noi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, pageFor } = require('./helpers/countdown-browser');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pinchGesture(cdp, { x, y, from, to, steps = 8, stepMs = 16 }) {
  const points = (d) => [{ x: x - d / 2, y, id: 0 }, { x: x + d / 2, y, id: 1 }];
  let clock = Date.now() / 1000;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from), timestamp: clock });
  for (let i = 1; i <= steps; i += 1) {
    clock += stepMs / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(from + ((to - from) * i) / steps), timestamp: clock });
  }
  clock += 0.01;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: clock });
  await wait(500);
}

const view = (page) => page.evaluate(() => {
  const content = document.getElementById('usNoiV2Content');
  const year = content.querySelector('.us-noi-v2-year');
  const romeToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  const [, m, d] = romeToday.split('-').map(Number);
  const cardNow = year?.querySelectorAll('.us-noi-v2-mini')[m - 1];
  const cell = (day) => [...(cardNow?.querySelectorAll('.us-noi-v2-mini-day') || [])].find((i) => Number(i.textContent) === day);
  const later = new Date(Date.now() + 12 * 86400000);
  const sameMonth = later.getMonth() === m - 1;
  return {
    mode: document.getElementById('usNoiV2').dataset.mode,
    label: document.getElementById('usNoiV2Month').textContent.trim(),
    months: year ? year.querySelectorAll('.us-noi-v2-mini').length : 0,
    today: cell(d)?.className || '',
    eventDay: sameMonth ? cell(later.getDate())?.className || '' : 'other-month',
    calendar: Boolean(content.querySelector('.us-noi-v2-calendar')),
    detailHidden: document.getElementById('usNoiV2Detail')?.hidden,
    todayButton: !document.getElementById('usNoiV2Today').hidden,
    prevLabel: document.getElementById('usNoiV2Prev').getAttribute('aria-label'),
    week: !document.getElementById('usNoiV2WeekBack').hidden,
    layer: history.state?.kind === 'layer' ? history.state.layer : null,
    transform: (content.querySelector('.us-noi-v2-calendar,.us-noi-v2-year')?.style.transform) || ''
  };
});

test('pizzico in Noi: Mese → Anno → Mese, e allargando su un giorno la sua settimana', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => { try { window.UsIntro?.close?.(); } catch (_) {} window.go('bond', { nav: true }); });
    await page.waitForSelector('#usNoiV2Content .us-noi-v2-calendar .us-noi-v2-day', { timeout: 8000 });
    await wait(900);
    const thisYear = await page.evaluate(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()).slice(0, 4));
    const grid = await page.evaluate(() => {
      const r = document.querySelector('#usNoiV2Content .us-noi-v2-grid').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });
    const monthLabel = (await view(page)).label;

    // A small pinch changes nothing.
    await pinchGesture(cdp, { ...grid, from: 200, to: 190 });
    let now = await view(page);
    assert.deepEqual({ mode: now.mode, transform: now.transform }, { mode: 'calendar', transform: '' });

    // Closing the fingers: the Anno.
    await pinchGesture(cdp, { ...grid, from: 240, to: 110 });
    await page.waitForFunction(() => document.querySelector('#usNoiV2Content .us-noi-v2-year[aria-busy]') === null
      && document.querySelector('#usNoiV2Content .us-noi-v2-mini-day.is-memory'), null, { timeout: 5000 });
    now = await view(page);
    assert.equal(now.mode, 'year');
    assert.equal(now.label, thisYear, 'in alto solo l\'anno');
    assert.equal(now.months, 12, 'dodici mesi piccoli');
    assert.match(now.today, /is-today/, 'oggi ha il cerchio');
    assert.match(now.today, /is-memory/, 'il giorno del Ricordo è pieno');
    if (now.eventDay !== 'other-month') assert.match(now.eventDay, /is-busy/, 'l\'evento ha il puntino');
    assert.equal(now.detailHidden, true);
    assert.equal(now.prevLabel, 'Anno precedente');
    assert.equal(now.todayButton, false);

    // The arrows move a year; «Torna a oggi» comes back.
    await page.click('#usNoiV2Prev');
    await wait(400);
    now = await view(page);
    assert.equal(now.label, String(Number(thisYear) - 1));
    assert.equal(now.todayButton, true);
    await page.click('#usNoiV2Today');
    await wait(400);
    assert.equal((await view(page)).label, thisYear);

    // A tap on a month opens it.
    await page.evaluate(() => {
      const m = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()).slice(5, 7)) - 1;
      document.querySelectorAll('#usNoiV2Content .us-noi-v2-mini')[m].click();
    });
    await page.waitForSelector('#usNoiV2Content .us-noi-v2-calendar .us-noi-v2-day', { timeout: 5000 });
    await wait(400);
    now = await view(page);
    assert.deepEqual({ mode: now.mode, label: now.label, detailHidden: now.detailHidden }, { mode: 'calendar', label: monthLabel, detailHidden: false }, 'il mese di nuovo');

    // Spreading on a day: its week, and Back closes it.
    const day = await page.evaluate(() => {
      const el = [...document.querySelectorAll('#usNoiV2Content .us-noi-v2-day[data-noi-day]')][10];
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), iso: el.dataset.noiDay };
    });
    await pinchGesture(cdp, { x: day.x, y: day.y, from: 60, to: 220 });
    await page.waitForFunction(() => !document.getElementById('usNoiV2WeekBack').hidden, null, { timeout: 4000 });
    await wait(500);
    now = await view(page);
    assert.equal(now.mode, 'week');
    assert.equal(await page.evaluate(() => window.USNoiV2.getSelectedDate()), day.iso, 'la settimana del giorno sotto le dita');
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.getElementById('usNoiV2WeekBack').hidden, null, { timeout: 4000 });
    assert.equal((await view(page)).mode, 'calendar');

    // Ctrl − and Ctrl +.
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Control+Minus');
    await wait(400);
    assert.equal((await view(page)).mode, 'year', 'Ctrl − = l\'anno');
    await page.keyboard.press('Control+Equal');
    await wait(500);
    now = await view(page);
    assert.deepEqual({ mode: now.mode, label: now.label }, { mode: 'calendar', label: monthLabel }, 'Ctrl + = il mese');

    // The hidden button, and leaving Noi brings the month back.
    await page.evaluate(() => document.getElementById('usNoiV2YearToggle').click());
    await wait(300);
    assert.equal((await view(page)).mode, 'year');
    await page.evaluate(() => window.go('moments', { nav: true }));
    await wait(600);
    await page.evaluate(() => window.go('bond', { nav: true }));
    await wait(900);
    assert.equal((await view(page)).mode, 'calendar', 'uscendo da Noi torna il mese');

    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await h.close();
  }
});
