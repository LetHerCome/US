package com.usapp.widget;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure presentation models for the native widgets. They turn the semantic
 * snapshot plus "now" into what a widget shows and when it must next redraw.
 * Calendar maths always uses Europe/Rome civil days, exactly like the web
 * Countdown (countdown.js) and the server, never the phone's time zone.
 * Pure Java: unit-tested on the JVM.
 */
final class UsWidgetModels {
    static final ZoneId ROME = ZoneId.of("Europe/Rome");
    static final long DAY_MS = 86_400_000L;
    /** "Ricambiato · adesso" stays a minute; a tap on it starts a new burst at once. */
    static final long SENT_VISIBLE_MS = 60_000L;
    static final long FAILED_VISIBLE_MS = 10 * 60_000L;
    /** A "sending" older than this was interrupted (process killed). */
    static final long SENDING_STALE_MS = 45_000L;
    /**
     * Ti penso ×N dai widget (founder, 27/11/2026): taps in a row add up; the
     * Ti penso leaves this long after the last one, with all of them, like
     * the app's heart (app.js usThinkComboSend). Founder, 03/12/2026: «non mi
     * fa cliccare più volte»: 2 s (not 1.5) because a tap on the Home screen is
     * slower than on the app's heart, and no tap is ever refused any more.
     */
    static final long BURST_MS = 2_000L;
    /**
     * The server takes one widget Ti penso every 2.5 s per credential
     * (widget_send_think_internal, 'widget_action_rate_limited'): a burst
     * tapped right after another waits this long after the last send instead
     * of being refused. Measured from the device's own sentAt, written after
     * the server answered, so it is never early.
     */
    static final long SERVER_SPACING_MS = 2_600L;
    /** At most 99 taps in one Ti penso (shared_messages.think_taps): the 99th sends at once. */
    static final int MAX_TAPS = 99;

    private UsWidgetModels() {}

    /** Italian on Italian phones, English elsewhere (UsWidgetText). */
    private static String t(String it, String en) {
        return UsWidgetText.t(it, en);
    }

    static LocalDate romeToday(Instant now) {
        return now.atZone(ROME).toLocalDate();
    }

    static Instant nextRomeMidnight(Instant now) {
        ZonedDateTime next = now.atZone(ROME).toLocalDate().plusDays(1).atStartOfDay(ROME);
        return next.toInstant().plusSeconds(30);
    }

    /** Days together on the Rome civil calendar; -1 when unknown or in the future. */
    static long daysTogether(String startedOn, Instant now) {
        String clean = UsWidgetContract.civilDate(startedOn);
        if (clean.isEmpty()) return -1;
        long days = ChronoUnit.DAYS.between(LocalDate.parse(clean), romeToday(now));
        return days >= 0 ? days : -1;
    }

    static String dayUnit(long n) {
        return n == 1 ? t("giorno", "day") : t("giorni", "days");
    }

    // ---------- Countdown ----------

    static final class Countdown {
        boolean empty = true;
        String title = "";
        String style = "editorial";
        /** Static number ("12") when not ticking. */
        String value = "";
        String unit = "";
        String sub = "";
        /** True during the final period: render a native count-down chronometer. */
        boolean ticking = false;
        long remainingMs = 0;
        Instant nextChange = null;
        /** Pastello 2x2: the white label ("Mancano", "Ci siamo", "Insieme da"). */
        String label = "";
        /** Pastello 4x2: "Lisbona · 14 novembre". */
        String headline = "";
        /** Pastello 2x2: the italic line under the number ("giorni · Lisbona"). */
        String line = "";
        /** The bar and the 14 ticks: the last two weeks before the day (per mille);
         * for "Insieme da", the year towards the next anniversary. */
        int progress = 0;

        /** Of the 4x2's 14 ticks, how many are lit. */
        int ticks() { return Math.round(progress * 14 / 1000f); }
    }

    static final int TICKS = 14;

    /** The last two weeks before the day, per mille: 12 days left is 2 of 14. */
    static int fortnight(long daysLeft) {
        long passed = TICKS - Math.min(TICKS, Math.max(0, daysLeft));
        return (int) (passed * 1000 / TICKS);
    }

