// Widget 6 · Ricordi a pila, Pastello (founder, 02/11/2026, approved board):
// your photos of this day in a past year ("Un anno fa"), or else the newest,
// as a stack of prints that US draws while it is open. The widget adds the
// place, the day and how many photos; the tap opens Ricordi. Never a path or
// a URL in the snapshot: only which memory it is.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const PLUGIN = 'native-plugins/us-widget-bridge/android/src/main';
const JAVA = `${PLUGIN}/java/com/usapp/widget`;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const res = (file) => read(`${PLUGIN}/res/${file}`);

// widgets.js in a sandbox: only the pure pick is exercised here.
function loadWidgets() {
  const window = { addEventListener() {}, dispatchEvent() {}, UsPlatform: null };
  const context = vm.createContext({ window, document: { addEventListener() {} }, console, URL, Date, Promise, setTimeout, clearTimeout, TextEncoder, crypto: globalThis.crypto });
  vm.runInContext(read('widgets.js'), context);
  return window.UsWidgets;
}

const row = (id, date, extra = {}) => ({ id, date, path: `couple/${id}.webp`, place: '', caption: '', ...extra });

test('pick: the photos of this day a year ago, the oldest year first', () => {
  const { memoriesPick } = loadWidgets();
  const rows = [
    row('n1', '2026-10-30', { place: 'Casa' }),
    row('a1', '2025-10-12', { place: 'Lisbona' }), row('a2', '2025-10-12'), row('a3', '2025-10-12'), row('a4', '2025-10-12'),
    row('b1', '2024-10-12', { caption: 'Il primo viaggio' }),
    row('c1', '2025-10-11')
  ];
  const pick = memoriesPick(rows, '2026-10-12');
  assert.equal(pick.anniversary, true);
  assert.equal(pick.label, '2 anni fa');
  assert.equal(pick.date, '2024-10-12');
  assert.equal(pick.title, 'Il primo viaggio');
  assert.equal(pick.count, 1);
  assert.deepEqual(pick.rows.map((r) => r.id), ['b1']);
  const lastYear = memoriesPick(rows.filter((r) => r.id !== 'b1'), '2026-10-12');
  assert.equal(lastYear.label, 'Un anno fa');
  assert.equal(lastYear.title, 'Lisbona');
  assert.equal(lastYear.count, 4);
  assert.deepEqual(lastYear.rows.map((r) => r.id), ['a1', 'a2', 'a3']);
});

test('pick: otherwise the newest three; nothing without photos; never the future', () => {
  const { memoriesPick } = loadWidgets();
  const rows = [row('f', '2026-12-01'), row('n1', '2026-10-30', { caption: 'Cena' }), row('n2', '2026-10-30'), row('n3', '2026-10-01'), row('n4', '2026-09-01')];
  const pick = memoriesPick(rows, '2026-11-02');
  assert.equal(pick.anniversary, false);
  assert.equal(pick.label, 'I più recenti');
  assert.deepEqual(pick.rows.map((r) => r.id), ['n1', 'n2', 'n3']);
  assert.equal(pick.count, 2);
  assert.equal(pick.day, '2026-11-02');
  assert.equal(memoriesPick([], '2026-11-02'), null);
  assert.equal(memoriesPick([row('x', '2026-10-01', { path: '' })], '2026-11-02'), null);
  assert.equal(memoriesPick(rows, 'oggi'), null);
});

