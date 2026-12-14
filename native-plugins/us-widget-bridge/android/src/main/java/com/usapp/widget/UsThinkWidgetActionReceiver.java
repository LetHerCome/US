package com.usapp.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.Instant;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Sends "Ti penso" from the Home screen with US closed.
 *
 * Ti penso ×N (founder, 27/11/2026: «deve funzionare anche sul widget questa
 * cosa ripetuta»): every tap is one more on the heart. The taps are counted
 * in the action state («×3» at once on the widget) and ONE Ti penso leaves
 * UsWidgetModels.BURST_MS after the last tap, with all of them and one action
 * id for the whole burst; the 99th tap sends at once.
 *
 * Why this timer: a tap comes from UsThinkHeartActivity, in this process and
 * on screen, so a 2 s in-process timer is reliable without any library; the
 * heart also sends the burst itself when it closes (sendNow). WorkManager is
 * not a dependency of US and JobScheduler may defer a 2 s job for minutes;
 * exact alarms need a permission Android 14 denies by default. If the
 * process dies anyway, the burst stays in the action file and the widget's
 * tick (UsWidgetSystemReceiver) sends it later with the same id.
 *
 * 14/12/2026 (founder: «mi dice tocca ancora, ma non cambia niente»): until
 * today each tap was a broadcast kept open with goAsync() until its burst had
 * been sent. Android hands a process one broadcast at a time, so the second
 * tap waited for the first one's send: the taps never added up and left as a
 * row of «×1», one every three seconds (23 of them on staging that day). Now
 * a tap is a plain call and no broadcast is kept open for it; only the tick,
 * which is alone, keeps its own open while it sends.
 *
 * No tap is refused (founder, 03/12/2026: «non mi fa cliccare più volte,
 * quindi è un po' inutile»). Before, a tap while a burst was sending or in
 * the 1.8 s after it was dropped, and the server refused a second send within
 * 2.5 s. Now a tap then starts the next burst with its own id; it leaves when
 * the one in flight has answered and the server's spacing has passed
 * (UsWidgetModels.burstDelay), and a "rate limited" answer is tried again.
 *
 * Double sends are prevented by an in-process lock (one request at a time)
 * and by retries that reuse the same actionId, which the server deduplicates.
 */
public final class UsThinkWidgetActionReceiver extends BroadcastReceiver {
    public static final String ACTION_SEND_THINK = "com.usapp.us.WIDGET_SEND_THINK";
    private static final AtomicBoolean IN_FLIGHT = new AtomicBoolean(false);
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final ScheduledExecutorService TIMER = Executors.newSingleThreadScheduledExecutor();
    private static final Object LOCK = new Object();
    /** The tick's broadcast, open until the burst it found has been sent. */
    private static PendingResult held = null;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_SEND_THINK.equals(intent.getAction())) return;
        tap(context);
    }

    /**
     * One more tap on the heart: counted and painted at once, sent with its
     * burst. Returns the taps of the burst so far, 0 when nothing can be sent.
     */
    static int tap(Context context) {
        Context app = context.getApplicationContext();
        UsWidgetModels.Tap tap;
        synchronized (LOCK) {
            UsWidgets.State state = new UsWidgets.State(app);
            UsWidgetModels.Think model = UsWidgetModels.think(state.snapshot, state.action, state.hasCredential, state.now);
            if (!model.canSend) {
                UsWidgets.refreshThink(app);
                return 0;
            }
            // "Ricambiato" when the burst answers the partner's thought, "Inviato" otherwise.
            tap = UsWidgetModels.tap(state.action,
                UsWidgetModels.unanswered(UsWidgetContract.optObject(state.snapshot, "think"), state.action), state.now);
            if (!state.store.writeAction("counting", tap.actionId, tap.reply, tap.taps)) return 0;
        }
        // Paint «×N» at once, without re-encoding the photos.
        UsWidgets.refreshThink(app);
        schedule(app, tap.actionId, tap.full);
        return tap.taps;
    }

    /**
     * The heart has closed (UsThinkHeartActivity): the taps are over, the
     * burst leaves now instead of at its timer, while US is still on screen.
     * Off the main thread; the timer stays as the net (the server's spacing).
     */
    static void sendNow(Context context) {
        Context app = context.getApplicationContext();
        TIMER.execute(() -> flush(app, null, true));
    }

    /** The burst's timer: after its last tap and the server's spacing; the tick if the process dies first. */
    private static void schedule(Context app, String actionId, boolean force) {
        long delay = UsWidgetModels.burstDelay(new UsWidgetStore(app).readAction(), force, Instant.now());
        UsWidgets.wakeAt(app, Instant.now().plusMillis(delay + 500));
        TIMER.schedule(() -> flush(app, actionId, force), delay, TimeUnit.MILLISECONDS);
    }

    /**
     * The widget's tick (UsWidgetSystemReceiver): a burst still owed after
     * the process died leaves now, with the same id. True when it took the
     * broadcast over (the receiver must not finish it).
     */
    static boolean flushIfOwed(Context context, BroadcastReceiver receiver) {
        Context app = context.getApplicationContext();
        synchronized (LOCK) {
            UsWidgetStore store = new UsWidgetStore(app);
            if (IN_FLIGHT.get() || !UsWidgetModels.burstDue(store.readAction(), null, false, Instant.now())) return false;
            hold(receiver.goAsync());
        }
        flush(app, null, false);
        return true;
    }

    private static void hold(PendingResult next) {
        PendingResult previous = held;
        held = next;
        if (previous != null) previous.finish();
    }

    private static void release() {
        synchronized (LOCK) {
            if (held != null) held.finish();
            held = null;
        }
    }

    /** Sends the burst if it is due; a newer tap's own timer sends it otherwise. */
    private static void flush(Context app, String expectedId, boolean force) {
        String owner;
        String actionId;
        int taps;
        UsWidgetStore store;
        synchronized (LOCK) {
            store = new UsWidgetStore(app);
            JSONObject action = store.readAction();
            Instant now = Instant.now();
            if (!UsWidgetModels.burstDue(action, expectedId, force, now)) {
                // Waiting only for the server's spacing: this burst's timer again.
                boolean mine = expectedId == null || expectedId.equals(action == null ? "" : action.optString("actionId", ""));
                if (mine && UsWidgetModels.onlySpacingLeft(action, now)) {
                    schedule(app, action.optString("actionId", ""), force);
                    return;
                }
                // A newer tap's timer is coming and keeps the broadcast open;
                // otherwise (logout, a send already done) nothing is owed.
                if (!UsWidgetModels.burstWaiting(action, now) && !IN_FLIGHT.get()) release();
                return;
            }
            // A send in flight: when it has answered, it sends this burst (see below).
            if (!IN_FLIGHT.compareAndSet(false, true)) return;
            owner = store.owner();
            actionId = action.optString("actionId", "");
            taps = UsWidgetModels.taps(action, "taps");
            store.writeAction("sending", actionId, action.optBoolean("reply", false), taps);
        }
        UsWidgets.refreshThink(app);
        String id = actionId;
        int count = taps;
        EXECUTOR.execute(() -> {
            boolean owed = false;
            try {
                UsWidgetCredentialStore credentials = new UsWidgetCredentialStore(app);
                String token = credentials.readToken(owner);
                String result = token.isEmpty() ? UsWidgetActionClient.UNAUTHORIZED
                    : new UsWidgetActionClient().send(credentials.functionsBase(owner), token, id, taps);
                // Logout or account switch while the request was in flight: drop the result.
                if (!owner.equals(store.owner())) return;
                if (UsWidgetActionClient.UNAUTHORIZED.equals(result)) credentials.clear();
                boolean current;
                synchronized (LOCK) {
                    current = store.finishAction(result, id, count);
                    // The server asked for a pause: the same burst, same id, once the spacing has passed.
                    if (current && UsWidgetActionClient.RATE_LIMITED.equals(result) && retryOnce(id)) {
                        JSONObject failed = store.readAction();
                        store.writeAction("counting", id, failed != null && failed.optBoolean("reply", false), count);
                        // The server just saw a send from this credential: the retry waits its spacing.
                        store.markSentAt(Instant.now());
                    }
                }
                if (UsWidgetActionClient.SENT.equals(result)) {
                    store.recordThinkSent(id, Instant.now());
                    // "Inviato ×N" in lilla is the success feedback: keep the
                    // "sent" state; the model shows it for SENT_VISIBLE_MS and
                    // schedules the return. (16/10: going idle at once made a
                    // real send look like nothing happened.)
                }
            } finally {
                IN_FLIGHT.set(false);
                UsWidgets.refreshAll(app);
                // Taps that came while this one travelled: their burst leaves next.
                synchronized (LOCK) {
                    JSONObject next = new UsWidgetStore(app).readAction();
                    owed = next != null && "counting".equals(next.optString("status", ""))
                        && (UsWidgetModels.burstWaiting(next, Instant.now()) || UsWidgetModels.burstDue(next, null, false, Instant.now()));
                }
                if (owed) schedule(app, null, false);
                else release();
            }
        });
    }

    private static String lastRetried = "";

    /** One automatic retry per burst after "rate limited". */
    private static boolean retryOnce(String actionId) {
        if (actionId.equals(lastRetried)) return false;
        lastRetried = actionId;
        return true;
    }

}