    static Countdown countdown(JSONObject snapshot, Instant now) {
        Countdown out = new Countdown();
        JSONObject c = UsWidgetContract.optObject(snapshot, "countdown");
        out.style = c.optString("style", "editorial");
        if (!c.optBoolean("active", false)) return out;
        String kind = c.optString("kind", "");
        String target = c.optString("target", "");
        String title = c.optString("title", "");
        if (kind.equals("together")) {
            long days = daysTogether(target, now);
            if (days < 0) return out;
            out.empty = false;
            out.title = title.isEmpty() ? t("Insieme da", "Together for") : title;
            out.value = Long.toString(days);
            out.unit = dayUnit(days);
            out.label = out.title;
            String since = italianDay(target);
            out.headline = since.isEmpty() ? out.title : t("Insieme dal ", "Together since ") + since;
            out.line = days == 1 ? t("giorno insieme", "day together") : t("giorni insieme", "days together");
            out.sub = t("insieme", "together");
            out.progress = (int) (Math.floorMod(days, 365L) * 1000 / 365);
            out.nextChange = nextRomeMidnight(now);
            return out;
        }
        if (title.isEmpty()) title = t("Il nostro momento", "Our moment");
        if (kind.equals("days")) {
            String clean = UsWidgetContract.civilDate(target);
            if (clean.isEmpty()) return out;
            long delta = ChronoUnit.DAYS.between(romeToday(now), LocalDate.parse(clean));
            long n = Math.max(0, delta);
            out.empty = false;
            out.title = title;
            out.value = Long.toString(n);
            out.unit = dayUnit(n);
            out.sub = delta <= 0 ? t("Ci siamo", "It’s here") : "";
            pastel(out, italianDay(clean), n, delta <= 0);
            out.nextChange = delta <= 0 ? null : nextRomeMidnight(now);
            return out;
        }
        if (kind.equals("clock")) {
            Instant at = UsWidgetContract.instant(target);
            if (at == null) return out;
            out.empty = false;
            out.title = title;
            String day = italianDay(at.atZone(ROME).toLocalDate().toString());
            long delta = at.toEpochMilli() - now.toEpochMilli();
            if (delta <= 0) {
                out.value = "00:00:00";
                out.sub = t("Ci siamo", "It’s here");
                pastel(out, day, 0, true);
                return out;
            }
            // Same rounding as the web display: whole seconds, rounded up.
            long seconds = (delta + 999) / 1000;
            long days = seconds / 86_400;
            if (days == 0) {
                out.ticking = true;
                out.remainingMs = delta;
                out.nextChange = at;
                pastel(out, day, 0, false);
                out.line = title;
                return out;
            }
            long hours = (seconds % 86_400) / 3600;
            out.value = Long.toString(days);
            out.unit = dayUnit(days);
            // The board's "4 ore · 21 minuti": hours only, so the widget redraws once an hour.
            out.sub = hours == 0 ? "" : hours == 1 ? t("1 ora", "1 hour") : hours + t(" ore", " hours");
            pastel(out, day, days, false);
            // Redraw when the hour figure changes, or when the final day starts.
            long untilHourChange = (seconds % 3600) * 1000L;
            if (untilHourChange == 0) untilHourChange = 3_600_000L;
            Instant hourChange = now.plusMillis(untilHourChange + 1000);
            Instant finalDay = at.minusMillis(DAY_MS - 1000);
            out.nextChange = hourChange.isBefore(finalDay) ? hourChange : finalDay;
            return out;
        }
        out.empty = true;
        return out;
    }

    /** Pastello labels of a Countdown towards a day: "Mancano", "Lisbona · 14 novembre". */
    private static void pastel(Countdown out, String day, long daysLeft, boolean arrived) {
        out.label = arrived ? t("Ci siamo", "It’s here") : t("Mancano", "To go");
        out.headline = day.isEmpty() ? out.title : out.title + " · " + day;
        out.line = out.unit.isEmpty() ? out.title : out.unit + " · " + out.title;
        out.progress = fortnight(daysLeft);
    }

    // ---------- Noi / Foto & Noi ----------

    static final class Daily {
        static final String NONE = "none";
        static final String STALE = "stale";
        final String question;
        final String state;
        Daily(String question, String state) { this.question = question; this.state = state; }
        boolean shown() { return !question.isEmpty(); }
        boolean partnerAnswered() { return "your_turn".equals(state) || "ready".equals(state); }
        boolean meAnswered() { return "waiting".equals(state) || "ready".equals(state); }
    }

    /** Each person's colour (ARGB): the app's, or rosa for me and lilla for the partner. */
    static int personColor(JSONObject snapshot, boolean me) {
        String hex = UsWidgetContract.optObject(UsWidgetContract.optObject(snapshot, "couple"), "colors").optString(me ? "me" : "partner", "");
        if (hex.length() == 7 && hex.charAt(0) == '#') {
            try { return 0xFF000000 | Integer.parseInt(hex.substring(1), 16); }
            catch (NumberFormatException ignored) {}
        }
        return me ? 0xFFFF7C96 : 0xFFA98BFF;
    }

    /** The question of the day while it is still the same day in Rome. */
    static Daily daily(JSONObject snapshot, Instant now) {
        JSONObject in = snapshot == null ? null : snapshot.optJSONObject("daily");
        if (in == null) return new Daily("", Daily.NONE);
        String state = in.optString("state", Daily.NONE);
        String date = in.optString("date", "");
        String question = in.optString("question", "");
        if (Daily.NONE.equals(state) || date.isEmpty() || question.isEmpty()) return new Daily("", Daily.NONE);
        if (!date.equals(romeToday(now).toString())) return new Daily("", Daily.STALE);
        return new Daily(question, state);
    }

    /** Batteria del partner: quieter after an hour, gone after a day. */
    static final long BATTERY_FRESH_MS = 60 * 60_000L;
    static final long BATTERY_VISIBLE_MS = 24 * 60 * 60_000L;
    static final int BATTERY_LOW = 20;

    static final class Couple {
        String names = "";
        long days = -1;
        String frame = "";
        String todayInvitation = "";
        String distanceText = "";
        boolean distanceStale = false;
        /** "meno di 3 km": closer than the app writes a number for. */
        boolean distanceNear = false;
        /** "aggiornato 10 min fa"; "" when unknown or a week old. */
        String distanceAgo = "";
        Instant distanceNextChange = null;
        /** The partner's battery, -1 when unknown or older than a day. */
        int batteryLevel = -1;
        boolean batteryCharging = false;
        boolean batteryOld = false;
        /** When the battery goes quiet or disappears. */
        Instant batteryNextChange = null;
        Instant nextChange = null;

        boolean batteryShown() { return batteryLevel >= 0; }
        /** Phosphor glyph, same thresholds as the app (partner-battery.js). */
        String batteryGlyph() {
            if (batteryCharging) return "charging";
            if (batteryLevel <= BATTERY_LOW) return "low";
            return batteryLevel <= 60 ? "medium" : "high";
        }
        boolean batteryLow() { return batteryShown() && !batteryCharging && batteryLevel <= BATTERY_LOW; }
    }

