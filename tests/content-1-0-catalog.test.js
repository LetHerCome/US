// US 1.0 content — editorial contract of the founder-approved drafts
// (supabase/game-v2/content-1-0): the migration carries exactly the generated
// SQL, the counts are the approved ones, every active row has English, and the
// whole catalog after the fixes follows the inclusive-Italian rule and the
// typography the M11B, M9E and Swipe tests already hold the content to.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const importRepo = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const load = () => importRepo('supabase/game-v2/content-1-0-contract.mjs');
const loadM11b = () => importRepo('supabase/game-v2/catalog-contract.mjs');
const normalizeEol = (value) => value.replace(/\r\n/g, '\n');
const MIGRATION_FILE = 'supabase/migrations/20261014220000_content_1_0.sql';
const MIGRATION = normalizeEol(fs.readFileSync(path.join(ROOT, MIGRATION_FILE), 'utf8'));

const NEW_RANGES = {
  quanto_mi_conosci: [13, 52], scopritevi: [13, 42], ridete: [11, 40], confrontatevi: [11, 40], rivivete: [9, 28],
};
const FAMILY_TOTALS = { quanto_mi_conosci: 52, scopritevi: 42, ridete: 40, confrontatevi: 40, rivivete: 28, e_se: 10 };
const RETIRED = ['swipe-004', 'swipe-016', 'swipe-019', 'swipe-029', 'swipe-030'];
const id3 = (family, n) => `${family}-${String(n).padStart(3, '0')}`;
const range = (family, [from, to]) => Array.from({ length: to - from + 1 }, (_, i) => id3(family, from + i));

