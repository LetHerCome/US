-- Lavagna con le penne (founder, 03/12/2026: «la lavagna ... con le penne e i
-- colori sotto ... più personalizzabile», tavola «US · Lavagna nuova»).
--
-- * Tools: the pen of V1 ('pen', now the «pennarello») plus matita,
--   stilografica, pennello and gesso; the eraser as before. 'pen' keeps its
--   name, so every stroke already on a board stays a pennarello and an older
--   app still draws the new ones (as a pennarello).
-- * Colours: the four keys of the couple (rosa, lilla, ambra, latte: they
--   follow the couple's colours) or any colour of the wheel, as '#rrggbb'.
-- * Widths: three (sottile, medio, spesso); 1 and 2 keep their size.
-- Nothing else changes: rows, policies, the guard, undo, clear, Realtime.

alter table public.lavagna_strokes drop constraint lavagna_strokes_tool;
alter table public.lavagna_strokes drop constraint lavagna_strokes_color;
alter table public.lavagna_strokes drop constraint lavagna_strokes_width;

alter table public.lavagna_strokes add constraint lavagna_strokes_tool
  check (tool in ('pen', 'matita', 'stilografica', 'pennello', 'gesso', 'eraser'));
alter table public.lavagna_strokes add constraint lavagna_strokes_color
  check ((tool <> 'eraser' and color is not null and (color in ('rosa', 'lilla', 'ambra', 'latte') or color ~ '^#[0-9a-f]{6}$'))
    or (tool = 'eraser' and color is null));
alter table public.lavagna_strokes add constraint lavagna_strokes_width check (width in (1, 2, 3));