    /** A tiny rotating invitation, not a fabricated question or fake game state.
     * Every invitation opens the EXISTING Gioca hub; nothing is sent by the widget. */
    static String noiInvitation(Instant now) {
        String[] invitations = {
            t("Un momento per voi", "A moment for you two"),
            t("Una domanda per voi", "A question for you two"),
            t("Giocate un po'", "Play a little"),
            t("Scopritevi ancora", "Discover each other again")
        };
        int index = (int) Math.floorMod(romeToday(now).toEpochDay(), (long) invitations.length);
        return invitations[index];
    }

    static Couple couple(JSONObject snapshot, Instant now) {
        Couple out = new Couple();
        out.todayInvitation = noiInvitation(now);
        JSONObject c = UsWidgetContract.optObject(snapshot, "couple");
        JSONArray names = c.optJSONArray("names");
        if (names != null && names.length() == 2) out.names = names.optString(0) + " + " + names.optString(1);
        else if (names != null && names.length() == 1) out.names = names.optString(0);
        out.days = daysTogether(c.optString("startedOn", ""), now);
        out.frame = c.optString("frame", "");
        out.distanceText = c.optString("distanceText", "");
        out.distanceStale = "stale".equals(c.optString("distanceState", ""));
        out.distanceNear = c.optBoolean("distanceNear", false);
        Instant distanceAt = UsWidgetContract.instant(c.optString("distanceAt", ""));
        String ago = bubbleAgo(distanceAt, now);
        out.distanceAgo = ago.isEmpty() ? "" : ago.equals(justNow()) ? t("aggiornato ora", "updated now") : t("aggiornato ", "updated ") + ago;
        if (!ago.isEmpty()) out.distanceNextChange = bubbleNextChange(distanceAt, now);
        int level = c.optInt("batteryLevel", -1);
        Instant at = UsWidgetContract.instant(c.optString("batteryAt", ""));
        if (level >= 0 && level <= 100 && at != null) {
            long age = Math.max(0L, Duration.between(at, now).toMillis());
            if (age < BATTERY_VISIBLE_MS) {
                out.batteryLevel = level;
                out.batteryCharging = c.optBoolean("batteryCharging", false);
                out.batteryOld = age >= BATTERY_FRESH_MS;
                out.batteryNextChange = at.plusMillis(out.batteryOld ? BATTERY_VISIBLE_MS : BATTERY_FRESH_MS);
            }
        }
        out.nextChange = nextRomeMidnight(now);
        return out;
    }

    // ---------- Ti penso ----------

    /**
     * Pastello (founder, 02/11/2026): the partner's last thought ("Bea ti ha
     * pensato · 2 min fa", "Ricambia"); a tap turns it at once into
     * "Ricambiato · adesso" and the send goes behind; "Ancora" sends again.
     */
    static final class Think {
        String line = "";
        String when = "";
        String cta = "";
        /** Under a short "Apri US": what for, so the line is never cut. */
        String hint = "";
        /** Heart tap sends; otherwise it opens US. */
        boolean canSend = false;
        /** A tap right now would be ignored (in flight or just tapped). */
        boolean busy = false;
        /** Just tapped: the heart button is full rosa, "adesso". */
        boolean done = false;
        /** The other person's name, as the app shows it. */
        String partner = "";
        /** Ti penso ×N: taps are adding up, the send leaves after the last one. */
        boolean counting = false;
        /** The taps of the burst being counted, sent or just sent (1..99). */
        int taps = 1;
        /** The taps of their last Ti penso (1..99): «Bea ti ha pensato 5 volte». */
        int receivedTaps = 1;
        Instant nextChange = null;
    }

    /** The taps of an action or a snapshot: a whole number 1..99, anything else 1. */
    static int taps(JSONObject from, String key) {
        return from == null ? 1 : UsWidgetContract.taps(from.opt(key));
    }

    /** "Inviato ×5": the number only when there were several. */
    static String times(int taps) {
        return taps > 1 ? " ×" + taps : "";
    }

