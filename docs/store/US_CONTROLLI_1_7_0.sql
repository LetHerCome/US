-- Controlli in sola lettura per la 1.7.0 (15/12/2026). Nessuna scrittura.
-- Da lanciare sulla produzione con la CLI, da fuori dal repo:
--   supabase db query --linked --project-ref iiakdfsxpywdkxravqjh -f US_CONTROLLI_1_7_0.sql --output-format json
-- Nei risultati non c'è nessun dato privato delle coppie: solo nomi di oggetti, interruttori,
-- impronte md5 delle funzioni e un conteggio.

-- 1. Prima delle migrazioni: niente della 1.7.0 è già in produzione (tutto false / 0),
--    e gli interruttori di Plus sono spenti. Il 15/12: tutto false, solo plus_on_sale spento.
select
  (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'enabled', enabled) order by key), '[]'::jsonb) from public.app_flags where key like 'plus%' or key = 'richiami') as flags,
  to_regclass('public.widget_board_state') is not null as widget_board_state,
  to_regclass('public.phone_calendar_events') is not null as phone_calendar_events,
  to_regclass('private.content_packs') is not null as content_packs,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'character_avatar') as profiles_character_avatar,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'plus_entitlements' and column_name = 'sandbox') as plus_sandbox,
  to_regprocedure('private.plus_sale()') is not null as plus_sale_fn,
  to_regprocedure('private.season_open()') is not null as season_open_fn,
  (select count(*) from cron.job where jobname = 'us-character-season-tidy') as cron_season_tidy,
  (select count(*) from public.couples) as coppie;

-- 2. Prima delle migrazioni: le funzioni che natale_stagioni, guardaroba_natale e
--    pacchetto_del_mese controllano con md5. Il 15/12 tutte uguali alla versione attesa:
--    character_unlocks 5144634b…, game_v2_candidates a6ce0564…, game_v2_select_items ebcd093a…,
--    materialize_daily_question 1143ae96…, get_plus_preview_v1 0e292798…, play_us_answer f158d123…,
--    set_my_character_look 0b5d9f79…, start_game_round 60b096ee…, start_swipe_round 3eeee19d….
select s.sig, pg_catalog.md5(pg_catalog.replace(p.prosrc, E'\r', '')) as md5
from (values
  ('private.game_v2_candidates(uuid,text,timestamp with time zone)'),
  ('private.game_v2_select_items(uuid,text,timestamp with time zone,integer)'),
  ('public.start_game_round(text,uuid)'),
  ('public.start_swipe_round(uuid)'),
  ('public.play_us_answer(uuid,boolean)'),
  ('private.materialize_daily_question(date)'),
  ('public.get_plus_preview_v1()'),
  ('private.character_unlocks(uuid)'),
  ('public.set_my_character_look(text,text)')
) as s(sig)
left join pg_catalog.pg_proc p on p.oid = pg_catalog.to_regprocedure(s.sig)
order by 1;

-- 3. Dopo le 24 migrazioni: tutto true / 1, Plus ancora spento, richiami acceso,
--    testo nuovo di frame_chrome, esportazione completa e non eseguibile dagli utenti.
select
  (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'enabled', enabled) order by key), '[]'::jsonb) from public.app_flags where key like 'plus%' or key = 'richiami') as flags,
  to_regclass('public.widget_board_state') is not null as widget_board_state,
  to_regclass('public.phone_calendar_events') is not null as phone_calendar_events,
  to_regclass('private.content_packs') is not null as content_packs,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'character_avatar') as profiles_character_avatar,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'left_for_you' and column_name = 'opens_at') as capsula,
  (select count(*) from cron.job where jobname = 'us-character-season-tidy') as cron_season_tidy,
  (select description from public.progression_reward_catalog where id = 'frame_chrome') as frame_chrome,
  (select pg_get_functiondef('public.s32_export_user_data(uuid)'::regprocedure) like '%phone_calendar_events%') as export_calendario,
  (select has_function_privilege('authenticated', 'public.s32_export_user_data(uuid)', 'execute')) as export_utenti;
