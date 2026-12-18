package com.usapp.pushsupport;

import java.util.Locale;

/**
 * The phone writes what the notification says (founder decision 16/10/2026).
 *
 * FCM v2 carries one allow-listed kind (native-push-transport.mjs
 * ANDROID_NOTICE_KINDS), never text, names or ids. The other person's name
 * comes only from this device's owner gate, which the app filled for the
 * account that owns the installation, and is read under the same lock that
 * posts the notification. Unknown kind or no name: a calm generic sentence.
 * The page is one of the four public app-link pages (app-links.mjs).
 */
public final class UsPushNotices {
    public static final String FALLBACK_TITLE = "US.";
    public static final String FALLBACK_BODY = "Apri US per vedere le novità.";
    private static final int MAX_NAME = 40;

    public static final class Notice {
        public final String title;
        public final String body;
        /** com.usapp.us://open/<page>: oggi, noi, ricordi or gioca. */
        public final String page;

        Notice(String title, String body, String page) {
            this.title = title;
            this.body = body;
            this.page = page;
        }
    }

    private UsPushNotices() {}

    /** Every kind the server may send. Tests keep it equal to ANDROID_NOTICE_KINDS and ANDROID_PLURAL_KINDS. */
    public static final String[] KINDS = {
        "test", "think", "think_many", "think_reply", "daily_turn", "daily_ready", "daily_reaction", "daily_new",
        "quest", "left_for_you", "capsule", "capsule_open", "game_turn", "game_ready", "game_weekly", "game_weekly_turn", "play_invite", "touch",
        "calendar", "anniversary", "partner_joined", "lavagna", "postit", "bacheca_postit", "challenge", "challenge_reminder", "challenge_photo",
        "invite_reminder",
        "birthday_week", "birthday", "anniversary_week", "year_ago", "bacheca",
        "richiamo_risposta", "richiamo_foto", "richiamo_postit", "richiamo_domanda", "richiamo_ricordi",
        "richiamo_trovami", "richiamo_capsula", "richiamo_play_us", "richiamo_lasciato",
        "status_reply", "status_abbraccio", "status_riposati", "status_respira", "status_cuore", "status_festa",
        "status_forza", "status_spacca", "status_buon_viaggio", "status_buon_appetito",
    };

    /** A display name: no control characters, trimmed, at most 40 characters. */
    public static String cleanName(String value) {
        if (value == null) return "";
        String clean = value.replaceAll("[\\u0000-\\u001f\\u007f]", " ").trim();
        return clean.length() > MAX_NAME ? clean.substring(0, MAX_NAME).trim() : clean;
    }

    /**
     * The app's rule (i18n.js, UsWidgetText): Italian only on Italian phones,
     * English on every other one. Bug hunting 18/12/2026: a German phone had
     * the app in English and every notice in Italian.
     */
    public static boolean english(Locale locale) {
        return locale != null && !"it".equals(locale.getLanguage());
    }

    /**
     * Ti penso ×N (27/11/2026, founder: the number is not private): FCM n, how
     * many times, read only for the plural kind and only as digits 2..99.
     * Anything else is 0, and the sentence says «tante volte».
     */
    public static int times(String kind, String raw) {
        // I richiami di US (14/12/2026): the days of richiamo_domanda and richiamo_ricordi, the same way.
        if (!("think_many".equals(kind) || "richiamo_domanda".equals(kind) || "richiamo_ricordi".equals(kind)) || raw == null || !raw.matches("[1-9][0-9]?")) return 0;
        final int n = Integer.parseInt(raw);
        return n >= 2 ? n : 0;
    }

    public static Notice forKind(String kind, String partnerName, Locale locale) {
        return forKind(kind, partnerName, locale, 0);
    }