    /**
     * @param action native action state: status (idle|sending|sent|failed|unauthorized|rate_limited), at, sentAt, reply
     * @param hasCredential the device-scoped send credential exists for this account
     */
    static Think think(JSONObject snapshot, JSONObject action, boolean hasCredential, Instant now) {
        Think out = new Think();
        // cta is a state for the renderer, never shown: it stays the same in every language.
        if (snapshot == null) {
            out.line = t("Apri US", "Open US");
            out.hint = t("per collegarlo", "to connect it");
            out.cta = "Apri";
            return out;
        }
        JSONObject t = UsWidgetContract.optObject(snapshot, "think");
        String partner = t.optString("partnerName", "").trim();
        out.partner = partner;
        String who = partner.isEmpty() ? t("L’altra persona", "Your person") : partner;
        String status = action == null ? "idle" : action.optString("status", "idle");
        Instant actionAt = action == null ? null : UsWidgetContract.instant(action.optString("at", ""));
        long sinceAction = actionAt == null ? Long.MAX_VALUE : Math.max(0, now.toEpochMilli() - actionAt.toEpochMilli());

        if (!hasCredential || status.equals("unauthorized")) {
            out.line = t("Apri US", "Open US");
            out.hint = t("per riattivare l’invio", "to turn sending back on");
            out.cta = "Apri";
            return out;
        }
        out.canSend = true;
        out.taps = taps(action, "taps");
        // Ti penso ×N: the taps add up on the heart; another tap adds one more.
        // Until RETRY_SAME_ACTION_MS the burst is still owed (the tick sends it
        // if the process died before the send); then it is a failed send.
        if (status.equals("counting") && actionAt != null && sinceAction < RETRY_SAME_ACTION_MS) {
            out.done = true;
            out.counting = true;
            out.line = "×" + out.taps;
            out.when = t("tocca ancora", "tap again");
            out.cta = "Ancora";
            Instant due = burstFlushAt(action);
            out.nextChange = due != null && due.isAfter(now) ? due.plusMillis(500) : actionAt.plusMillis(RETRY_SAME_ACTION_MS);
            return out;
        }
        boolean sending = status.equals("sending") && sinceAction < SENDING_STALE_MS;
        if (sending || (status.equals("sent") && sinceAction < SENT_VISIBLE_MS)) {
            // Shown the moment the heart is tapped, before the server answers.
            out.done = true;
            out.line = (action.optBoolean("reply", false) ? t("Ricambiato", "Sent one back") : t("Inviato", "Sent")) + times(out.taps);
            out.when = t("adesso", "now");
            out.cta = "Ancora";
            // 03/12/2026: a tap now is never ignored, it starts the next burst.
            out.busy = false;
            out.nextChange = actionAt.plusMillis(sending ? SENDING_STALE_MS : SENT_VISIBLE_MS);
            return out;
        }
        boolean lost = (status.equals("sending") && sinceAction >= SENDING_STALE_MS) || status.equals("counting");
        if ((status.equals("failed") || lost) && actionAt != null && sinceAction < FAILED_VISIBLE_MS) {
            out.line = t("Non è partito", "Didn’t send");
            out.cta = "Riprova";
            out.nextChange = actionAt.plusMillis(FAILED_VISIBLE_MS);
            return out;
        }
        if (status.equals("rate_limited") && sinceAction < FAILED_VISIBLE_MS) {
            out.line = t("Un attimo di pausa", "Just a moment");
            out.cta = "Riprova";
            out.nextChange = actionAt.plusMillis(FAILED_VISIBLE_MS);
            return out;
        }

        Instant received = UsWidgetContract.instant(t.optString("lastReceivedAt", ""));
        if (unanswered(t, action)) {
            // Ti penso ×N (27/11/2026): «Bea ti ha pensato 5 volte».
            out.receivedTaps = taps(t, "lastReceivedTaps");
            out.line = t(who + " ti ha pensato" + (out.receivedTaps > 1 ? " " + out.receivedTaps + " volte" : ""),
                who + " thought of you" + (out.receivedTaps > 1 ? " " + out.receivedTaps + " times" : ""));
            out.when = bubbleAgo(received, now);
            out.cta = "Ricambia";
            if (!out.when.isEmpty()) out.nextChange = bubbleNextChange(received, now);
            return out;
        }
        out.line = partner.isEmpty() ? t("Manda un pensiero", "Send a Thinking of you") : t("Pensa a ", "Think of ") + partner;
        out.cta = "Ti penso";
        return out;
    }

    /**
     * "Ricambia" only while the partner's thought is the latest one and still
     * unanswered (a thought or a reaction answers it, a widget send too).
     */
    static boolean unanswered(JSONObject think, JSONObject action) {
        Instant received = UsWidgetContract.instant(think.optString("lastReceivedAt", ""));
        Instant sent = UsWidgetContract.instant(think.optString("lastSentAt", ""));
        Instant nativeSent = action == null ? null : UsWidgetContract.instant(action.optString("sentAt", ""));
        if (nativeSent != null && (sent == null || nativeSent.isAfter(sent))) sent = nativeSent;
        Instant answered = UsWidgetContract.instant(think.optString("lastAnsweredAt", ""));
        return received != null
            && (sent == null || received.isAfter(sent))
            && (answered == null || received.isAfter(answered));
    }

    /**
     * Ti penso B (founder, 14/12/2026, tavola L2zSBMXUVhYHJ6FEbdPQTh): their
     * avatar with the face of the moment, and under it three short lines. The
     * name is never inside a sentence (a long one would cut the sentence): it
     * has a line of its own, the rest goes above or below it. The heart in
     * the corner counts the taps, then says the burst has left.
     */
    static final class ThinkFace {
        /** The small line above the name: «Pensa a», «5 min fa». */
        String over = "";
        /** The bold line: their name, or what is happening («Tocca ancora», «Inviato ×10»). */
        String name = "";
        /** The small line below: how they are, «ti ha pensato 5 volte», «adesso». */
        String under = "";
        /** idle | count | sent | got | retry | open. */
        String heart = "idle";
        /** The taps on the heart while it counts. */
        int count = 0;
    }

    /** @param theirStatus their Come stai as the widgets write it («felice · da 1 ora»), "" when nothing is said */
    static ThinkFace thinkFace(Think model, String theirStatus) {
        ThinkFace out = new ThinkFace();
        if (!model.canSend) {
            out.heart = "open";
            out.name = model.line;
            out.under = model.hint;
            return out;
        }
        if (model.counting) {
            out.heart = "count";
            out.count = model.taps;
            out.name = t("Tocca ancora", "Tap again");
            out.under = t("parte quando ti fermi", "it leaves when you stop");
            return out;
        }
        if (model.done) {
            out.heart = "sent";
            out.name = model.line;
            out.under = model.when;
            return out;
        }
        if (model.cta.equals("Riprova")) {
            out.heart = "retry";
            out.name = model.line;
            out.under = t("tocca per riprovare", "tap to try again");
            return out;
        }
        if (model.cta.equals("Ricambia")) {
            out.heart = "got";
            out.over = model.when;
            out.name = model.partner.isEmpty() ? t("La tua persona", "Your person") : model.partner;
            out.under = model.receivedTaps > 1
                ? t("ti ha pensato " + model.receivedTaps + " volte", "thought of you " + model.receivedTaps + " times")
                : t("ti ha pensato", "thought of you");
            return out;
        }
        if (model.partner.isEmpty()) {
            out.name = model.line;
        } else {
            out.over = t("Pensa a", "Think of");
            out.name = model.partner;
        }
        out.under = theirStatus == null ? "" : theirStatus;
        return out;
    }

