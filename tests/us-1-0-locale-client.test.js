'use strict';
// US 1.0 language on the server: the phone tells set_my_locale, and English
// readers ask for the computed English columns with a plain Italian read as the
// fallback. 1.7.1: at every launch (once per person and language within it),
// and the first question waits for it on a phone that never sent this language.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const between = (start, end) => {
  const from = app.indexOf(start);
  assert.notEqual(from, -1, start);
  const to = app.indexOf(end, from);
  assert.notEqual(to, -1, end);
  return app.slice(from, to);
};
const END = ':row)}:result;';
const fnSource = between('let usContentLocaleSync=null;', END) + END;

function load({ locale, rpc, store = new Map(), current }) {
  const window = { UsI18n: locale ? { locale } : undefined, usProfile: current };
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  const sb = { rpc };
  return new Function('window', 'localStorage', 'sb', `${fnSource}; return {usSyncContentLocale, usContentLocaleReady, usReadLocalized, usLocalizedTitles};`)(window, localStorage, sb);
}

test('set_my_locale: once per launch for each person and language, again at the next launch, never marked on failure', async () => {
  const calls = [];
  const store = new Map();
  const profile = { id: 'p1' };
  let fail = true;
  const rpc = async (name, args) => { calls.push([name, args]); return fail ? { error: { code: 'PGRST202' } } : { error: null }; };
  let api = load({ locale: 'en', rpc, store, current: profile });
  await api.usSyncContentLocale(profile);
  await api.usSyncContentLocale(profile);
  assert.deepEqual(calls, [['set_my_locale', { p_locale: 'en' }]], 'once in a launch');
  assert.equal(store.size, 0, 'a database without the function is not marked');
  fail = false;
  api = load({ locale: 'en', rpc, store, current: profile });
  await api.usSyncContentLocale(profile);
  assert.equal(calls.length, 2, 'the next launch sends it again');
  assert.equal(store.get('us:lang:v1:synced:p1'), 'en');
  // Another phone of the same person may have changed it: every launch tells it again.
  api = load({ locale: 'en', rpc, store, current: profile });
  await api.usSyncContentLocale(profile);
  assert.equal(calls.length, 3);
  api = load({ locale: 'it', rpc, store, current: profile });
  await api.usSyncContentLocale(profile);
  assert.deepEqual(calls.at(-1), ['set_my_locale', { p_locale: 'it' }]);
  assert.equal(load({ locale: undefined, rpc, store, current: profile }).usSyncContentLocale(profile), null);
  assert.equal(calls.length, 4);
});

test('the first question waits for the language on a phone that never sent it, not on the others', async () => {
  const profile = { id: 'p2' };
  const store = new Map();
  let release;
  const rpc = () => new Promise((resolve) => { release = () => resolve({ error: null }); });
  let api = load({ locale: 'en', rpc, store, current: profile });
  let ready = false;
  const waiting = api.usContentLocaleReady().then(() => { ready = true; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(ready, false, 'a new phone waits for set_my_locale');
  release();
  await waiting;
  assert.equal(ready, true);
  // Already sent from this phone: the question does not wait (the call still goes).
  api = load({ locale: 'en', rpc, store, current: profile });
  let quick = false;
  await Promise.race([api.usContentLocaleReady().then(() => { quick = true; }), new Promise((r) => setTimeout(r, 20))]);
  assert.equal(quick, true);
  // Signed out: nothing to wait for.
  await load({ locale: 'en', rpc, store, current: null }).usContentLocaleReady();
  // In the app: sent at launch, awaited before the question of Oggi and of the invite screen.
  assert.match(app, /\n    usSyncContentLocale\(profile\);\n/);
  assert.doesNotMatch(app, /usRunWhenIdle\(\(\)=>usSyncContentLocale/);
  assert.match(app, /await usContentLocaleReady\(\);\n    const result=await sb\.rpc\('get_or_create_daily_question'\);/);
  assert.match(app, /question:async\(\)=>\{await usContentLocaleReady\(\);return usWithDeadline\(sb\.rpc\('get_or_create_daily_question'\),5000\);\}/);
});

test('English readers get the localized column, with the Italian read as fallback', async () => {
  const asked = [];
  const query = (fail) => async (columns) => { asked.push(columns); return fail && columns.includes('localized') ? { error: { code: '42703' } } : { data: [columns], error: null }; };
  const it = load({ locale: 'it', rpc: async () => ({}) });
  assert.deepEqual((await it.usReadLocalized(query(false), 'id,title', 'title_localized')).data, ['id,title']);
  const en = load({ locale: 'en', rpc: async () => ({}) });
  assert.deepEqual((await en.usReadLocalized(query(false), 'id,title', 'title_localized')).data, ['id,title,title_localized']);
  assert.deepEqual((await en.usReadLocalized(query(true), 'id,title', 'title_localized')).data, ['id,title']);
  assert.deepEqual(asked, ['id,title', 'id,title,title_localized', 'id,title,title_localized', 'id,title']);
});

test('mission titles use the English title when the server sends one', () => {
  const { usLocalizedTitles } = load({ locale: 'en', rpc: async () => ({}) });
  assert.deepEqual(usLocalizedTitles({ data: [{ id: 1, title: 'Cena', title_localized: 'Dinner' }, { id: 2, title: 'Gita' }], error: null }).data,
    [{ id: 1, title: 'Dinner', title_localized: 'Dinner' }, { id: 2, title: 'Gita' }]);
  const failed = { data: null, error: { code: 'x' } };
  assert.equal(usLocalizedTitles(failed), failed);
  assert.equal((app.match(/\.then\(usLocalizedTitles\)/g) || []).length, 1, 'Sintonia history (the weekly board left with the missions, 03/11/2026)');
});
