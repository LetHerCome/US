// La domanda di oggi, Foto protagonista (founder, 02/11/2026): an illustration,
// the question in Fraunces, who has answered with their small portrait.
// Never an answer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PLUGIN = 'native-plugins/us-widget-bridge/android/src/main';
const JAVA = `${PLUGIN}/java/com/usapp/widget`;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const res = (file) => read(`${PLUGIN}/res/${file}`);

// 04/11/2026 (founder): the question first, as big as it fits, and the
// «Rispondi» button that opens it in US. Widget del redesign (26/11/2026):
// the pill is the two of you blended at night, ceralacca on paper; the 4x2
// adds their character, waving once they answered.
test('layouts: the card, the question in Fraunces as a picture, then «Rispondi» on its pill', () => {
  for (const layout of [res('layout/us_widget_daily.xml'), res('layout/us_widget_daily_medium.xml')]) {
    assert.match(layout, /android:background="@drawable\/us_w_card"\s+android:clipToOutline="true"/);
    assert.doesNotMatch(layout, /us_widget_art_|us_widget_grain/);
    assert.match(layout, /android:text="@string\/us_widget_daily_kicker"/);
    assert.match(layout, /<ImageView\s+android:id="@\+id\/us_daily_question"[\s\S]*?android:id="@\+id\/us_daily_pill"[\s\S]*?android:id="@\+id\/us_daily_answer"[\s\S]*?android:text="@string\/us_widget_daily_answer"/);
    assert.doesNotMatch(layout, /android:textSize="(?:[0-9]|10)(?:\.\d)?sp"/);
  }
  assert.doesNotMatch(res('layout/us_widget_daily.xml'), /us_daily_partner/, 'the 2x2 is only the question');
  assert.match(res('layout/us_widget_daily_medium.xml'), /@\+id\/us_daily_partner"[\s\S]*@\+id\/us_daily_status"/);
  assert.match(res('values-it/strings.xml'), /<string name="us_widget_daily_answer">Rispondi<\/string>/);
  assert.match(res('values/strings.xml'), /<string name="us_widget_daily_answer">Answer<\/string>/);
});

test('provider: the question big, «Rispondi» opens it, never an answer; 2x2 and 4x2', () => {
  const provider = read(`${JAVA}/UsDailyWidgetProvider.java`);
  assert.ok(provider.includes('UsWidgetArt.serif(small, context, R.id.us_daily_question, question, 17f'));
  assert.ok(provider.includes('UsWidgetArt.serif(medium, context, R.id.us_daily_question, question, 19f'));
  assert.ok(provider.includes('UsWidgetCharacter.pill(views, context, R.id.us_daily_pill, me, them, 104, 36);'));
  assert.ok(provider.includes('daily.state.equals("your_turn") ? "saluta" : ""'), 'they wave once they answered');
  assert.ok(provider.includes('views.setOnClickPendingIntent(R.id.us_daily_answer, UsWidgets.open(context, "daily", 4502));'));
  assert.match(provider, /case "todo": case "your_turn": return context\.getString\(R\.string\.us_widget_daily_answer\);/);
  // Ritocco (14/12/2026): «Bea ha risposto. / Tocca a te» on two lines, so a long name never cuts what follows.
  assert.match(provider, /case "your_turn": plain = \(named \? context\.getString\(R\.string\.us_widget_daily_answered, who\) : context\.getString\(R\.string\.us_widget_daily_answered_nameless\)\) \+ "\.\\n"; bold = capital\(context\.getString\(R\.string\.us_widget_daily_turn\)\); break;/);
  assert.match(res('values-it/strings.xml'), /<string name="us_widget_daily_answered_nameless">Ha risposto<\/string>/);
  assert.match(provider, /return UsWidgets\.sized\(options, small, medium\);/);
  assert.doesNotMatch(provider, /optString\("(?:answer|partnerAnswer)|HttpURLConnection/);
  assert.match(read(`${JAVA}/UsWidgets.java`), /case DAILY: return UsDailyWidgetProvider\.render\(context, state, options\);/);
});

test('colours: each person\'s, as the app shows them, #rrggbb only, on both sides', () => {
  assert.match(read(`${JAVA}/UsWidgetContract.java`), /COLOR = Pattern\.compile\("\^#\[0-9a-fA-F\]\{6\}\$"\)/);
  assert.match(read('platform.js'), /me: \/\^#\[0-9a-f\]\{6\}\$\/i\.test\(couple\.colors\?\.me \|\| ''\)/);
  assert.match(read('widgets.js'), /const colors=\{me:hex\(people\[mine\]\.colour\),partner:hex\(people\[1-mine\]\.colour\)\};/);
});