    /**
     * How many times the two of you thought of each other today (Rome day): the
     * app's count plus the widget's own sends after it. -1 when nothing knows.
     */
    static int thinkCount(JSONObject snapshot, int widgetSendsAfter, Instant now) {
        JSONObject t = snapshot == null ? null : snapshot.optJSONObject("think");
        String date = t == null ? "" : t.optString("todayDate", "");
        if (date.isEmpty()) return widgetSendsAfter > 0 ? widgetSendsAfter : -1;
        int app = date.equals(romeToday(now).toString()) ? Math.max(0, t.optInt("todayCount", 0)) : 0;
        return app + Math.max(0, widgetSendsAfter);
    }

    /** The picker's previews are redrawn at most this often (Android limits the calls). */
    static final long PREVIEW_EVERY_MS = 6 * 3_600_000L;

    /**
     * Whether the widget picker's previews (Android 15+, the couple's own
     * widgets with their avatars) are to be redrawn: the account changed (at
     * once, also to remove them at sign-out), or six hours went by.
     */
    static boolean previewDue(long lastMs, String lastOwner, String owner, long nowMs) {
        String before = lastOwner == null ? "" : lastOwner, current = owner == null ? "" : owner;
        if (!before.equals(current)) return true;
        if (current.isEmpty()) return false;
        return lastMs <= 0 || nowMs - lastMs >= PREVIEW_EVERY_MS || lastMs > nowMs;
    }

    /** «oggi 12 tra voi»: the thoughts of the two of you today, on the wide Ti penso. */
    static String thinkToday(int count) {
        return t("oggi " + count + " tra voi", count + " today between you");
    }

    static String ago(long minutes) {
        if (minutes < 60) return t("poco fa", "a little while ago");
        if (minutes < 120) return t("1 ora fa", "1 hour ago");
        if (minutes < 1440) return (minutes / 60) + t(" ore fa", " hours ago");
        long days = minutes / 1440;
        return days == 1 ? t("ieri", "yesterday") : days + t(" giorni fa", " days ago");
    }

    /** When the relative label next changes; coarse beyond one hour. */
    static Instant nextAgoChange(Instant from, Instant now) {
        long minutes = Math.max(0, Duration.between(from, now).toMinutes());
        if (minutes < 60) return from.plus(60, ChronoUnit.MINUTES).plusSeconds(1);
        if (minutes < 1440) return from.plus((minutes / 60 + 1) * 60, ChronoUnit.MINUTES).plusSeconds(1);
        return nextRomeMidnight(now);
    }

    // ---------- Relative times, shared by the widgets ----------

    static final long BUBBLE_VISIBLE_MS = 7 * DAY_MS;

    /** "proprio ora", then 5-minute steps in the first hour; "" after a week. */
    static String bubbleAgo(Instant at, Instant now) {
        if (at == null) return "";
        long ms = now.toEpochMilli() - at.toEpochMilli();
        // A couple of minutes of clock skew between phone and server is "now".
        if (ms < -120_000L || ms >= BUBBLE_VISIBLE_MS) return "";
        long minutes = Math.max(0, ms / 60_000L);
        if (minutes < 5) return justNow();
        if (minutes < 60) return (minutes / 5 * 5) + t(" min fa", " min ago");
        if (minutes < 120) return t("1 ora fa", "1 hour ago");
        if (minutes < 1440) return (minutes / 60) + t(" ore fa", " hours ago");
        if (minutes < 2880) return t("ieri", "yesterday");
        return (minutes / 1440) + t(" giorni fa", " days ago");
    }

    static String justNow() {
        return t("proprio ora", "just now");
    }

    /** When bubbleAgo next changes: every 5 minutes, then hourly, then daily. */
    static Instant bubbleNextChange(Instant at, Instant now) {
        long minutes = Math.max(0, Duration.between(at, now).toMinutes());
        long step = minutes < 60 ? 5 : minutes < 1440 ? 60 : 1440;
        return at.plus((minutes / step + 1) * step, ChronoUnit.MINUTES);
    }

    // ---------- Foto & giorni (Pastello) ----------

    /** The photo shown now: Oggi's of this hour, then of the next two, with US closed. */
    static final class PhotoSlot {
        String key = "";
        String takenOn = "";
        String label = "";
        int index = 0;
        int count = 0;
        Instant nextChange = null;
        boolean ready() { return !key.isEmpty(); }
    }

    static PhotoSlot photoSlot(JSONObject snapshot, Instant now) {
        PhotoSlot out = new PhotoSlot();
        JSONObject photo = UsWidgetContract.optObject(snapshot, "photo");
        if (!"ready".equals(photo.optString("state")) || photo.optString("key", "").isEmpty()) return out;
        JSONArray next = photo.optJSONArray("next");
        out.count = 1 + (next == null ? 0 : next.length());
        Instant hour = UsWidgetContract.instant(photo.optString("hour", ""));
        long elapsed = hour == null ? 0 : Math.floorDiv(now.toEpochMilli() - hour.toEpochMilli(), 3_600_000L);
        out.index = (int) Math.max(0, Math.min(out.count - 1, elapsed));
        JSONObject current = out.index == 0 ? photo : next.optJSONObject(out.index - 1);
        out.key = current.optString("key", "");
        out.takenOn = current.optString("takenOn", "");
        out.label = current.optString("label", "");
        if (hour != null && out.index < out.count - 1) out.nextChange = hour.plusSeconds(3600L * (out.index + 1));
        return out;
    }

