-- Controllo dei testi prima della 1.7.2 (24/12/2026, Francesco): inglese di
-- domande, carte e «Questo o quello» che non diceva la stessa cosa
-- dell'italiano o suonava tradotto. L'italiano non cambia. Solo update,
-- ripetibile: una riga già a posto non si tocca.

update public.daily_question_templates as t
set question_en = 'What would you like to do tonight, with nothing planned?'
where t.id = 'noi_adesso-51'
  and t.question_en is distinct from 'What would you like to do tonight, with nothing planned?';

update public.game_v2_catalog as c
set question_text_en = coalesce(v.question_text_en, c.question_text_en),
    predict_text_en = coalesce(v.predict_text_en, c.predict_text_en),
    options_en = coalesce(v.options_en, c.options_en),
    version = c.version + 1
from (values
  ('rivivete-079', 'Tell me about a photo of us from the festive season that you love.', null::text, null::jsonb),
  ('confrontatevi-095', null, null, '["Right after Halloween","On December 8, as it should be","A week before","Someone else does it"]'::jsonb),
  ('quanto_mi_conosci-097', 'What can’t your dream home do without?', 'What can’t {subject}’s dream home do without?', null),
  ('quanto_mi_conosci-121', null, null, '["A surprise trip","Something handmade","Something longed for","An experience for two"]'::jsonb),
  ('quanto_mi_conosci-123', 'Which Christmas sweet is a must for you?', 'Which Christmas sweet is a must for {subject}?', null),
  ('quanto_mi_conosci-126', 'Which Christmas film would you watch over and over?', 'Which Christmas film would {subject} watch over and over?', null),
  ('quanto_mi_conosci-131', null, null, '["A new language","To cook better","A musical instrument","A brand-new sport"]'::jsonb),
  ('quanto_mi_conosci-133', null, null, '["A paper planner","Notes on the phone","Sticky notes everywhere","All from memory"]'::jsonb),
  ('quanto_mi_conosci-136', null, null, '["A European capital","A warm island","Mountains and quiet","Somewhere completely unknown"]'::jsonb)
) as v(id, question_text_en, predict_text_en, options_en)
where c.id = v.id
  and (c.question_text_en, c.predict_text_en, c.options_en)
      is distinct from (coalesce(v.question_text_en, c.question_text_en), coalesce(v.predict_text_en, c.predict_text_en), coalesce(v.options_en, c.options_en));

update private.game_swipe_v1_catalog as c
set question_text_en = v.question_text_en,
    options_en = v.options_en,
    version = c.version + 1
from (values
  ('swipe-087', 'Coffee: standing at the café counter or slowly at home?', '["At the counter","Slowly at home"]'::jsonb),
  ('swipe-132', 'Head scratches or back scratches?', '["Head","Back"]'::jsonb),
  ('swipe-151', 'Move house or move to a new city?', '["New home","New city"]'::jsonb)
) as v(id, question_text_en, options_en)
where c.id = v.id
  and (c.question_text_en, c.options_en) is distinct from (v.question_text_en, v.options_en);
