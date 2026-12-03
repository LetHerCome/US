-- Correzioni delle domande (controllo del 03/12/2026, richiesto dal founder:
-- «tutte le domande e le risposte multiple, senso logico e grammatica»).
--
-- Sono stati riletti tutti i testi attivi:
--   * 364 domande del giorno;
--   * 564 voci del catalogo di Gioca, con domanda, previsione e opzioni;
--   * 151 carte Swipe, 13 recipe e 59 sfide.
-- Cambiano solo queste righe.
--
-- * Domande del giorno:
--   - profonda-01: «tra te» diventa «tra te e te»;
--   - gioco-06: «se vincessimo… dove speri che ci mandino» diventa «dove
--     vorresti che ci mandassero».
--   Restano com'erano «questa settimana», «dal weekend» e «la settimana che ti
--   aspetta»: ogni famiglia esce sempre nello stesso giorno
--   (noi_adesso = lunedì, vicinanza = venerdì, profonda = domenica), e in quel
--   giorno le frasi sono giuste.
-- * Allineamento con la produzione: la migrazione 20261019120000
--   (us_1_0_content_time_neutral) non risulta applicata su US-STAGING, dove
--   profonda-03, ricordi-26 e gioco-21 hanno ancora i testi di prima
--   («nell’ultimo anno», «in casa nostra»). Qui tornano gli stessi testi che la
--   produzione ha già. In produzione questa parte non cambia niente.
-- * Catalogo di Gioca (stesso id, versione + 1; l'ordine e il numero delle
--   opzioni non cambiano mai, perché le risposte sono salvate come indice):
--   - grammatica: «di cosa ti piacerebbe che ci fosse», «speri che
--     scopriremmo», «più infallibile», «ci fa ridere come non succedeva»;
--   - genere: «come siamo cambiati» (plurale maschile sulla coppia);
--   - convivenza: «in casa nostra» quando il tema non è la casa;
--   - opzioni che non rispondono alla domanda: un «come» al posto di una
--     capacità, «un piccante», un verbo fra nomi, «una lingua» dopo
--     «imparato a fare»;
--   - opzioni nella persona sbagliata: confrontatevi-086 parlava di sé invece
--     che del partner;
--   - la virgola di «Mamma, ho perso l’aereo».
--   L'inglese segue solo dove cambia il senso.
-- * Swipe (versione + 1):
--   - «sdraiati» (plurale maschile);
--   - «casa nostra» (convivenza);
--   - «A letto presto», che contraddiceva «a letto dopo mezzanotte».
-- * Solo update: niente viene inserito o cancellato. I giorni già
--   materializzati nel futuro prendono il nuovo testo, quelli già usciti
--   tengono quello a cui si è risposto. Riapplicarla non cambia niente: ogni
--   update parte solo se il testo è diverso.

-- ---------------------------------------------------------------- domande del giorno
update public.daily_question_templates as t
set question = v.question,
    question_en = coalesce(v.question_en, t.question_en)
from (values
  ('profonda-01', 'Cosa di questa settimana ti ha fatto pensare, anche solo tra te e te, “che fortuna”?', null::text),
  ('gioco-06', 'Se vincessimo un viaggio a sorpresa domani, dove vorresti che ci mandassero?', null),
  ('profonda-03', 'In cosa pensi che la nostra coppia sia cresciuta di più da quando stiamo insieme?',
                  'Where do you think we’ve grown most as a couple since we got together?'),
  ('ricordi-26', 'Se potessi conservare un solo giorno passato insieme, quale sceglieresti?',
                 'If you could keep just one day we’ve spent together, which would you choose?'),
  ('gioco-21', 'Quale regola assurda ci faresti seguire per un giorno intero?',
               'What ridiculous rule would you make us follow for a whole day?')
) as v(id, question, question_en)
where t.id = v.id
  and (t.question, t.question_en) is distinct from (v.question, coalesce(v.question_en, t.question_en));

update public.daily_questions as q
set question = t.question
from public.daily_question_templates as t
where q.template_id = t.id
  and t.id in ('profonda-01', 'gioco-06', 'profonda-03', 'ricordi-26', 'gioco-21')
  and q.question_date > (now() at time zone 'Europe/Rome')::date
  and q.question is distinct from t.question;