    private static final String[] MONTHS = { "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
        "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre" };
    private static final String[] MONTHS_EN = { "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December" };

    // ---------- Come stai ----------

    /** The founder's twelve (02/11/2026): key, emoji, masculine, feminine, undeclined. Same as member-status.js. */
    static final String[][] STATUSES = {
        { "innamorato", "🥰", "innamorato", "innamorata", "col cuore pieno" },
        { "felice", "😊", "felice", "felice", "felice" },
        { "stanco", "😴", "stanco", "stanca", "senza energie" },
        { "giu", "😔", "giù", "giù", "giù" },
        { "nervoso", "😤", "nervoso", "nervosa", "nervi tesi" },
        { "malato", "🤒", "non sto bene", "non sto bene", "non sto bene" },
        { "festa", "🥳", "in festa", "in festa", "in festa" },
        { "lavoro", "💼", "al lavoro", "al lavoro", "al lavoro" },
        { "studio", "📚", "sui libri", "sui libri", "sui libri" },
        { "palestra", "🏋️", "in palestra", "in palestra", "in palestra" },
        { "viaggio", "🚗", "in viaggio", "in viaggio", "in viaggio" },
        { "tavola", "🍝", "a tavola", "a tavola", "a tavola" }
    };

    /** The same twelve in English (i18n-en.js): key, for him or her, undeclined. */
    static final String[][] STATUSES_EN = {
        { "innamorato", "in love", "with a full heart" },
        { "felice", "happy", "happy" },
        { "stanco", "tired", "out of energy" },
        { "giu", "down", "down" },
        { "nervoso", "on edge", "on edge" },
        { "malato", "not feeling well", "not feeling well" },
        { "festa", "celebrating", "celebrating" },
        { "lavoro", "at work", "at work" },
        { "studio", "studying", "studying" },
        { "palestra", "at the gym", "at the gym" },
        { "viaggio", "travelling", "travelling" },
        { "tavola", "eating", "eating" }
    };

    static final class StatusPerson {
        boolean shown = false;
        String emoji = "";
        /** "innamorata · da 1 ora". */
        String line = "";
        Instant nextChange = null;
    }

    /** One member's state, while its twelve hours last. */
    static StatusPerson statusPerson(JSONObject in, Instant now) {
        StatusPerson out = new StatusPerson();
        String key = in.optString("status", "");
        Instant at = UsWidgetContract.instant(in.optString("at", ""));
        Instant until = UsWidgetContract.instant(in.optString("until", ""));
        if (at == null || until == null || !now.isBefore(until)) return out;
        for (int i = 0; i < STATUSES.length; i++) {
            String[] s = STATUSES[i];
            if (!s[0].equals(key)) continue;
            String form = in.optString("form", "");
            String word = form.equals("m") ? s[2] : form.equals("f") ? s[3] : s[4];
            if (!UsWidgetText.italian()) word = STATUSES_EN[i][form.equals("m") || form.equals("f") ? 1 : 2];
            out.shown = true;
            out.emoji = s[1];
            out.line = word + " · " + statusSince(at, now);
            Instant step = bubbleNextChange(at, now);
            out.nextChange = step.isBefore(until) ? step : until;
            return out;
        }
        return out;
    }

    /** "proprio ora", "da 10 min", "da 1 ora", "da 3 ore" (5-minute steps in the first hour). */
    static String statusSince(Instant at, Instant now) {
        long minutes = Math.max(0, Duration.between(at, now).toMinutes());
        if (minutes < 5) return justNow();
        if (minutes < 60) return t("da " + (minutes / 5 * 5) + " min", "for " + (minutes / 5 * 5) + " min");
        if (minutes < 120) return t("da 1 ora", "for 1 hour");
        return t("da " + (minutes / 60) + " ore", "for " + (minutes / 60) + " hours");
    }

    // ---------- Ricordi a pila ----------

    static final class Memories {
        boolean shown = false;
        /** "Un anno fa" on the very day, "I più recenti"; "" once that day is over. */
        String pill = "";
        /** The place or the caption; the day when there is neither. */
        String title = "";
        /** 4x2: "12 ottobre · 8 foto". */
        String line = "";
        /** 2x2: "12 ott", beside the title. */
        String shortDate = "";
        int stack = 0;
        Instant nextChange = null;
    }