// Inclusive Italian: nothing may assume the gender of either partner.
const INCLUSIVE = [
  [/\bchi dei due\b/i, '«chi dei due»'],
  [/\bl[’']altr[oa]\b/i, '«l’altro/l’altra»'],
  [/\bentramb[ie]\b/i, '«entrambi»'],
  [/\buno dei due\b/i, '«uno dei due»'],
  [/\btutti e due\b/i, '«tutti e due»'],
  [/\bnessuno dei due\b/i, '«nessuno dei due»'],
  [/\bognun[oa]\b/i, '«ognuno/ognuna»'],
  [/\bper prim[oa]\b(?!\s+(?:cosa|volta)\b)/i, '«per primo/prima» as an adverb'],
  [/\bda sol[oa]\b/i, '«da solo/sola»'],
  [/\b(?:lui|lei)\b/i, 'lui/lei'],
];
const TOKENS = (text) => (String(text || '').match(/\{[a-z_]+\}/g) || []).sort();

test('content 1.0: the migration block is exactly the SQL generated from the approved drafts', async () => {
  const { contentSql, BLOCK, MIGRATION: file } = await load();
  const { extractBlock } = await loadM11b();
  assert.equal(file, MIGRATION_FILE);
  assert.equal(extractBlock(MIGRATION, BLOCK), normalizeEol(contentSql()), 'run node scripts/build-content-1-0-sql.mjs');
});

test('content 1.0: the migration comes after every other one and never deletes content', () => {
  const files = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
  // Only the US 1.0 language migration, which serves this English per caller,
  // the US 1.0 server fixes (cron job and table privileges, no content) and the
  // S3.2 account deletion worker cron (a job, no content) and the time-neutral
  // wording of three questions (19/10, content only) and the weekly check-in
  // (22/10, its own tables, no content) and content 1.1 (22/10, new rows
  // only, its own block and test) follow it, as does the spelling pass
  // (31/10, content only, tests/ortografia-domande-db.test.js). The audit
  // patch of 05/11 adds couple_sync, the reminder rule and the RLS/index pass:
  // no content. The app errors of 09/11 (client_errors_v1), three games a day, the Plus waitlist and La cosa di oggi of 13/11: no content either.
  // The text review of 14/11 (content only, updates, tests/revisione-testi-db.test.js), then the characters'
  // shape and the new person palette of 15/11 (diario pulito, profiles only, no content), then their
  // wardrobe of 20/11 (two profile columns and the functions that dress them, no content) close the list.
  // 27/11: the Bacheca's bubble can be muted (a check on us_battute_mute, no content).
  // push of US vi ricorda with the looks signal of 27/11 (a preference, a list function, a trigger, a cron: no content) and the
  // first week of 27/11 (a kind, a start row, the planner: no content), then the weekly challenge's cron switched off
  // (28/11, a cron job only, no content), then the server fixes of the 02/12 check
  // (giro_problemi_server: Play Us, invites, preferences, export; no content),
  // then US Plus, Natale, «Buon anno nuovo» and the feste (no content deleted), then Preferiti and the phone
  // calendar of 07/12 (its own table and RPCs, no content), the avatar of 11/12 (a profile column) and the
  // Capsula del tempo of 13/12 (a column on left_for_you and its rules, no content) close the list.
  // 20/12: the golden pack kept closed until the recap (two functions redefined, no content),
  // then the album from the first month on US (get_carte_v1 only, no content).
  // 22/12: a month's pack from five cards up (get_carte_v1 only, no content).
  // 24/12: the English of one daily question, nine cards and three «Questo o quello» (texts only).
  assert.deepEqual(files.slice(files.indexOf(path.basename(MIGRATION_FILE)) + 1), ['20261014230000_us_1_0_locale_content_en.sql', '20261015000000_us_1_0_server_fixes.sql', '20261017120000_s32_account_deletion_worker_cron.sql', '20261019120000_us_1_0_content_time_neutral.sql', '20261022160549_content_1_1.sql', '20261022170733_year_recap_v1.sql', '20261022213000_companions_v1.sql', '20261025190000_couple_distance_v1.sql', '20261028201759_gioca_daily_limit_v1.sql', '20261028232743_days_together_milestones_v1.sql', '20261029012149_app_min_version_v1.sql', '20261029014653_person_colors_plus_v1.sql', '20261029031726_sintonia_rewards_v2_phase1.sql', '20261029161354_sintonia_rewards_v2_phase2.sql', '20261029203000_colors_free_in_beta.sql', '20261029222210_ricordi_place_v1.sql', '20261031120000_ortografia_domande.sql', '20261031132258_couple_notes_v1.sql', '20261031134410_couple_battery_v1.sql', '20261102170000_member_status_v1.sql', '20261103010817_s32_export_notes_battery_status.sql', '20261103204751_couple_notes_color.sql', '20261103205050_lavagna_v1.sql', '20261103205157_weekly_challenge_v1.sql', '20261103205200_weekly_challenge_job_cron.sql', '20261104140000_atmosfere_gradienti.sql', '20261105110941_couple_sync_v1.sql', '20261105111516_calendar_reminders_insert_rule.sql', '20261105112050_rls_initplan_fk_indexes.sql', '20261109183329_client_errors_v1.sql', '20261113153748_gioca_tre_al_giorno_v1.sql', '20261113153750_plus_waitlist_v1.sql', '20261113202138_cosa_di_oggi_v1.sql', '20261113232109_revisione_testi.sql', '20261115183900_personaggi_forma_e_colori.sql', '20261120232852_personaggi_guardaroba.sql', '20261123231417_personaggi_scala_premi.sql', '20261124233000_calendario_ci_vediamo.sql', '20261125120000_couple_notes_posto.sql', '20261125200000_us_vi_ricorda_v1.sql', '20261125230000_us_bacheca_v1.sql', '20261126000000_premi_oggi_effetti.sql', '20261126010000_premi_simbolo.sql', '20261126020000_premi_temi_countdown.sql', '20261127092454_invito_14_giorni.sql', '20261127092908_invito_promemoria_cron.sql', '20261127093503_push_ricorda_personaggio.sql', '20261127093507_ricorda_push_cron.sql', '20261127093508_prima_settimana.sql', '20261127120000_us_battute_mute_bacheca.sql', '20261127122511_bacheca_postit_ricerca.sql', '20261127130000_premi_apostrofi.sql', '20261127141307_cuori_ti_penso.sql', '20261127152323_widget_ti_penso_ripetuto.sql', '20261127184444_gioca_intesa_v1.sql', '20261127184637_come_stai_risposta.sql', '20261127184701_come_stai_muto.sql', '20261127202326_il_vostro_mese.sql', '20261127230104_mese_posti_coordinate.sql', '20261128090123_play_us_v1.sql', '20261128101816_play_us_punti.sql', '20261128104908_contenuti_1_2.sql', '20261128104932_bilanciamento_v1.sql', '20261128113629_contenuti_plus_vetrina.sql', '20261128115152_contenuti_hot.sql', '20261128122730_domande_a_scelta.sql', '20261128125827_ritocchi_testi.sql', '20261128141224_sfida_settimana_spenta.sql', '20261202114552_giro_problemi_server.sql', '20261202120823_plus_limiti_v1.sql', '20261202124251_plus_quote_nuove.sql', '20261202130503_plus_archivio_domande.sql', '20261202140725_plus_acquisti.sql', '20261202153759_natale_stagioni.sql', '20261202153802_contenuti_natale.sql', '20261202153806_guardaroba_natale.sql', '20261202165602_pacchetto_del_mese.sql', '20261202165606_contenuti_buon_anno_nuovo.sql', '20261202170607_feste_stemmi.sql', '20261203020000_correzioni_domande.sql', '20261203025438_widget_tempo_reale.sql', '20261203033331_lavagna_penne.sql', '20261206120000_gioca_categorie_plus.sql', '20261207120000_ricordi_preferiti.sql', '20261207164740_calendario_telefono.sql', '20261211183252_avatar_profilo.sql', '20261213180000_capsula_del_tempo.sql', '20261213200000_trovami_muto.sql', '20261213220000_testi_premi_rifatti.sql', '20261214090000_punti_data_vera.sql', '20261214110000_richiami_us.sql', '20261214150000_controllo_1_7_0.sql', '20261216090000_inglese_play_us_archivio_gioca.sql', '20261217100000_apple_sign_in_tokens.sql', '20261218090000_gioca_scoperte_v1.sql', '20261218134452_play_us_abbandono_salvato.sql', '20261218134455_evento_29_febbraio.sql', '20261218135111_risposta_partner_tempo_reale.sql', '20261219183554_controlli_server_1_7_2.sql', '20261220190000_pacchetto_anno_chiuso.sql', '20261220193000_carte_dal_primo_mese.sql', '20261222190000_pacchetto_almeno_cinque_carte.sql', '20261224010000_inglese_contenuti.sql']);
  const code = MIGRATION.replace(/--.*$/gm, '').replace(/'(?:[^']|'')*'/g, "''");
  assert.ok(!/\bdelete\s+from\b|\btruncate\b|\bdrop\s+(?:table|column|policy|schema)\b/i.test(code), 'nothing is deleted');
  assert.ok(!/\bgrant\b|\bpolicy\b|row level security/i.test(code), 'grants and RLS stay as they are');
  // The only definer function is start_game_round itself, replaced in place.
  assert.equal(code.match(/security definer/gi).length, 1);
  assert.match(code, /CREATE OR REPLACE FUNCTION public\.start_game_round\(target_family text, request_id uuid\)\n RETURNS jsonb\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''/);
  assert.deepEqual([...code.matchAll(/\bdrop function if exists ([\w.]+\([^)]*\))/g)].map((m) => m[1]).sort(), [
    'private.game_v2_render(text, text)', 'private.game_v2_render_options(jsonb, text)', 'private.game_v2_role_label(text)',
  ]);
  assert.ok(!/'Francesco'|'Bea'/.test(MIGRATION.replace(/--.*$/gm, '')), 'no hardcoded partner names');
});

