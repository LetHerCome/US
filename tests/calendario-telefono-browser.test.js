// Noi: gli impegni dal calendario del telefono (founder, 07/12/2026) in the
// real app with the fake Supabase. In the app (a fake UsPhoneCalendar plugin)
// the first sheet appears once when Noi opens, «Collega il calendario» asks
// the permission and opens the settings with the calendars; «Solo Impegnato»
// sends no title; the partner's commitments appear in the day, lighter, with
// «dal calendario di Beatrice». In the browser there is no button and no
// sheet, but the partner's commitments are still shown. Both lights.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { start, pageFor } = require('./helpers/countdown-browser');

async function noi(h, { native, ios = false }) {
  const { page, ctx, errors } = await pageFor(h, { width: 390, height: 844 });
  if (ios) await page.evaluate(() => { window.UsPlatform = { ...window.UsPlatform, platformName: 'ios', asksPlainly: true }; });
  await page.evaluate((withPlugin) => {
    const qa = window.__QA;
    const at = (hour) => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
    qa.replaced = [];
    qa.cleared = 0;
    qa.rpc.phone_calendar_between = async () => ({ data: [
      { user_id: 'b1', event_key: 'b-1', title: null, is_all_day: false, starts_at: at(9), ends_at: at(18), start_date: null, end_date: null },
      { user_id: 'f1', event_key: 'f-1', title: 'Palestra', is_all_day: false, starts_at: at(19), ends_at: at(20), start_date: null, end_date: null }
    ], error: null });
    qa.rpc.phone_calendar_replace = async (args) => { qa.replaced.push(structuredClone(args.p_events)); return { data: args.p_events.length, error: null }; };
    qa.rpc.phone_calendar_clear = async () => { qa.cleared += 1; return { data: 1, error: null }; };
    if (withPlugin) {
      const plugin = {
        status: async () => ({ access: qa.granted ? 'granted' : 'prompt' }),
        requestAccess: async () => { qa.granted = true; return { access: 'granted' }; },
        listCalendars: async () => ({ calendars: [
          { id: '3', name: 'Lavoro', accountType: 'com.google', color: '#3366ff', primary: true },
          { id: '4', name: 'Compleanni', accountType: 'com.google', color: '#22aa66', primary: false }
        ] }),
        events: async () => ({ events: [{ id: '11:1', calendarId: '3', title: 'Riunione', allDay: false, start: Date.now() + 3600000, end: Date.now() + 7200000 }] }),
        openEvent: async () => ({ opened: true })
      };
      window.UsPlatform = { ...window.UsPlatform, isNative: true, isPluginAvailable: (name) => name === 'UsPhoneCalendar', getNativePlugin: (name) => (name === 'UsPhoneCalendar' ? plugin : null) };
    }
    // Notte first (the headless phone is light by default); Giorno later.
    window.UsAspetto?.set?.('notte');
    try { window.UsIntro?.close?.(); } catch (_) {}
    window.go('bond', { nav: true });
  }, native);
  await page.waitForFunction(() => document.querySelector('#usNoiV2Content .us-noi-v2-calendar'), null, { timeout: 8000 });
  return { page, ctx, errors };
}

const shot = (page, name) => page.screenshot({ path: path.join(os.tmpdir(), `us-calendario-telefono-${name}.png`) });

