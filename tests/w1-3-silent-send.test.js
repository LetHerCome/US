const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const file = (relative) => path.join(ROOT, ...relative.split('/'));
const read = (relative) => fs.readFileSync(file(relative), 'utf8');

async function loadContract() {
  const relative = 'supabase/functions/_shared/widget-think-contract.mjs';
  assert.ok(fs.existsSync(file(relative)), `contratto backend mancante: ${relative}`);
  return import(`${pathToFileURL(file(relative)).href}?test=${Date.now()}`);
}

test('widget send accetta solo token opaco header-only e action UUID valido', async () => {
  const { parseWidgetThinkRequest } = await loadContract();
  const token = 'A'.repeat(43);
  const actionId = '2de8db04-d677-4f8c-97bc-8ae3e068503f';
  const accepted = await parseWidgetThinkRequest(new Request('https://example.test/widget-think-send', {
    method: 'POST',
    headers: { 'x-us-widget-token': token, 'content-type': 'application/json' },
    body: JSON.stringify({ actionId })
  }));
  // Ti penso ×N dai widget (27/11/2026): an older widget sends no taps and means 1.
  assert.deepEqual(accepted, { token, actionId, taps: 1 });

  await assert.rejects(
    parseWidgetThinkRequest(new Request(`https://example.test/widget-think-send?token=${token}`, {
      method: 'POST', body: JSON.stringify({ actionId })
    })),
    /query/i
  );
  await assert.rejects(
    parseWidgetThinkRequest(new Request('https://example.test/widget-think-send', {
      method: 'POST', headers: { 'x-us-widget-token': 'short' }, body: JSON.stringify({ actionId })
    })),
    /token/i
  );
  await assert.rejects(
    parseWidgetThinkRequest(new Request('https://example.test/widget-think-send', {
      method: 'POST', headers: { 'x-us-widget-token': token }, body: JSON.stringify({ actionId: 'not-a-uuid' })
    })),
    /action/i
  );
});