test('content 1.0: approved counts per family, ids as given and unique across old and new', async () => {
  const { drafts, finalState, GAME_FILES, NEW_PER_FAMILY, SWIPE_NEW } = await load();
  const { catalog } = await loadM11b();
  const d = drafts();
  for (const family of GAME_FILES) {
    assert.equal(d.games[family].family, family);
    assert.deepEqual(d.games[family].new.map((r) => r.id), range(family, NEW_RANGES[family]), `${family} ids`);
    assert.equal(d.games[family].new.length, NEW_PER_FAMILY[family], `${family} count`);
  }
  assert.equal(Object.values(NEW_PER_FAMILY).reduce((a, b) => a + b, 0), 150);
  assert.deepEqual(d.swipe.new.map((r) => r.id), range('swipe', [33, 72]));
  assert.equal(d.swipe.new.length, SWIPE_NEW);
  assert.deepEqual(d.swipe.retire.map((r) => r.id), RETIRED);

  const old = new Set(catalog().map((r) => r.id));
  const s = finalState();
  assert.equal(new Set(s.catalog.map((r) => r.id)).size, s.catalog.length, 'unique Game V2 ids');
  assert.equal(s.catalog.length, old.size + 150);
  for (const family of GAME_FILES) for (const r of d.games[family].new) assert.ok(!old.has(r.id), `${r.id} is new`);
  for (const [family, total] of Object.entries(FAMILY_TOTALS)) {
    assert.equal(s.catalog.filter((r) => r.family === family).length, total, family);
  }
  assert.equal(new Set(s.swipe.map((r) => r.id)).size, s.swipe.length, 'unique Swipe ids');
  assert.equal(s.swipe.length, 72);
  assert.equal(s.daily.length, 182);
  assert.equal(s.recipes.length, 13);
  assert.equal(s.quests.length, 33);
  // The M11B starter set stays exactly what its historical migration seeded.
  assert.equal(old.size, 62);
});