// I vostri preferiti (07/12/2026): with favourites the stack draws from them,
// one a day (the next ones behind it); without, as before.
test('pick: the favourites first, one a day; unknown or future ones are skipped; none, as before', () => {
  const { memoriesPick } = loadWidgets();
  const rows = [row('n1', '2026-10-30', { place: 'Casa' }), row('a1', '2025-10-12', { place: 'Lisbona' }), row('b1', '2024-08-01', { caption: 'Il mare' }), row('c1', '2024-05-01'), row('f', '2026-12-30')];
  const favs = ['b1', 'gone', 'c1', 'a1', 'f'];
  const day1 = memoriesPick(rows, '2026-10-12', favs);
  assert.equal(day1.label, 'I vostri preferiti');
  assert.equal(day1.anniversary, false, 'even on the day of «Un anno fa», the favourites');
  assert.equal(day1.rows.length, 3);
  assert.ok(day1.rows.every((r) => ['b1', 'c1', 'a1'].includes(r.id)), 'only the favourites that are memories of the past');
  const day2 = memoriesPick(rows, '2026-10-13', favs);
  assert.notEqual(day2.rows[0].id, day1.rows[0].id, 'another one the next day');
  assert.equal(memoriesPick(rows, '2026-10-12', favs).rows[0].id, day1.rows[0].id, 'the same one all day');
  const seen = new Set(['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => memoriesPick(rows, d, favs).rows[0].id));
  assert.equal(seen.size, 3, 'every favourite has its day');
  const top = day1.rows[0];
  assert.equal(day1.title, top.place || top.caption || '');
  assert.equal(day1.date, top.date);
  assert.equal(memoriesPick(rows, '2026-10-12', ['gone']).label, 'Un anno fa', 'no favourite left: as before');
  assert.equal(memoriesPick(rows, '2026-10-12').label, 'Un anno fa');
  const one = memoriesPick(rows, '2026-11-02', ['b1']);
  assert.equal([one.label, ...one.rows.map((r) => r.id)].join('|'), 'I vostri preferiti|b1');
  const app = read('app.js');
  const api = app.slice(app.indexOf('  async memories(){'), app.indexOf('  // Signed URLs for the stack'));
  assert.match(api, /sb\.from\('us_bacheca_pins'\)\.select\('source_id'\)\.eq\('source','moment'\)\.order\('created_at',\{ascending:true\}\)/);
  assert.match(api, /favorites:\(favs\?\.data\|\|\[\]\)/);
  assert.match(read('widgets.js'), /const pick = memoriesPick\(data\.rows, data\.today, data\.favorites\);/);
  assert.match(read('i18n-en.js'), /'I vostri preferiti': 'Your favourites'/);
});

test('sync: drawn in the WebView, two pictures to native, Ricordi changes redraw it', () => {
  const widgets = read('widgets.js');
  assert.match(widgets, /const KINDS = Object\.freeze\(\[[^\]]*'memories'[^\]]*\]\);/);
  assert.match(widgets, /memories: 'moments'[,}]/);
  assert.match(widgets, /platform\.writeWidgetNoiPortrait\(owner, small, 'memories'\)/);
  assert.match(widgets, /platform\.writeWidgetNoiPortrait\(owner, wide, 'memories_wide'\)/);
  assert.match(widgets, /canvas\.toBlob\(resolve, 'image\/webp', 0\.9\)/);
  assert.match(widgets, /addEventListener\('us:moments-updated', \(\) => \{ syncMemories\(\{ force: true \}\)/);
  assert.match(widgets, /const MEMORIES_TTL_MS = 6 \* 60 \* 60 \* 1000;/);
  const app = read('app.js');
  const api = app.slice(app.indexOf('  async memories(){'), app.indexOf('  // The exact two profile portraits'));
  assert.match(api, /sb\.from\('moments'\)\.select\(columns\)/);
  assert.match(api, /usGetSignedUrls\(list,US_MEDIA_URL_TTL_S\)/);
  assert.match(api, /\.slice\(0,3\)/);
  const platform = read('platform.js');
  assert.match(platform, /\['pair', 'me', 'partner', 'memories', 'memories_wide'(?:, '[a-z_]+')*\]\.includes\(slot\)/);
  assert.match(platform, /const WIDGET_KINDS = \[[^\]]*'memories'[^\]]*\];/);
  assert.match(platform, /memories: widgetMemories\(input\?\.memories\)/);
});

