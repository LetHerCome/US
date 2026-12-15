-- Trovami (founder, 13/12/2026, tavola Trovami): once in a while your character
-- says, above the heart of Ti penso, «Tieni premuto il cuore: Bea sente il tuo
-- dito e vi cercate.». The line is decided in the app, like 'ti_aspetta' and
-- 'come_sta' (us-ricorda.js), and «Non dirmelo più» switches it off like the
-- other kinds: the check of us_battute_mute must accept 'trovami'.
-- Only the check changes, with ALL the kinds it already accepted
-- (20261127184701_come_stai_muto.sql) plus the new one.
-- Re-applying this migration changes nothing.

alter table public.us_battute_mute drop constraint if exists us_battute_mute_kind;
alter table public.us_battute_mute add constraint us_battute_mute_kind
  check (kind in ('*', 'compleanno', 'anniversario', 'mesiversario', 'giorni', 'un_anno_fa', 'traguardo', 'conoscervi', 'ti_aspetta', 'primi_passi', 'bacheca', 'come_sta', 'trovami'));