test('content 1.0: fixes keep the id and move the version on; retired cards stay, inactive', async () => {
  const { drafts, finalState, GAME_FILES } = await load();
  const d = drafts();
  const s = finalState();
  const game = new Map(s.catalog.map((r) => [r.id, r]));
  const fixes = GAME_FILES.flatMap((f) => d.games[f].fixes);
  assert.deepEqual(fixes.map((f) => f.id).sort(), ['confrontatevi-002', 'confrontatevi-008', 'e_se-006', 'ridete-001', 'ridete-003', 'ridete-005', 'ridete-008', 'rivivete-007']);
  for (const fix of fixes) {
    const row = game.get(fix.id);
    assert.equal(row.version, 2, `${fix.id} version`);
    if (fix.question_text) assert.equal(row.question_text, fix.question_text);
    if (fix.options) assert.deepEqual(row.options, fix.options);
  }
  assert.ok(s.catalog.filter((r) => !fixes.some((f) => f.id === r.id)).every((r) => r.version === 1));

  const swipe = new Map(s.swipe.map((r) => [r.id, r]));
  assert.equal(d.swipe.fixes.length, 9);
  for (const fix of d.swipe.fixes) {
    assert.equal(swipe.get(fix.id).version, 2, `${fix.id} version`);
    if (fix.question_text) assert.equal(swipe.get(fix.id).question_text, fix.question_text);
    if (fix.options) assert.deepEqual(swipe.get(fix.id).options, fix.options);
  }
  assert.deepEqual(s.swipe.filter((r) => !r.active).map((r) => r.id), RETIRED);
  assert.equal(s.swipe.filter((r) => r.active).length, 67);

  assert.equal(d.daily.fixes.length, 9);
  for (const fix of d.daily.fixes) assert.equal(s.daily.find((r) => r.id === fix.id).question, fix.question);
  const recipe = s.recipes.find((r) => r.id === 'calendar_past-002');
  assert.equal(recipe.version, 2);
  assert.equal(recipe.question_text, d.overrides.recipe_fixes[0].question);
  assert.equal(d.quests.fixes.length, 10);
  for (const fix of d.quests.fixes) assert.equal(s.quests.find((r) => r.key === fix.key).title, fix.title);
});

test('content 1.0: every active row has English, in the same shape as its Italian', async () => {
  const { drafts, finalState } = await load();
  const d = drafts();
  const s = finalState();
  const text = (value, where) => assert.ok(typeof value === 'string' && value.trim().length >= 2, `${where} has English`);
  for (const r of s.catalog) {
    text(r.question_text_en, r.id);
    assert.deepEqual(TOKENS(r.question_text_en), TOKENS(r.question_text), `${r.id} same tokens`);
    if (r.predict_text) {
      text(r.predict_text_en, `${r.id} predictor`);
      assert.match(r.predict_text_en, /\{subject\}/, `${r.id} English predictor names the subject`);
    } else assert.equal(r.predict_text_en, null, `${r.id} no English predictor`);
    assert.equal(r.options_en.length, r.options.length, `${r.id} options one to one`);
    assert.equal(new Set(r.options_en).size, r.options_en.length, `${r.id} distinct English options`);
    r.options.forEach((o, i) => {
      text(r.options_en[i], `${r.id} option ${i}`);
      if (/^\{(francesco|beatrice)\}$/.test(o)) assert.equal(r.options_en[i], o, `${r.id} who-would option ${i}`);
      else assert.doesNotMatch(r.options_en[i], /\{(francesco|beatrice)\}/, `${r.id} option ${i}`);
    });
  }
  for (const r of s.swipe) {
    if (!r.active) {
      assert.equal(r.question_text_en, undefined, `${r.id} retired: the drafts have no English for it`);
      continue;
    }
    text(r.question_text_en, r.id);
    assert.equal(r.options_en.length, 2, `${r.id} two English options`);
    assert.notEqual(r.options_en[0], r.options_en[1], `${r.id} distinct English options`);
    for (const o of r.options_en) assert.ok(o.trim().length >= 1 && o.length <= 24, `${r.id} English option length`);
  }
  const fixEn = new Map(d.daily.fixes.map((f) => [f.id, f.question_en]));
  for (const r of s.daily) {
    text(r.question_en, r.id);
    if (fixEn.has(r.id)) assert.equal(r.question_en, fixEn.get(r.id), `${r.id} fix and bank agree on the English`);
  }
  for (const r of s.recipes) {
    text(r.question_text_en, r.id);
    assert.deepEqual(TOKENS(r.question_text_en), TOKENS(r.question_text), `${r.id} same placeholders`);
  }
  assert.equal(d.overrides.recipe_fixes[0].question_en, s.recipes.find((r) => r.id === 'calendar_past-002').question_text_en);
  for (const r of s.quests) text(r.title_en, r.key);
});

