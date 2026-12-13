package com.usapp.pushsupport;

/**
 * Trovami (founder, 13/12/2026; ex Toccatevi): the other person has a finger on
 * the Trovami page and calls you. On Android the phone «vibra 25–30 s come una
 * chiamata»: a channel of its own whose vibration repeats (FLAG_INSISTENT) until
 * the notification is touched, or for 30 s at most. No new permission, no full
 * screen, no ConnectionService.
 *
 * Pure Java (no Android types) so the rules are tested on the JVM.
 */
public final class UsTrovami {
    /** A new id: a channel's vibration cannot change once it exists. */
    public static final String CHANNEL = "us_trovami";
    /** The Toccatevi channel of the first 1.7.0 builds (heartbeat once, 1.4 s): deleted. */
    public static final String OLD_CHANNEL = "us_touch";
    /** It rings for 30 s at most, then the notification goes. */
    public static final long RING_MS = 30_000L;
    /** A call the server sent more than a minute ago means nothing: not shown. */
    public static final long STALE_MS = 60_000L;
    /** Two beats and a pause, like a heart; FLAG_INSISTENT repeats it. */
    public static final long[] RING = { 0, 120, 110, 200, 650 };
    private static final int MAX_DIGITS = 15;

    private UsTrovami() {}

    public static String channelName(boolean en) {
        return en ? "Find me" : "Trovami";
    }

    public static String channelDescription(boolean en) {
        return en ? "Your person is looking for you: the phone vibrates like a call for 30 seconds."
            : "La tua persona ti cerca: il telefono vibra come una chiamata per 30 secondi.";
    }

    /** FCM t: when the server sent the call, ms, digits only; 0 for anything else. */
    public static long sentAt(String raw) {
        if (raw == null || raw.isEmpty() || raw.length() > MAX_DIGITS) return 0L;
        for (int i = 0; i < raw.length(); i++) {
            final char c = raw.charAt(i);
            if (c < '0' || c > '9') return 0L;
        }
        if (raw.charAt(0) == '0') return 0L;
        return Long.parseLong(raw);
    }

    /** Older than a minute by this phone's clock. A clock a little ahead is not «old». */
    public static boolean stale(long sentAt, long now) {
        return sentAt > 0 && now - sentAt > STALE_MS;
    }

    /**
     * The one logcat line of the delay (piano A.6), without names or ids:
     * latency from the server's t, fcm from FCM's own sent time. «?» when unknown.
     */
    public static String latencyLine(long sentAt, long fcmSentAt, long now) {
        return "latency=" + (sentAt > 0 ? String.valueOf(now - sentAt) : "?")
            + " fcm=" + (fcmSentAt > 0 ? String.valueOf(now - fcmSentAt) : "?");
    }
}