test('app: the first sheet, the permission, the calendars, «Solo Impegnato» without the title', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await noi(h, { native: true });
    await page.waitForFunction(() => document.getElementById('usPhoneCalIntro')?.classList.contains('open'), null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => document.getElementById('usNoiV2PhoneCal').hidden), false, 'the button is there in the app');
    const intro = await page.evaluate(() => document.getElementById('usPhoneCalIntro').innerText);
    assert.match(intro, /Porta i tuoi impegni in Noi/);
    assert.match(intro, /Così Beatrice vede quando sei al lavoro o in palestra/);
    assert.match(intro, /Solo i prossimi 60 giorni/);
    await page.waitForTimeout(400);
    await shot(page, 'intro-notte');

    await page.evaluate(() => document.querySelector('[data-phone-cal-intro="connect"]').click());
    await page.waitForFunction(() => document.getElementById('usPhoneCalSheet')?.classList.contains('open'), null, { timeout: 5000 });
    const rows = await page.evaluate(() => [...document.querySelectorAll('#usPhoneCalBody [data-phone-cal-calendar]')].map((i) => ({ id: i.value, checked: i.checked, label: i.closest('label').innerText })));
    assert.deepEqual(rows.map((r) => [r.id, r.checked]), [['3', true], ['4', false]], 'the primary calendar is ticked');
    assert.match(rows[0].label, /Lavoro\s+Google/);
    const sheet = await page.evaluate(() => document.getElementById('usPhoneCalSheet').innerText);
    assert.match(sheet, /Cosa vede Beatrice/i);
    assert.match(sheet, /Titolo e orario/);
    assert.match(sheet, /Aggiornato ogni volta che apri US/);
    assert.match(sheet, /Scollega il calendario/);
    // Every control is a real label of at least 44px.
    const small = await page.evaluate(() => [...document.querySelectorAll('#usPhoneCalSheet label, #usPhoneCalSheet button')].filter((el) => el.offsetParent && el.getBoundingClientRect().height < 44).map((el) => el.outerHTML.slice(0, 80)));
    assert.deepEqual(small, []);
    await page.waitForTimeout(400);
    await shot(page, 'impostazioni-notte');

    await page.evaluate(() => { const r = document.querySelector('#usPhoneCalBody input[value="busy"]'); r.click(); });
    await page.evaluate(() => document.querySelector('#usPhoneCalSheet [data-phone-cal-close].us-cal-sheet-close').click());
    await page.waitForFunction(() => window.__QA.replaced.length > 0, null, { timeout: 5000 });
    const sent = await page.evaluate(() => window.__QA.replaced.at(-1));
    assert.equal(sent.length, 1);
    assert.equal(sent[0].title, null, '«Solo Impegnato»: no title');
    assert.ok(!JSON.stringify(sent).includes('Riunione'));

    // In the calendar: today has the phone commitments, lighter, with their line.
    await page.evaluate(() => window.USNoiV2.refresh());
    await page.waitForFunction(() => document.querySelector('#usNoiV2Content .us-noi-v2-bar.is-phone'), null, { timeout: 6000 });
    await page.evaluate(() => document.querySelector('#usNoiV2Content .us-noi-v2-day.is-today').click());
    await page.waitForFunction(() => document.getElementById('usNoiDay')?.classList.contains('open'), null, { timeout: 4000 });
    const day = await page.evaluate(() => [...document.querySelectorAll('#usNoiDay .us-noi-v2-item.is-phone')].map((b) => ({ text: b.innerText.replace(/\s+/g, ' '), own: b.dataset.own })));
    assert.equal(day.length, 2, JSON.stringify(day));
    assert.match(day[0].text, /Impegno/);
    assert.match(day[0].text, /dal calendario di Beatrice/);
    assert.equal(day[0].own, '0');
    assert.match(day[1].text, /Palestra/);
    assert.match(day[1].text, /dal tuo calendario/);
    await page.waitForTimeout(400);
    await shot(page, 'giorno-notte');

    // Giorno: the same surfaces on paper.
    await page.evaluate(() => window.UsAspetto.set('giorno'));
    await page.waitForTimeout(300);
    await shot(page, 'giorno-giorno');
    const surfaces = await page.evaluate(() => getComputedStyle(document.querySelector('#usNoiDay .us-noi-v2-item.is-phone')).color);
    assert.notEqual(surfaces, 'rgb(255, 255, 255)', 'ink on paper, not white');
    await page.evaluate(() => { window.USNoiV2.closeDay(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('usNoiV2PhoneCal').click());
    await page.waitForFunction(() => document.getElementById('usPhoneCalSheet')?.classList.contains('open'), null, { timeout: 5000 });
    await page.waitForTimeout(400);
    await shot(page, 'impostazioni-giorno');

    // «Scollega il calendario» asks first (scorri per scollegare, 09/12/2026),
    // then deletes what was sent. Cancel keeps everything.
    await page.evaluate(() => document.querySelector('[data-phone-cal-unlink]').click());
    await page.waitForSelector('.us-confirm.open .us-confirm-slide-thumb', { timeout: 4000 });
    assert.equal(await page.locator('.us-confirm-slide-label').textContent(), 'Scorri per scollegare');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.__QA.cleared || 0), 0, 'cancel keeps the calendar');
    await page.evaluate(() => document.querySelector('[data-phone-cal-unlink]').click());
    await page.waitForSelector('.us-confirm.open .us-confirm-slide-thumb', { timeout: 4000 });
    await page.waitForTimeout(450);
    await page.locator('.us-confirm.open .us-confirm-slide-thumb').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__QA.cleared > 0, null, { timeout: 4000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

test('browser: no button, no first sheet, but the partner\'s commitments are shown', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await noi(h, { native: false });
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.getElementById('usNoiV2PhoneCal').hidden), true);
    assert.equal(await page.evaluate(() => document.getElementById('usPhoneCalIntro').classList.contains('open')), false);
    await page.waitForFunction(() => document.querySelector('#usNoiV2Content .us-noi-v2-bar.is-phone'), null, { timeout: 6000 });
    await page.evaluate(() => document.querySelector('#usNoiV2Content .us-noi-v2-day.is-today').click());
    await page.waitForFunction(() => document.getElementById('usNoiDay')?.classList.contains('open'), null, { timeout: 4000 });
    assert.match(await page.evaluate(() => document.getElementById('usNoiDay').innerText), /dal calendario di Beatrice/);
    assert.equal(await page.evaluate(() => window.__QA.replaced.length), 0, 'the browser never sends');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});

// App Review 5.1.1(iv), 23/12/2026: on iPhone no sheet with «Non ora» before the system's question.
test('iPhone: no first sheet; the button in Noi opens the settings, whose switch asks', async (t) => {
  const h = await start();
  if (!h) return t.skip('Playwright unavailable');
  try {
    const { page, ctx, errors } = await noi(h, { native: true, ios: true });
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.getElementById('usPhoneCalIntro').classList.contains('open')), false);
    await page.click('#usNoiV2PhoneCal');
    await page.waitForFunction(() => document.getElementById('usPhoneCalSheet').classList.contains('open'));
    assert.equal(await page.evaluate(() => Boolean(window.__QA.granted)), false);
    await page.evaluate(() => document.querySelector('[data-phone-cal-import]').click());
    await page.waitForFunction(() => window.__QA.granted === true);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally { await h.close(); }
});