test('content 1.0: inclusive Italian on every active row after the fixes', async () => {
  const { finalState } = await load();
  const s = finalState();
  const texts = [
    ...s.catalog.filter((r) => r.active).flatMap((r) => [[r.id, r.question_text], [r.id, r.predict_text], ...r.options.map((o) => [r.id, o])]),
    ...s.swipe.filter((r) => r.active).flatMap((r) => [[r.id, r.question_text], ...r.options.map((o) => [r.id, o])]),
    ...s.daily.filter((r) => r.active).map((r) => [r.id, r.question]),
    ...s.recipes.filter((r) => r.active).flatMap((r) => [[r.id, r.question_text], ...r.options.map((o) => [r.id, o])]),
    ...s.quests.filter((r) => r.active).map((r) => [r.key, r.title]),
  ].filter(([, t]) => t);
  assert.ok(texts.length > 700);
  const offenders = [];
  for (const [where, t] of texts) for (const [rule, label] of INCLUSIVE) if (rule.test(t)) offenders.push(`${where} ${label}: «${t}»`);
  assert.deepEqual(offenders, []);
});

test('content 1.0: the M11B editorial and typography rules hold for the whole Game V2 catalog', async () => {
  const { finalState } = await load();
  const { COOLDOWN_CLASSES, BANNED_FILLER, PLACEHOLDERS, FAMILIES } = await loadM11b();
  const rows = finalState().catalog;
  assert.ok(rows.length <= 240, 'a bounded reviewed set (M11B starter + the approved 1.0 prompts)');
  for (const r of rows) {
    assert.ok(FAMILIES.includes(r.family) && r.id.startsWith(`${r.family}-`), r.id);
    assert.ok(['reciprocal', 'prediction'].includes(r.mechanic), r.id);
    assert.ok(['open', 'choice'].includes(r.answer_kind), r.id);
    assert.ok([1, 2, 3].includes(r.depth), r.id);
    assert.match(r.topic, /^[a-z_]+$/, r.id);
    assert.ok(COOLDOWN_CLASSES.includes(r.cooldown_class), r.id);
    assert.ok(r.question_text.trim().length >= 20 && r.question_text.length <= 240, `${r.id} length`);
    assert.match(r.question_text, /[?.]$/, `${r.id} ends like a question`);
    assert.match(r.question_text_en, /[?.]$/, `${r.id} English ends like a question`);
    if (r.answer_kind === 'open') assert.equal(r.options.length, 0, `${r.id} open has no options`);
    else {
      assert.ok(r.options.length >= 2 && r.options.length <= 4, `${r.id} 2-4 options`);
      assert.equal(new Set(r.options).size, r.options.length, `${r.id} distinct options`);
      for (const o of r.options) assert.ok(o.trim().length >= 1 && o.length <= 120, `${r.id} option length`);
    }
    if (r.longitudinal) assert.equal(r.answer_kind, 'open', `${r.id} longitudinal prompts are open`);
    if (r.family === 'quanto_mi_conosci') assert.equal(r.mechanic, 'prediction', r.id);
    if (r.mechanic === 'prediction') {
      assert.equal(r.answer_kind, 'choice', r.id);
      assert.match(r.predict_text, /\{subject\}/, r.id);
      assert.doesNotMatch(r.question_text, /\{subject\}/, r.id);
    } else assert.equal(r.predict_text, null, `${r.id} no predictor text`);
    for (const t of [r.question_text, r.predict_text || '', ...r.options, r.question_text_en, r.predict_text_en || '', ...r.options_en]) {
      assert.doesNotMatch(t, /'/, `${r.id} uses the typographic apostrophe`);
      assert.doesNotMatch(t, /\.\.\./, `${r.id} uses the ellipsis character`);
      for (const ph of t.match(/\{[a-z_]+\}/g) || []) assert.ok(PLACEHOLDERS.includes(ph), `${r.id} unknown placeholder ${ph}`);
    }
    for (const t of [r.question_text, r.predict_text || '', ...r.options]) {
      assert.doesNotMatch(t, /\/[ao]\b|\(a\)/, `${r.id} has no o/a slash forms`);
      for (const banned of BANNED_FILLER) assert.doesNotMatch(t, banned, `${r.id} is generic filler`);
      assert.doesNotMatch(t, /compatibil|percentuale|punteggio|sbagliat/i, `${r.id} never scores the relationship`);
    }
    for (const o of r.options) if (/\{(francesco|beatrice)\}/.test(o)) assert.match(o, /^\{(francesco|beatrice)\}$/, `${r.id} who-would options are just names`);
    assert.doesNotMatch(r.question_text, /\{(francesco|beatrice)\}/, `${r.id} reciprocal prompts stay viewer-neutral`);
  }
  const norm = (q) => q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(new Set(rows.map((r) => norm(r.question_text))).size, rows.length, 'no duplicate wording');
  assert.equal(new Set(rows.map((r) => norm(r.question_text_en))).size, rows.length, 'no duplicate English wording');
});

test('content 1.0: Swipe, Daily, recipe and Quest wording keeps the house typography', async () => {
  const { finalState } = await load();
  const s = finalState();
  for (const r of s.swipe.filter((x) => x.active)) {
    assert.ok(r.question_text.trim().length >= 12 && r.question_text.length <= 240, `${r.id} length`);
    assert.ok(r.question_text.endsWith('?') && r.question_text_en.endsWith('?'), `${r.id} is a question`);
    assert.equal(r.options.length, 2);
    assert.notEqual(r.options[0], r.options[1]);
    assert.match(r.topic, /^[a-z_]+$/);
    for (const t of [r.question_text, ...r.options, r.question_text_en, ...r.options_en]) {
      assert.doesNotMatch(t, /'|\{[a-z_]+\}/, `${r.id} typographic apostrophe, no placeholders`);
    }
    for (const t of [r.question_text, ...r.options]) assert.doesNotMatch(t, /\/[ao]\b|\(a\)/, r.id);
  }
  // The M9E bank rules, on the fixed questions; the whole bank stays free of duplicates.
  const banned = /\b(elabor|trauma|confini|tossic|red flag|crisi|litig|tradiment|gelos|sess[ou]|sessual|problem|comunicazione|bisogni emotivi|autostima|percorso|crescita personale|mindset|obiettiv|produttiv|feedback|coppia sana|relazione sana)/i;
  for (const r of s.daily) {
    assert.ok(r.question.endsWith('?') && r.question_en.endsWith('?'), `${r.id} is a question`);
    assert.ok(r.question.length >= 20 && r.question.length <= 110, `${r.id} length ${r.question.length}`);
    assert.doesNotMatch(r.question, banned, `${r.id} avoids therapy/self-help vocabulary`);
    for (const t of [r.question, r.question_en]) assert.doesNotMatch(t, /'/, `${r.id} typographic apostrophe`);
    assert.doesNotMatch(r.question, /\/[ao]\b|\(a\)/, r.id);
  }
  const norm = (q) => q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(new Set(s.daily.map((r) => norm(r.question))).size, s.daily.length, 'no duplicate Daily Question');
  for (const r of s.recipes) {
    for (const t of [r.question_text, r.question_text_en]) assert.doesNotMatch(t, /'/, `${r.id} typographic apostrophe`);
    if (r.adapter !== 'longitudinal') assert.ok(r.question_text.length >= 12 && r.question_text.length <= 240, r.id);
  }
  for (const r of s.quests) {
    for (const t of [r.title, r.title_en]) assert.doesNotMatch(t, /'/, `${r.key} typographic apostrophe`);
    assert.doesNotMatch(r.title, /\/[ao]\b|\(a\)/, r.key);
  }
});
