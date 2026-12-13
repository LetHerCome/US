-- Testi dei premi rifatti (13/12/2026): three looks were redrawn on approved boards,
-- so their catalog text follows.
-- * frame_chrome: the countdown «Filo rosso» is gone; at level 24 there is «Sotto le stelle»
--   (tavola https://claude.ai/artifact/3LVx2E7gnNMxPK9kHQNYPF). The style id stays 'chrome'.
-- * oggi_theme_seasonal: one cherry branch through the year, the light of the season
--   (tavola https://claude.ai/artifact/T7yRGNkDztW23o8411iu8N); no sun, sea or chestnuts any more.
-- * oggi_effect_memories: the polaroids rise slowly along the sides of Oggi (same tavola).
-- Only title and description; re-applying changes nothing.
update public.progression_reward_catalog r
   set title = v.title, description = v.description
  from (values
    ('frame_chrome', 'Countdown Sotto le stelle', 'Uno stile per il countdown di Oggi: il numero d’oro tra le stelle, voi due seduti sulla collina sotto la luna.'),
    ('oggi_theme_seasonal', 'Tema delle stagioni', 'Oggi cambia con l’anno: lo stesso ramo di ciliegio, in fiore, con le ciliegie, con le foglie rosse e sotto la neve, e la luce della stagione.'),
    ('oggi_effect_memories', 'Ricordi in volo', 'Le vostre foto, polaroid con la data e il nastro di chi le ha aggiunte, salgono piano ai lati di Oggi. In Foto a fuoco una si apre al tocco.')
  ) as v(id, title, description)
 where r.id = v.id
   and (r.title is distinct from v.title or r.description is distinct from v.description);