    private static final String[] SHORT_MONTHS = { "gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic" };
    private static final String[] SHORT_MONTHS_EN = { "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };

    static Memories memories(JSONObject snapshot, Instant now) {
        Memories out = new Memories();
        JSONObject in = UsWidgetContract.optObject(snapshot, "memories");
        String date = UsWidgetContract.civilDate(in.optString("date", ""));
        if (!"ready".equals(in.optString("state", "")) || date.isEmpty()) return out;
        out.shown = true;
        out.stack = Math.max(1, Math.min(3, in.optInt("stack", 1)));
        String label = in.optString("label", "");
        if (in.optBoolean("anniversary", false)) {
            // "Un anno fa" is true only on that day: at midnight the label goes.
            boolean today = in.optString("day", "").equals(romeToday(now).toString());
            out.pill = today ? label : "";
            if (today) out.nextChange = nextRomeMidnight(now);
        } else {
            out.pill = label;
        }
        String day = italianDay(date);
        String title = in.optString("title", "").trim();
        int count = in.optInt("count", 0);
        String photos = count <= 0 ? "" : t(count + " foto", count == 1 ? "1 photo" : count + " photos");
        out.title = title.isEmpty() ? day : title;
        out.line = title.isEmpty() ? photos : photos.isEmpty() ? day : day + " · " + photos;
        LocalDate parsed = LocalDate.parse(date);
        String[] shortMonths = UsWidgetText.italian() ? SHORT_MONTHS : SHORT_MONTHS_EN;
        out.shortDate = title.isEmpty() ? "" : parsed.getDayOfMonth() + " " + shortMonths[parsed.getMonthValue() - 1];
        return out;
    }

    // ---------- Lavagna ----------

    /** The last drawing on the couple's board: who drew last and how long ago. */
    static final class Lavagna {
        /** There is a drawing (its two pictures come from US). */
        boolean shown = false;
        /** Connected, nothing on the board yet. */
        boolean empty = false;
        /** "Bea · 5 min fa"; only the time when the author left the couple. */
        String line = "";
        /** The two halves of the line, apart (the names rule, 14/12/2026: only the name may be cut). */
        String who = "", when = "";
        Instant nextChange = null;
    }

    static Lavagna lavagna(JSONObject snapshot, Instant now) {
        Lavagna out = new Lavagna();
        if (snapshot == null) return out;
        JSONObject in = UsWidgetContract.optObject(snapshot, "lavagna");
        if (!"ready".equals(in.optString("state", ""))) {
            out.empty = true;
            return out;
        }
        out.shown = true;
        String by = in.optString("by", "");
        String partner = UsWidgetContract.optObject(snapshot, "think").optString("partnerName", "").trim();
        String who = by.equals("me") ? t("Tu", "You") : by.equals("partner") ? (partner.isEmpty() ? t("La tua persona", "Your person") : partner) : "";
        Instant at = UsWidgetContract.instant(in.optString("at", ""));
        String when = bubbleAgo(at, now);
        out.line = who.isEmpty() ? when : when.isEmpty() ? who : who + " · " + when;
        out.who = who;
        out.when = when;
        if (!when.isEmpty()) out.nextChange = bubbleNextChange(at, now);
        return out;
    }

    /** "21 aprile" ("21 April" in English); "" for anything that is not a civil date. */
    static String italianDay(String civil) {
        String clean = UsWidgetContract.civilDate(civil);
        if (clean.isEmpty()) return "";
        LocalDate day = LocalDate.parse(clean);
        return day.getDayOfMonth() + " " + (UsWidgetText.italian() ? MONTHS : MONTHS_EN)[day.getMonthValue() - 1];
    }

    /** "dal 21 aprile · Lisbona, 12 ottobre": since when, and where and when the photo is. */
    static String photoLine(JSONObject snapshot, PhotoSlot slot) {
        String since = italianDay(UsWidgetContract.optObject(snapshot, "couple").optString("startedOn", ""));
        String when = italianDay(slot.takenOn);
        String photo = slot.label.isEmpty() ? when : when.isEmpty() ? slot.label : slot.label + ", " + when;
        String head = since.isEmpty() ? "" : t("dal ", "since ") + since;
        return head.isEmpty() ? photo : photo.isEmpty() ? head : head + " · " + photo;
    }

    // ---------- Messaggio ----------

    /** The partner's last Ti penso, or the Lasciato per te still closed, whichever is newer. */
    static final class Message {
        boolean empty = true;
        String text = "";
        /** Pastello 4x2: "la scopri solo dentro US". */
        String hint = "";
        /** "10 min fa"; empty when it would be older than a week. */
        String when = "";
        /** us://widget/<destination>: the envelope, or just US. */
        String destination = "message";
        Instant nextChange = null;
    }

    /**
     * Lasciato per te, Pastello (02/11/2026): the envelope still closed for
     * me, only its kind and how long ago. The Ti penso has its own widget.
     */
    static Message message(JSONObject snapshot, Instant now) {
        Message out = new Message();
        if (snapshot == null) {
            // Short enough for the 2x2 bubble (two lines), never cut.
            out.text = t("Apri US per collegarlo", "Open US to connect it");
            return out;
        }
        JSONObject left = UsWidgetContract.optObject(snapshot, "left");
        Instant at = UsWidgetContract.instant(left.optString("at", ""));
        String kind = left.optString("kind", "");
        if (kind.isEmpty() || at == null) {
            out.text = t("Il prossimo Lasciato per te arriverà qui", "Your next Left for you will show up here");
            return out;
        }
        out.empty = false;
        String noun = leftNoun(kind);
        out.text = t("Ti ha lasciato ", "Left you ") + noun;
        out.hint = t((noun.startsWith("una ") ? "la" : "lo") + " scopri solo dentro US", "you’ll only see it inside US");
        out.destination = "message/left";
        out.when = bubbleAgo(at, now);
        if (!out.when.isEmpty()) out.nextChange = bubbleNextChange(at, now);
        return out;
    }

    static String leftNoun(String kind) {
        switch (kind) {
            case "photo": return t("una foto", "a photo");
            case "audio": return t("un vocale", "a voice message");
            case "video": return t("un video", "a video");
            case "music": return t("una canzone", "a song");
            default: return t("un messaggio", "a message");
        }
    }

    static final long RETRY_SAME_ACTION_MS = 2 * 60_000L;

    /**
     * Ti penso ×N: what one more tap does to the action state. A burst still
     * open (counting, under RETRY_SAME_ACTION_MS) gets one more tap with the
     * same id; otherwise a new burst of 1 starts (a retry after a failed send
     * keeps the id, actionIdFor). The taps stop at MAX_TAPS.
     */
    static final class Tap {
        String actionId;
        int taps;
        /** The burst answers their thought («Ricambiato»), fixed at its first tap. */
        boolean reply;
        /** The 99th tap: the send leaves at once. */
        boolean full;
    }

    static Tap tap(JSONObject previous, boolean replyIfNew, Instant now) {
        Tap out = new Tap();
        String status = previous == null ? "" : previous.optString("status", "");
        Instant at = previous == null ? null : UsWidgetContract.instant(previous.optString("at", ""));
        String id = previous == null ? "" : previous.optString("actionId", "");
        boolean open = status.equals("counting") && at != null && !at.isAfter(now)
            && now.toEpochMilli() - at.toEpochMilli() < RETRY_SAME_ACTION_MS && isUuid(id);
        if (open) {
            out.actionId = id;
            out.taps = Math.min(MAX_TAPS, taps(previous, "taps") + 1);
            out.reply = previous.optBoolean("reply", false);
        } else {
            out.actionId = actionIdFor(previous, now);
            out.taps = 1;
            out.reply = replyIfNew;
        }
        out.full = out.taps >= MAX_TAPS;
        return out;
    }

    /**
     * The burst may leave: still counting, this burst, and quiet for
     * BURST_MS since its last tap (a later tap sets its own time). force: the
     * 99th tap. The tick after the process died does not force: it may come
     * while a newer burst is still being tapped.
     */
    static boolean burstDue(JSONObject action, String actionId, boolean force, Instant now) {
        if (action == null || !"counting".equals(action.optString("status", ""))) return false;
        if (actionId != null && !actionId.equals(action.optString("actionId", ""))) return false;
        Instant at = UsWidgetContract.instant(action.optString("at", ""));
        if (at == null || !isUuid(action.optString("actionId", ""))) return false;
        long since = now.toEpochMilli() - at.toEpochMilli();
        if (since >= RETRY_SAME_ACTION_MS) return false;
        // Even the 99th tap waits for the server's spacing after the last send.
        if (spacingLeft(action, now) > 50) return false;
        return force || since >= BURST_MS - 50;
    }

    /** How long the burst must still wait for the server's spacing after the last send (0: none). */
    static long spacingLeft(JSONObject action, Instant now) {
        Instant sent = action == null ? null : UsWidgetContract.instant(action.optString("sentAt", ""));
        if (sent == null || sent.isAfter(now)) return 0;
        return Math.max(0, SERVER_SPACING_MS - (now.toEpochMilli() - sent.toEpochMilli()));
    }

    /** The taps are over and the burst only waits for the server's spacing. */
    static boolean onlySpacingLeft(JSONObject action, Instant now) {
        if (action == null || !"counting".equals(action.optString("status", ""))) return false;
        Instant at = UsWidgetContract.instant(action.optString("at", ""));
        if (at == null) return false;
        long since = now.toEpochMilli() - at.toEpochMilli();
        return since >= BURST_MS - 50 && since < RETRY_SAME_ACTION_MS && spacingLeft(action, now) > 50;
    }

    /** When the counting burst may leave: BURST_MS after its last tap, and not before the server's spacing. */
    static Instant burstFlushAt(JSONObject action) {
        if (action == null || !"counting".equals(action.optString("status", ""))) return null;
        Instant at = UsWidgetContract.instant(action.optString("at", ""));
        if (at == null) return null;
        Instant due = at.plusMillis(BURST_MS);
        Instant sent = UsWidgetContract.instant(action.optString("sentAt", ""));
        if (sent != null) {
            Instant spaced = sent.plusMillis(SERVER_SPACING_MS);
            if (spaced.isAfter(due)) due = spaced;
        }
        return due;
    }

    /** Milliseconds until the counting burst may leave (0 when it may leave now). */
    static long burstDelay(JSONObject action, boolean force, Instant now) {
        long spacing = spacingLeft(action, now);
        if (force) return spacing;
        Instant due = burstFlushAt(action);
        return due == null ? 0 : Math.max(spacing, Math.max(0, due.toEpochMilli() - now.toEpochMilli()));
    }

    /** Still being tapped: a later tap's timer will send the burst. */
    static boolean burstWaiting(JSONObject action, Instant now) {
        if (action == null || !"counting".equals(action.optString("status", ""))) return false;
        Instant at = UsWidgetContract.instant(action.optString("at", ""));
        if (at == null || now.toEpochMilli() - at.toEpochMilli() >= RETRY_SAME_ACTION_MS) return false;
        return now.toEpochMilli() - at.toEpochMilli() < BURST_MS - 50 || spacingLeft(action, now) > 50;
    }

    /**
     * A retry right after a failed or interrupted send reuses the action id:
     * the server then answers "duplicate" instead of sending a second thought.
     */
    static String actionIdFor(JSONObject previous, Instant now) {
        if (previous != null) {
            String status = previous.optString("status", "");
            Instant at = UsWidgetContract.instant(previous.optString("at", ""));
            String id = previous.optString("actionId", "");
            // A burst still being counted (or owed) keeps its id too: Ti penso ×N.
            // A send still in flight does not (03/12/2026): a tap while it travels
            // is the next burst, with its own id; only an interrupted one is retried.
            long since = at == null ? Long.MAX_VALUE : now.toEpochMilli() - at.toEpochMilli();
            boolean interrupted = status.equals("sending") && since >= SENDING_STALE_MS;
            boolean retryable = status.equals("failed") || interrupted || status.equals("rate_limited") || status.equals("counting");
            if (retryable && at != null && since < RETRY_SAME_ACTION_MS && isUuid(id)) return id;
        }
        return UUID.randomUUID().toString();
    }

    private static boolean isUuid(String value) {
        try { return UUID.fromString(value).toString().equals(value); }
        catch (Exception ignored) { return false; }
    }
}