test('Ti penso ×N dai widget: taps 1..99 opzionale, default 1, mai indovinato', async () => {
  const { parseWidgetThinkRequest, widgetThinkRpcArgs, missingTapsSignature, WIDGET_THINK_MAX_TAPS } = await loadContract();
  const token = 'A'.repeat(43);
  const actionId = '2de8db04-d677-4f8c-97bc-8ae3e068503f';
  const request = (body) => new Request('https://example.test/widget-think-send', {
    method: 'POST', headers: { 'x-us-widget-token': token, 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal(WIDGET_THINK_MAX_TAPS, 99);
  for (const taps of [1, 2, 5, 99]) assert.deepEqual(await parseWidgetThinkRequest(request({ actionId, taps })), { token, actionId, taps });
  assert.equal((await parseWidgetThinkRequest(request({ actionId, taps: null }))).taps, 1);
  for (const taps of [0, -1, 100, 2.5, '5', true, [3], { n: 3 }]) {
    await assert.rejects(parseWidgetThinkRequest(request({ actionId, taps })), /invalid_taps/, JSON.stringify(taps));
  }
  // One tap travels exactly as before; several add p_taps (the 27/11 migration).
  assert.deepEqual(widgetThinkRpcArgs('h', actionId, 1), { p_token_hash: 'h', p_action_id: actionId });
  assert.deepEqual(widgetThinkRpcArgs('h', actionId), { p_token_hash: 'h', p_action_id: actionId });
  assert.deepEqual(widgetThinkRpcArgs('h', actionId, 7), { p_token_hash: 'h', p_action_id: actionId, p_taps: 7 });
  assert.equal(missingTapsSignature({ code: 'PGRST202', message: 'Could not find the function' }), true);
  assert.equal(missingTapsSignature({ code: '28000', message: 'invalid_widget_credential' }), false);
  assert.equal(missingTapsSignature(null), false);
  // The Edge passes the taps and, before the migration, falls back to one tap with the SAME action id.
  const send = read('supabase/functions/widget-think-send/index.ts');
  assert.match(send, /widgetThinkRpcArgs\(tokenHash, actionId, taps\)/);
  assert.match(send, /taps > 1 && missingTapsSignature\(error\)[\s\S]*?widgetThinkRpcArgs\(tokenHash, actionId, 1\)/);
  assert.match(send, /method\|query\|token\|action\|taps/);
});

test('token hash è deterministico e non conserva il token raw', async () => {
  const { sha256Hex } = await loadContract();
  const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGH123456789';
  assert.equal(await sha256Hex(token), 'd43d4b96505fb9b487cfab30695d823a0b362961a3e6c008339642ab35860112');
  assert.doesNotMatch(await sha256Hex(token), new RegExp(token));
});

test('migration limita la credential a think:send e rende atomica idempotenza + insert', () => {
  const directory = file('supabase/migrations_history');
  assert.ok(fs.existsSync(directory), 'migration W1.3 mancante');
  const migrations = fs.readdirSync(directory).filter((name) => name.endsWith('_widget_think_silent_send.sql'));
  assert.equal(migrations.length, 1, 'deve esistere una sola migration W1.3');
  const sql = read(`supabase/migrations_history/${migrations[0]}`);
  assert.match(sql, /think:send/);
  assert.match(sql, /widget_action_receipts/i);
  assert.match(sql, /unique\s*\([^)]*token_id[^)]*action_id/i);
  assert.match(sql, /widget_send_think_internal/i);
  assert.match(sql, /insert\s+into\s+public\.shared_messages/i);
  assert.match(sql, /kind,\s*body\)[\s\S]*'think'/i);
  assert.match(
    sql,
    /select\s+message\.recipient_id\s+into\s+partner_id[\s\S]*from\s+public\.shared_messages\s+as\s+message/i,
    'il replay idempotente deve qualificare recipient_id per evitare ambiguità PL/pgSQL'
  );
  assert.match(sql, /revoke\s+all[\s\S]*from\s+public/i);
  assert.match(sql, /grant\s+execute[\s\S]*to\s+service_role/i);
  assert.doesNotMatch(sql, /grant[\s\S]{0,80}widget_(?:tokens|action_receipts)[\s\S]{0,80}to\s+(?:anon|authenticated)/i);
});

test('migration hotfix qualifica couple_id nella funzione widget per evitare ambiguita PL/pgSQL', () => {
  const directory = file('supabase/migrations_history');
  const migrations = fs.readdirSync(directory).filter((name) => name.endsWith('_fix_widget_think_couple_id_ambiguity.sql'));
  assert.equal(migrations.length, 1, 'serve una sola migration hotfix per couple_id');
  const sql = read(`supabase/migrations_history/${migrations[0]}`);
  assert.match(sql, /from\s+public\.profiles\s+as\s+partner/i);
  assert.match(sql, /partner\.couple_id\s*=\s*credential\.couple_id/i);
  assert.match(sql, /partner\.id\s*<>\s*credential\.profile_id/i);
  assert.match(sql, /order\s+by\s+partner\.created_at,\s*partner\.id/i);
});

test('Edge Functions separano provisioning JWT e send custom auth senza query token', () => {
  const provision = read('supabase/functions/widget-device-token/index.ts');
  const send = read('supabase/functions/widget-think-send/index.ts');
  const secrets = read('supabase/functions/_shared/supabase-secret.ts');
  const config = read('supabase/config.toml');
  assert.match(config, /\[functions\.widget-device-token\][\s\S]*verify_jwt\s*=\s*true/);
  assert.match(config, /\[functions\.widget-think-send\][\s\S]*verify_jwt\s*=\s*false/);
  assert.match(provision, /auth\.getUser/);
  assert.match(provision, /crypto\.getRandomValues/);
  assert.match(provision, /token_hash/);
  assert.match(provision, /revoked_at/);
  assert.doesNotMatch(provision, /access_token|refresh_token/i);
  assert.ok(
    provision.indexOf('operation !== "issue"') < provision.indexOf('.from("widget_action_tokens")'),
    'operation deve essere validata prima di revocare credential esistenti'
  );
  assert.match(send, /parseWidgetThinkRequest/);
  assert.match(send, /widget_send_think_internal/);
  assert.match(send, /dispatchThinkWebPush/);
  assert.match(provision, /supabaseSecretKey/);
  assert.match(send, /supabaseSecretKey/);
  assert.match(secrets, /SUPABASE_SECRET_KEYS/);
  assert.match(secrets, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(send, /searchParams\.get\(["']token/);
  assert.doesNotMatch(send, /createClient\([^\n]+ANON|access_token|refresh_token/i);
});

test('Web Push Think ha una sola implementation condivisa', () => {
  const shared = read('supabase/functions/_shared/think-web-push.ts');
  const web = read('supabase/functions/send-web-push/index.ts');
  const widget = read('supabase/functions/widget-think-send/index.ts');
  // Native Notifications V1: subscriptions, dedupe and fan-out live in the
  // shared dispatcher; the Think module keeps the preference and VAPID setup.
  const core = read('supabase/functions/_shared/notification-core.mjs');
  assert.match(shared, /export\s+async\s+function\s+dispatchThinkWebPush/);
  assert.match(shared, /deliverNotification/);
  assert.match(shared, /get_internal_vapid_private_key/);
  assert.match(core, /push_subscriptions/);
  assert.match(shared, /notification_preferences/);
  assert.match(core, /push_event_log/);
  assert.ok(
    core.indexOf('await web.ensure()') > 0 && core.indexOf('await web.ensure()') < core.indexOf("from('push_event_log').insert"),
    'la configurazione VAPID deve essere validata prima di consumare la chiave dedupe'
  );
  assert.match(web, /dispatchThinkWebPush/);
  assert.match(web, /supabaseSecretKey/);
  assert.match(widget, /dispatchThinkWebPush/);
  assert.doesNotMatch(widget, /webpush\.sendNotification|push_subscriptions|notification_preferences/);
});

test('heart: invio subito dal receiver, animazione in una finestrella non esportata, body apre Home', () => {
  const provider = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsThinkWidgetProvider.java');
  const widgets = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgets.java');
  const receiver = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsThinkWidgetActionReceiver.java');
  const heart = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsThinkHeartActivity.java');
  const manifest = read('native-plugins/us-widget-bridge/android/src/main/AndroidManifest.xml');
  // Pastello (02/11): the heart opens the app's heart animation over the Home
  // screen; the send leaves at once from the receiver, never from the animation.
  // 04/11/2026: the widget is only a heart, so the whole widget is the heart.
  // 14/12/2026: every tap opens the heart, which counts it with a plain call. Never a broadcast per
  // tap: Android hands a process one at a time, and the taps left as a row of «×1» instead of adding up.
  assert.match(provider, /!model\.canSend \? UsWidgets\.open\(context, "think", 4101\) : heartIntent\(context\)/);
  assert.match(provider, /setOnClickPendingIntent\(R\.id\.us_widget_root,\s*heart\)/);
  assert.doesNotMatch(provider, /PendingIntent\.getBroadcast/);
  // Ti penso ×N (27/11/2026): the tap is counted first, before the animation; taps on the heart count too.
  assert.match(heart, /super\.onCreate\(savedInstanceState\);\s*\/\/[^\n]*\n\s*boolean counted = tap\(\);/);
  assert.match(heart, /int taps = UsThinkWidgetActionReceiver\.tap\(this\);/);
  assert.doesNotMatch(heart, /sendBroadcast\(/);
  assert.doesNotMatch(heart, /HttpURLConnection|UsWidgetActionClient|token/i, 'the animation never sends by itself');
  assert.match(widgets, /PendingIntent\.getActivity/);
  assert.match(widgets, /Intent\.ACTION_VIEW,\s*Uri\.parse\("us:\/\/widget\/"/);
  assert.doesNotMatch(receiver, /startActivity|getLaunchIntentForPackage/);
  assert.match(receiver, /goAsync\(\)/);
  assert.match(receiver, /ACTION_SEND_THINK/);
  assert.match(manifest, /UsThinkWidgetActionReceiver/);
  assert.match(manifest, /android:name="com\.usapp\.widget\.UsThinkHeartActivity"[\s\S]*?android:exported="false"/);
  assert.equal((manifest.match(/android:exported="true"/g) || []).length, 0);
});

test('client Android usa header token, action id e nessun retry o Supabase client', () => {
  const client = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgetActionClient.java');
  assert.match(client, /X-US-Widget-Token/i);
  assert.match(client, /actionId/);
  assert.match(client, /HttpURLConnection/);
  assert.match(client, /setConnectTimeout/);
  assert.match(client, /setReadTimeout/);
  assert.doesNotMatch(client, /retry|OkHttp|createClient|io\.supabase|accessToken|refreshToken/i);
  assert.doesNotMatch(client, /\?token=/i);
  const timeout = Number(client.match(/TIMEOUT_MS\s*=\s*(\d+)/)?.[1] || 0);
  assert.ok(timeout > 0 && timeout <= 4000, 'il singolo tentativo deve terminare entro la finestra di goAsync del receiver');
});

// 31/10/2026: the widget sent Ti penso to production even from the staging
// APK. Now it goes to the Edge of the build that issued the credential.
test('Ti penso dal widget va all’Edge della build che ha emesso la credential, solo progetti US', () => {
  const W = 'native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget';
  const client = read(`${W}/UsWidgetActionClient.java`);
  assert.match(client, /new URL\(UsWidgetEndpoints\.thinkSend\(functionsBase\)\)/);
  assert.match(client, /connection\.setInstanceFollowRedirects\(false\);/);
  assert.doesNotMatch(client, /supabase\.co/, 'no fixed address in the client');
  const endpoints = read(`${W}/UsWidgetEndpoints.java`);
  // 04/11/2026: the source names production only (the Play bundle never carries
  // the staging project); the staging APK rewrites it for US-STAGING.
  assert.match(endpoints, /PROJECTS = \{ "iiakdfsxpywdkxravqjh" \}/);
  assert.doesNotMatch(endpoints, /dugmhngrfkuieeletatb/);
  assert.match(endpoints, /return \(base\.isEmpty\(\) \? PRODUCTION : base\) \+ "\/widget-think-send";/);
  assert.match(read(`${W}/UsThinkWidgetActionReceiver.java`), /new UsWidgetActionClient\(\)\.send\(credentials\.functionsBase\(owner\), token, id, taps\)/);
  assert.match(read(`${W}/UsWidgetCredentialStore.java`), /return UsWidgetEndpoints\.functionsBase\(payload\.optString\("functionsUrl", ""\)\);/);
  const bridge = read(`${W}/UsWidgetBridgePlugin.java`);
  assert.match(bridge, /boolean addressOk = functionsUrl\.isEmpty\(\) \|\| !UsWidgetEndpoints\.functionsBase\(functionsUrl\)\.isEmpty\(\);/);
  // The app gives its own address: a staging build carries the staging SB_URL.
  assert.match(read('app.js'), /window\.UsWidgetCredentialApi=Object\.freeze\(\{\n  functionsUrl:`\$\{SB_URL\}\/functions\/v1`,/);
  assert.match(read('widgets.js'), /functionsUrl: window\.UsWidgetCredentialApi\.functionsUrl \|\| ''/);
  assert.match(read('platform.js'), /\.\.\.\(safeUrl \? \{ functionsUrl: safeUrl \} : \{\}\)/);
});

test('credential native è Keystore encrypted, non-backup e account-isolated', () => {
  const store = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgetCredentialStore.java');
  assert.match(store, /AndroidKeyStore/);
  assert.match(store, /AES\/GCM\/NoPadding/);
  assert.match(store, /getNoBackupFilesDir\(\)/);
  assert.match(store, /AtomicFile/);
  assert.match(store, /ownerHash/);
  assert.match(store, /clear\(\)/);
  assert.doesNotMatch(store, /accessToken|refreshToken|supabaseKey/i);
});

test('feedback widget: «Ricambiato · adesso» al tocco, Riprova se non parte; il widget non anima da solo', () => {
  const provider = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsThinkWidgetProvider.java');
  const models = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgetModels.java');
  const heart = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsThinkHeartActivity.java');
  assert.match(provider, /UsWidgetModels\.think\(/);
  assert.match(models, /out\.line = \(action\.optBoolean\("reply", false\) \? t\("Ricambiato", "Sent one back"\) : t\("Inviato", "Sent"\)\) \+ times\(out\.taps\);\s*out\.when = t\("adesso", "now"\);/);
  assert.match(models, /Riprova/);
  assert.doesNotMatch(provider + models, /AnimationDrawable|ObjectAnimator|ValueAnimator/);
  // The app's heart (UsUiFoundation.heart): .72, 1.3, .96 in 440 ms; the wave in 420 ms.
  assert.match(heart, /Keyframe\.ofFloat\(0\.14f, 0\.72f\)[\s\S]*Keyframe\.ofFloat\(0\.48f, 1\.3f\)[\s\S]*Keyframe\.ofFloat\(0\.74f, 0\.96f\)/);
  assert.match(heart, /pop\.setDuration\(440\);/);
  assert.match(heart, /opening\.setDuration\(420\);/);
  assert.match(heart, /Settings\.Global\.ANIMATOR_DURATION_SCALE/, 'animations off: it only sends');
  const app = read('ui-foundation.js');
  assert.match(app, /\{ scale: 0\.72, offset: 0\.14,[\s\S]*\{ scale: big \? 1\.5 : 1\.3, offset: 0\.48,[\s\S]*\], \{ duration: big \? 620 : 440 \}\);/);
});

test('UsActivity (ex MainActivity) non tocca widget o credenziali e nessuna credential entra nello snapshot', () => {
  const activity = read('android/app/src/main/java/com/usapp/us/UsActivity.java').replace(/\r\n/g, '\n').trim();
  const snapshot = read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgetStore.java')
    + read('native-plugins/us-widget-bridge/android/src/main/java/com/usapp/widget/UsWidgetContract.java');
  // UsActivity (ex MainActivity) now carries edge-to-edge and the coarse-location WebView client
  // (#195); it must still stay out of widget state and credentials.
  assert.match(activity, /public class UsActivity extends BridgeActivity \{/);
  assert.doesNotMatch(activity, /token|credential|Authorization|SharedPreferences|UsWidget|widget/i);
  assert.doesNotMatch(snapshot, /token|credential|Authorization/i);
});