test('native: a new provider, 2x2 and 4x2, the label only on the day', () => {
  const provider = read(`${JAVA}/UsMemoriesWidgetProvider.java`);
  assert.match(provider, /return UsWidgets\.sized\(options, small, medium\);/);
  assert.match(provider, /state\.store\.readNoiPortrait\(slot\)/);
  assert.match(provider, /UsWidgets\.open\(context, "memories", 4701\)/);
  assert.doesNotMatch(provider, /HttpURLConnection|supabase|fetch\(/i);
  const widgetsJava = read(`${JAVA}/UsWidgets.java`);
  assert.match(widgetsJava, /static final String\[\] KINDS = \{[^}]*\bMEMORIES\b[^}]*\};/);
  assert.match(widgetsJava, /case MEMORIES: return UsMemoriesWidgetProvider\.render\(context, state, options\);/);
  assert.match(read(`${JAVA}/UsWidgetStore.java`), /PORTRAIT_SLOTS = \{ "pair", "me", "partner", "memories", "memories_wide"(?:, "[a-z_]+")* \};/);
  const model = read(`${JAVA}/UsWidgetModels.java`);
  assert.match(model, /out\.pill = today \? label : "";/);
  const manifest = read(`${PLUGIN}/AndroidManifest.xml`);
  assert.match(manifest, /<receiver\s+android:name="com\.usapp\.widget\.UsMemoriesWidgetProvider"\s+android:exported="false"/);
  const info = res('xml/us_widget_memories_info.xml');
  assert.match(info, /android:previewLayout="@layout\/us_widget_preview_memories"/);
  assert.match(info, /android:targetCellWidth="2"[\s\S]*android:targetCellHeight="2"/);
  // Widget del redesign (26/11/2026): polaroids as in Ricordi, drawn by US.
  for (const name of ['us_widget_memories', 'us_widget_memories_medium']) {
    const layout = res(`layout/${name}.xml`);
    assert.match(layout, /android:background="@drawable\/us_w_card"\s+android:clipToOutline="true"/, name);
    assert.doesNotMatch(layout, /us_widget_art_|us_widget_grain|us_widget_fade/, name);
    for (const id of ['us_mem_root', 'us_mem_stack', 'us_mem_empty']) assert.match(layout, new RegExp(`@\\+id/${id}"`), `${name} ${id}`);
    assert.doesNotMatch(layout, /android:textSize="(?:[0-9]|10)(?:\.\d)?sp"/, `${name}: nothing under 11sp`);
  }
  // The 2x2 is the polaroid alone: its date is on it.
  assert.doesNotMatch(res('layout/us_widget_memories.xml'), /us_mem_title|us_mem_date/);
  const medium = res('layout/us_widget_memories_medium.xml');
  for (const id of ['us_mem_content', 'us_mem_label', 'us_mem_title', 'us_mem_line']) assert.match(medium, new RegExp(`@\\+id/${id}"`), id);
  assert.ok(provider.includes('UsWidgetArt.serif(medium, context, R.id.us_mem_title, model.pill.isEmpty() ? model.title : model.pill, 21f'));
  const widgets = read('widgets.js');
  assert.match(widgets, /const STACK_SMALL = \{ width: 176, height: 176, cards: \[\{ x: 88, y: 90, w: 128, h: 150, turn: -3 \}\] \};/);
  assert.match(widgets, /ctx\.fillStyle = '#fbf7f0';/, 'the paper of the polaroid, the same in both themes');
  assert.match(widgets, /ctx\.font = `italic 420 \$\{12 \* S\}px Fraunces, Georgia, serif`;/, 'the date in Fraunces italic');
  assert.match(widgets, /const tint = \(row\) => couple\.characters\?\.\[row\?\.by === 'me' \? 'me' : 'partner'\]\?\.color/, 'the tape of whoever added it');
  assert.match(read('app.js'), /by:row\.created_by===profile\.id\?'me':'partner'/);
  const preview = res('layout/us_widget_preview_memories.xml');
  assert.doesNotMatch(preview, /android:text="[^@]/);
  assert.match(preview, /@drawable\/us_widget_preview_memories"/);
  assert.match(res('values-it/strings.xml'), /<string name="us_widget_memories_name">Ricordi a pila<\/string>/);
  assert.match(res('values/strings.xml'), /<string name="us_widget_memories_name">Memory stack<\/string>/);
});

test('hub: listed, square, with an English copy', () => {
  const hub = read('widget-hub.js');
  assert.match(hub, /\{ kind: 'memories', name: 'Ricordi a pila', copy: '[^']+', shape: 'square' \}/);
  assert.match(hub, /if \(kind === 'memories'\) return memoriesPreview\(snapshot\);/);
  assert.match(read('i18n-en.js'), /'Ricordi a pila': 'Memory stack'/);
});
