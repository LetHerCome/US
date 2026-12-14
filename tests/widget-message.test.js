// Widget 7 · Lasciato per te, Foto protagonista (founder, 02/11/2026); it
// replaces «Messaggio». An illustrated envelope, the partner's small portrait
// and a little sealed note in Fraunces with what they left that is still
// closed ("Ti ha lasciato una foto") and "da Bea · 10 min fa"; the 4x2 adds
// "la scopri solo dentro US". Only the kind and the time (founder,
// 31/10/2026: "Solo tipo e ora"): never the words, photo or link.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PLUGIN = 'native-plugins/us-widget-bridge/android/src/main';
const JAVA = `${PLUGIN}/java/com/usapp/widget`;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const res = (file) => read(`${PLUGIN}/res/${file}`);

// 04/11/2026 (founder: «da rivedere lo sfondo»): a letter. The sealed envelope
// is the art; the line in Fraunces and when sit on top of it.
// Widget del redesign (26/11/2026): a paper envelope with the ceralacca seal
// (paper in both themes), its edge in the colour of whoever wrote.
test('layouts: the paper envelope, the line in Fraunces on top, no portrait, no note card', () => {
  for (const name of ['us_widget_message', 'us_widget_message_medium']) {
    const layout = res(`layout/${name}.xml`);
    assert.match(layout, /android:background="@drawable\/us_w_card"\s+android:clipToOutline="true"/, name);
    assert.doesNotMatch(layout, /us_widget_art_|us_widget_grain/, name);
    assert.match(layout, /android:id="@\+id\/us_message_envelope"[\s\S]*android:rotation="-[45]"[\s\S]*@drawable\/us_w_envelope"[\s\S]*android:id="@\+id\/us_message_stripe"/, name);
    for (const id of ['us_message_root', 'us_message_text', 'us_message_when']) assert.ok(layout.includes(`@+id/${id}"`), `${name} ${id}`);
    assert.doesNotMatch(layout, /us_message_photo|us_widget_note"|us_widget_seal"/, `${name}: never what is inside`);
    assert.match(layout, /<ImageView\s+android:id="@\+id\/us_message_text"/, name);
    assert.doesNotMatch(layout, /android:textSize="(?:[0-9]|10)(?:\.\d)?sp"/, `${name}: nothing under 11sp`);
    assert.doesNotMatch(layout, /android:text="[^@]/, `${name}: text from strings.xml`);
  }
  assert.match(res('layout/us_widget_message.xml'), /@\+id\/us_message_when"/);
  const medium = res('layout/us_widget_message_medium.xml');
  assert.ok(medium.includes('@+id/us_message_hint"'));
  const preview = res('layout/us_widget_preview_message.xml');
  assert.doesNotMatch(preview, /android:text="[^@]/, 'preview text from strings.xml');
  assert.match(preview, /@drawable\/us_widget_preview_message"/, 'a generic picture, no face in the picker');
  const info = res('xml/us_widget_message_info.xml');
  assert.match(info, /android:targetCellWidth="2"[\s\S]*android:targetCellHeight="2"/);
  assert.match(info, /android:previewLayout="@layout\/us_widget_preview_message"/);
  for (const gone of ['us_widget_bubble', 'us_widget_bubble_tail_up', 'us_widget_portrait_lilla', 'us_widget_portrait_empty', 'us_widget_heart_outline']) {
    assert.equal(fs.existsSync(path.join(ROOT, PLUGIN, `res/drawable/${gone}.xml`)), false, gone);
  }
});

test('provider: the envelope opens itself; 2x2 and 4x2; who and when under the line; no network', () => {
  const provider = read(`${JAVA}/UsMessageWidgetProvider.java`);
  assert.match(provider, /UsWidgetModels\.message\(state\.snapshot, state\.now\)/);
  assert.match(provider, /state\.needsUpdateAt\(message\.nextChange\)/);
  assert.match(provider, /UsWidgets\.open\(context, message\.destination, 4601\)/);
  assert.doesNotMatch(provider, /readNoiPortrait|us_message_photo|us_message_seal/);
  // The names rule (14/12/2026): their name on a line of its own, the sentence under it, then only the time.
  assert.ok(provider.includes('UsWidgetArt.serif(small, context, R.id.us_message_name, named ? partner : ""'));
  assert.match(provider, /views\.setTextViewText\(R\.id\.us_message_when, message\.when\);/);
  assert.ok(provider.includes('UsWidgetCharacter.put(views, context, R.id.us_message_from, them, UsWidgetCharacter.face(state, false), "", 48);'), 'who left it, by the envelope');
  assert.match(provider, /return UsWidgets\.sized\(options, small, medium\);/);
  assert.doesNotMatch(provider, /HttpURLConnection|supabase|fetch\(/i);
  const models = read(`${JAVA}/UsWidgetModels.java`);
  // Only the envelope: the Ti penso has its own widget.
  assert.match(models, /out\.destination = "message\/left";/);
  assert.match(models, /out\.hint = t\(\(noun\.startsWith\("una "\) \? "la" : "lo"\) \+ " scopri solo dentro US", "you’ll only see it inside US"\);/);
  const widgets = read(`${JAVA}/UsWidgets.java`);
  assert.match(widgets, /static final String\[\] KINDS = \{[^}]*\bMESSAGE\b[^}]*\};/);
  assert.match(widgets, /case MESSAGE: return UsMessageWidgetProvider\.render\(context, state, options\);/);
});

test('contract: kind and time of the closed envelope, on both sides', () => {
  const contract = read(`${JAVA}/UsWidgetContract.java`);
  assert.match(contract, /Pattern LEFT_KIND = Pattern\.compile\("\^\(text\|photo\|audio\|video\|music\)\$"\);/);
  assert.match(contract, /JSONObject left = new JSONObject\(\)\.put\("kind", leftKind\)\.put\("at", leftAt\);/);
  const platform = read('platform.js');
  assert.match(platform, /function widgetLeft\(left = \{\}\)/);
  assert.match(platform, /const WIDGET_KINDS = \[[^\]]*'daily', 'message'[^\]]*\];/);
  // Oggi's unseen rows feed it; the app opens the message through the push path.
  const app = read('app.js');
  assert.match(app, /window\.UsWidgets\?\.publishLeft\?\.\(usOggiLeft\.items\)/);
  assert.match(app, /window\.UsPushNavigation=Object\.freeze\(\{open:\(target\)=>performPushNavigation\(target\)\}\);/);
});

test('hub and strings: «Lasciato per te», with an English copy', () => {
  const hub = read('widget-hub.js');
  assert.match(hub, /\{ kind: 'message', name: 'Lasciato per te', copy: 'Il Lasciato per te ancora chiuso: solo che cosa è e quando\.', shape: 'square' \}/);
  assert.match(hub, /if \(kind === 'message'\) return messagePreview\(\);/);
  const en = read('i18n-en.js');
  assert.match(en, /'Lasciato per te': 'Left for you'/);
  assert.match(en, /'Il Lasciato per te ancora chiuso: solo che cosa è e quando\.'/);
  const strings = res('values-it/strings.xml');
  assert.match(res('values/strings.xml'), /<string name="us_widget_message_name">Left for you<\/string>/);
  assert.match(strings, /<string name="us_widget_message_name">Lasciato per te<\/string>/);
  assert.match(strings, /<string name="us_widget_preview_message">Ti ha lasciato una foto<\/string>/);
});