-- ---------------------------------------------------------------- catalogo di Gioca
update public.game_v2_catalog as c
set question_text = coalesce(v.question_text, c.question_text),
    options = coalesce(v.options, c.options),
    question_text_en = coalesce(v.question_text_en, c.question_text_en),
    options_en = coalesce(v.options_en, c.options_en),
    version = c.version + 1
from (values
  -- Grammatica
  ('confrontatevi-051', 'Nei prossimi mesi, cosa ti piacerebbe che ci fosse di più tra noi?', null::jsonb, null::text, null::jsonb),
  ('e_se-002', 'Se potessimo vivere sei mesi in un posto dove non conosciamo nessuno, cosa vorresti che scoprissimo di noi?', null, null, null),
  ('ridete-093', 'La tua tecnica di seduzione infallibile?', null, null, null),
  ('rivivete-034', 'Che tipo di serata ci ha fatto ridere come non succedeva da tempo?', null, null, null),
  -- Genere e convivenza
  ('rivivete-087', 'Rispetto all’inizio, com’è cambiata la nostra coppia?', null, null, null),
  ('ridete-108', 'Da adesso in poi, cosa vietiamo per legge tra noi?', null,
   'From now on, what do we ban by law between us?', null),
  -- Opzioni
  ('confrontatevi-014', null,
   '["La tua pazienza","Il tuo senso dell’orientamento","Addormentarti in un attimo","Il tuo talento in cucina"]', null,
   '["Your patience","Your sense of direction","Falling asleep in seconds","Your talent in the kitchen"]'),
  ('confrontatevi-086', null,
   '["Quando ti prepari per uscire","Quando sei in pigiama","Quando ridi senza freni","Quando parli di ciò che ami"]', null,
   '["When you get ready to go out","In your pyjamas","When you laugh without holding back","When you talk about what you love"]'),
  ('quanto_mi_conosci-103', null,
   '["Ho fatto qualcosa di male","Pettegolezzo in arrivo","Buone notizie, di sicuro","Niente: chiamo e chiedo subito"]', null,
   '["I did something wrong","Gossip incoming","Good news, surely","Nothing: I call and ask right away"]'),
  ('quanto_mi_conosci-126', null,
   '["Mamma, ho perso l’aereo","Love Actually","Il Grinch","Nessuno, mai film di Natale"]', null, null),
  ('ridete-075', null,
   '["Pasta al pomodoro: semplice e perfetta","Qualcosa di piccante che non ti aspetti","Un dolce con troppa panna","Un minestrone: c’è di tutto"]', null, null),
  ('ridete-076', null,
   '["La pasta che si attacca","Il fumo che esce dal forno","Lo zucchero al posto del sale","Noi che mangiamo tutto prima dei giudici"]', null, null),
  ('scopritevi-048', null,
   '["Cucinare qualcosa di buono","Guidare","Aggiustare le cose di casa","Parlare una lingua nuova"]', null,
   '["Cooking something good","Driving","Fixing things around the house","Speaking a new language"]')
) as v(id, question_text, options, question_text_en, options_en)
where c.id = v.id
  and (c.question_text, c.options, c.question_text_en, c.options_en)
      is distinct from (coalesce(v.question_text, c.question_text), coalesce(v.options, c.options),
                        coalesce(v.question_text_en, c.question_text_en), coalesce(v.options_en, c.options_en));

-- ---------------------------------------------------------------- Swipe
update private.game_swipe_v1_catalog as c
set question_text = coalesce(v.question_text, c.question_text),
    options = coalesce(v.options, c.options),
    question_text_en = coalesce(v.question_text_en, c.question_text_en),
    options_en = coalesce(v.options_en, c.options_en),
    version = c.version + 1
from (values
  ('swipe-099', 'Una serata stellata: la guardiamo da un prato o da una terrazza?', null::jsonb, null::text, null::jsonb),
  ('swipe-140', 'Una notte speciale: a casa o in un albergo con vista?', '["A casa","Albergo con vista"]',
   'A special night: at home or a hotel with a view?', '["At home","Hotel with a view"]'),
  ('swipe-149', null, '["Fino all’alba","A letto dopo mezzanotte"]', null, '["Till dawn","Bed after midnight"]')
) as v(id, question_text, options, question_text_en, options_en)
where c.id = v.id
  and (c.question_text, c.options, c.question_text_en, c.options_en)
      is distinct from (coalesce(v.question_text, c.question_text), coalesce(v.options, c.options),
                        coalesce(v.question_text_en, c.question_text_en), coalesce(v.options_en, c.options_en));