    /** times: UsPushNotices.times(kind, n), 2..99 or 0. */
    public static Notice forKind(String kind, String partnerName, Locale locale, int times) {
        final boolean en = english(locale);
        final String name = cleanName(partnerName);
        final String who = name.isEmpty() ? (en ? "Your person" : "La tua persona") : name;
        // Inside a sentence (US vi ricorda, 27/11/2026).
        final String whom = name.isEmpty() ? (en ? "your person" : "la tua persona") : name;
        // «di Bea» but «della tua persona», «a Bea» but «alla tua persona».
        final String diWhom = name.isEmpty() ? "della tua persona" : "di " + name;
        final String aWhom = name.isEmpty() ? "alla tua persona" : "a " + name;
        switch (kind == null ? "" : kind) {
            case "test":
                return notice(en, "US.", "US.", "Notifiche attive ♡", "Notifications are on ♡", "oggi");
            case "think":
                return notice(en, "US. · Ti penso", "US. · Thinking of you",
                    who + " ti sta pensando ♡", who + " is thinking of you ♡", "oggi");
            // I cuori (27/11/2026): a Ti penso of several taps; with n (Ti penso ×N), the number.
            case "think_many":
                if (times >= 2 && times <= 99) {
                    return notice(en, "US. · Ti penso", "US. · Thinking of you",
                        who + " ti ha pensato " + times + " volte ♡", who + " thought of you " + times + " times ♡", "oggi");
                }
                return notice(en, "US. · Ti penso", "US. · Thinking of you",
                    who + " ti ha pensato tante volte ♡", who + " thought of you so many times ♡", "oggi");
            case "think_reply":
                return notice(en, "US. · Ti penso", "US. · Thinking of you",
                    who + " ha risposto al tuo Ti penso ♡", who + " answered your Thinking of you ♡", "oggi");
            case "daily_turn":
                return notice(en, "US. · La domanda di oggi", "US. · Question of the day",
                    who + " ha risposto. Ora tocca a te.", who + " answered. Your turn now.", "oggi");
            case "daily_ready":
                return notice(en, "US. · La domanda di oggi", "US. · Question of the day",
                    "Le vostre risposte sono pronte ♡", "Your answers are ready ♡", "oggi");
            case "daily_reaction":
                return notice(en, "US. · La domanda di oggi", "US. · Question of the day",
                    who + " ha reagito alla tua risposta", who + " reacted to your answer", "oggi");
            case "daily_new":
                return notice(en, "US. · La domanda di oggi", "US. · Question of the day",
                    "C’è una nuova domanda per voi.", "There is a new question for you two.", "oggi");
            case "quest":
                return notice(en, "US. · Missioni", "US. · Missions",
                    who + " ha fatto una missione. Ora tocca a te", who + " did a mission. Your turn now", "noi");
            case "left_for_you":
                return notice(en, "US.", "US.",
                    who + " ti ha lasciato qualcosa ♡", who + " left something for you ♡", "oggi");
            // Capsula del tempo (13/12/2026): left with its day (the push never
            // carries the day), then on the day at 9 «Oggi puoi aprire la capsula».
            case "capsule":
                return notice(en, "US.", "US.",
                    who + " ti ha lasciato una capsula del tempo ♡", who + " left you a time capsule ♡", "oggi");
            case "capsule_open":
                return notice(en, "US.", "US.",
                    "Oggi puoi aprire la capsula " + diWhom + " ♡", "Today you can open " + whom + "’s time capsule ♡", "oggi");
            case "game_turn":
                return notice(en, "US. · Gioca", "US. · Play",
                    who + " ha giocato: tocca a te", who + " played: your turn", "gioca");
            case "game_ready":
                return notice(en, "US. · Gioca", "US. · Play",
                    "Le vostre risposte sono pronte ♡", "Your answers are ready ♡", "gioca");
            case "game_weekly":
                return notice(en, "US. · Gioca", "US. · Play",
                    who + " ha lasciato la domanda della settimana ♡", who + " left this week's question ♡", "gioca");
            case "game_weekly_turn":
                return notice(en, "US. · Gioca", "US. · Play",
                    "Questa settimana la domanda la scegli tu.", "This week you choose the question.", "gioca");
            // Play Us (28/11/2026): the live invite, valid 3 minutes.
            case "play_invite":
                return notice(en, "US. · Play Us", "US. · Play Us",
                    who + " ti sfida a Play Us ♡", who + " challenges you to Play Us ♡", "gioca");
            // Trovami (13/12/2026, ex Toccatevi): never «trovala» or «trovalo», the name says who.
            case "touch":
                return notice(en, "US. · Trovami", "US. · Find me",
                    who + " ti cerca: metti il dito qui ♡", who + " is looking for you: put your finger here ♡", "trovami");
            case "calendar":
                return notice(en, "US. · Calendario", "US. · Calendar",
                    "Hai un promemoria in calendario", "You have a calendar reminder", "noi");
            case "anniversary":
                return notice(en, "US.", "US.",
                    "Oggi avete qualcosa da festeggiare ♡", "Today you have something to celebrate ♡", "oggi");
            case "partner_joined":
                return notice(en, "US.", "US.",
                    who + " ha accettato l’invito: il vostro spazio è pronto", who + " joined: your space is ready", "oggi");
            case "lavagna":
                return notice(en, "US. · Lavagna", "US. · Board",
                    who + " ha disegnato sulla lavagna", who + " drew on the board", "noi");
            case "postit":
                return notice(en, "US. · Lavagna", "US. · Board",
                    who + " ti ha lasciato un post-it", who + " left you a sticky note", "noi");
            // La bacheca, fase 2 (27/11/2026): never the post-it's text.
            case "bacheca_postit":
                return notice(en, "US. · Preferiti", "US. · Favourites",
                    who + " ha scritto su un vostro preferito", who + " wrote on one of your favourites", "ricordi");
            case "challenge":
                return notice(en, "US. · La sfida della settimana", "US. · This week's challenge",
                    "C’è una nuova sfida per voi ♡", "There is a new challenge for you two ♡", "gioca");
            case "challenge_reminder":
                return notice(en, "US. · La sfida della settimana", "US. · This week's challenge",
                    "Domani è l’ultimo giorno per la sfida ♡", "Tomorrow is the last day for the challenge ♡", "gioca");
            case "challenge_photo":
                return notice(en, "US. · La sfida della settimana", "US. · This week's challenge",
                    who + " ha messo la sua foto: manca solo la tua", who + " added their photo: only yours is missing", "gioca");
            case "invite_reminder":
                return notice(en, "US.", "US.",
                    "Il vostro spazio vi aspetta: manda il codice alla tua persona ♡", "Your space is waiting: send the code to your person ♡", "oggi");
            // US vi ricorda (27/11/2026): a birthday is always the other person's.
            case "birthday_week":
                return notice(en, "US.", "US.",
                    "Tra una settimana è il compleanno " + diWhom + " ♡", who + "’s birthday is a week away ♡", "oggi");
            case "birthday":
                return notice(en, "US.", "US.",
                    "Oggi è il compleanno " + diWhom + " ♡", "Today is " + whom + "’s birthday ♡", "oggi");
            case "anniversary_week":
                return notice(en, "US.", "US.",
                    "Tra una settimana è il vostro anniversario ♡", "Your anniversary is a week away ♡", "oggi");
            case "year_ago":
                return notice(en, "US.", "US.",
                    "Un anno fa, oggi: un vostro ricordo ♡", "A year ago today: one of your memories ♡", "oggi");
            case "bacheca":
                return notice(en, "US. · Bacheca", "US. · Board",
                    "US vi ha appeso un ricordo in bacheca ♡", "US pinned a memory on your board ♡", "ricordi");
            // I richiami di US (14/12/2026): the approved lines that need only the name and the days.
            case "richiamo_risposta":
                return notice(en, "US.", "US.",
                    who + " ha risposto alla domanda di oggi. Manca solo la tua.", who + " answered today’s question. Only yours is missing.", "oggi");
            case "richiamo_foto":
                return notice(en, "US.", "US.",
                    who + " ha messo una foto nuova mentre non c’eri.", who + " added a new photo while you were away.", "ricordi");
            case "richiamo_postit":
                return notice(en, "US.", "US.",
                    "Sulla lavagna di Noi c’è un post-it " + diWhom + " per te.", "There is a sticky note from " + whom + " for you on the Us board.", "noi");
            case "richiamo_domanda":
                return notice(en, "US.", "US.",
                    (times >= 2 ? capital(days(times)) + " senza di te in US. " : "") + "Oggi " + whom + " e la domanda del giorno ti aspettano.",
                    (times >= 2 ? times + " days without you in US. " : "") + "Today " + whom + " and the question of the day are waiting for you.", "oggi");
            case "richiamo_ricordi":
                return notice(en, "US.", "US.",
                    (times >= 2 ? capital(days(times)) : "Tanti giorni") + " senza un ricordo. Anche una foto di stasera va bene.",
                    (times >= 2 ? times + " days" : "A while") + " without a memory. A photo from tonight will do.", "ricordi");
            case "richiamo_trovami":
                return notice(en, "US.", "US.",
                    "Tieni premuto il cuore in basso: il telefono " + diWhom + " vibra finché le vostre dita non si trovano.",
                    "Hold the heart at the bottom: " + whom + "’s phone vibrates until your fingers find each other.", "oggi");
            case "richiamo_capsula":
                return notice(en, "US.", "US.",
                    "Puoi chiudere una capsula per " + whom + ": la apre il giorno che scegli tu, alle 9.",
                    "You can seal a capsule for " + whom + ": it opens on the day you choose, at 9 am.", "oggi");
            case "richiamo_play_us":
                return notice(en, "US.", "US.",
                    "Play Us: una sfida al giorno da fare insieme, nello stesso momento. Stasera con " + whom + "?",
                    "Play Us: one challenge a day to play together, at the same time. Tonight with " + whom + "?", "gioca");
            case "richiamo_lasciato":
                return notice(en, "US.", "US.",
                    "Lascia " + aWhom + " qualcosa da trovare: un biglietto, una foto o un vocale. Lo apre appena entra in US.",
                    "Leave " + whom + " something to find: a note, a photo or a voice message. They open it as soon as they open US.", "oggi");
            // Come stai che conta (27/11/2026): the gesture to my Come stai, like a Ti penso.
            case "status_reply":
                return status(en, who + " ha risposto al tuo Come stai ♡", who + " answered how you are ♡");
            case "status_abbraccio":
                return status(en, who + ": Ti mando un abbraccio", who + ": Sending you a hug");
            case "status_riposati":
                return status(en, who + ": Riposati", who + ": Get some rest");
            case "status_respira":
                return status(en, who + ": Respira, ci sono io", who + ": Breathe, I’m here");
            case "status_cuore":
                return status(en, who + " ti manda un cuore ♡", who + " sends you a heart ♡");
            case "status_festa":
                return status(en, who + ": 🎉", who + ": 🎉");
            case "status_forza":
                return status(en, who + ": Forza!", who + ": You’ve got this!");
            case "status_spacca":
                return status(en, who + ": Spacca tutto!", who + ": Crush it!");
            case "status_buon_viaggio":
                return status(en, who + ": Buon viaggio", who + ": Safe travels");
            case "status_buon_appetito":
                return status(en, who + ": Buon appetito", who + ": Enjoy your meal");
            default:
                return new Notice(FALLBACK_TITLE, FALLBACK_BODY, "oggi");
        }
    }

    private static final String[] IT_NUMBERS = {"", "un", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci",
        "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove", "venti"};

    /** «due giorni», «dodici giorni», «35 giorni», like the server. */
    private static String days(int n) {
        return (n >= 2 && n <= 20 ? IT_NUMBERS[n] : String.valueOf(n)) + " giorni";
    }

    private static String capital(String value) {
        return value.isEmpty() ? value : value.substring(0, 1).toUpperCase(Locale.ROOT) + value.substring(1);
    }

    private static Notice status(boolean en, String bodyIt, String bodyEn) {
        return notice(en, "US. · Come stai", "US. · How are you", bodyIt, bodyEn, "oggi");
    }

    private static Notice notice(boolean en, String titleIt, String titleEn, String bodyIt, String bodyEn, String page) {
        return new Notice(en ? titleEn : titleIt, en ? bodyEn : bodyIt, page);
    }
}
