package com.usapp.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.time.Instant;
import java.util.Map;
import org.json.JSONObject;

/**
 * One refresh path for every US widget: read the private state once, render
 * each placed widget, then schedule a single inexact alarm for the earliest
 * moment any widget needs to change (midnight in Rome, the final Countdown
 * period, the end of a "sent" state). No polling, no background network.
 */
final class UsWidgets {
    static final String THINK = "think";
    static final String POSTIT = "postit";
    static final String NOI = "noi";
    static final String PHOTO = "photo";
    static final String DAILY = "daily";
    static final String MESSAGE = "message";
    static final String DAYS = "days";
    static final String MEMORIES = "memories";
    static final String STATUS = "status";
    static final String LAVAGNA = "lavagna";
    // 04/11/2026: the Countdown left the widgets; the Post-it took its place.
    static final String[] KINDS = { THINK, POSTIT, NOI, PHOTO, DAILY, MESSAGE, DAYS, MEMORIES, STATUS, LAVAGNA };
    static final String ACTION_TICK = "com.usapp.us.WIDGET_TICK";
    static final String ACTION_PINNED = "com.usapp.us.WIDGET_PINNED";
    static final String EXTRA_KIND = "us_widget_kind";

    private UsWidgets() {}

    static Class<?> providerFor(String kind) {
        switch (kind) {
            case THINK: return UsThinkWidgetProvider.class;
            case POSTIT: return UsPostitWidgetProvider.class;
            case NOI: return UsNoiWidgetProvider.class;
            case PHOTO: return UsPhotoWidgetProvider.class;
            case DAILY: return UsDailyWidgetProvider.class;
            case MESSAGE: return UsMessageWidgetProvider.class;
            case DAYS: return UsDaysWidgetProvider.class;
            case MEMORIES: return UsMemoriesWidgetProvider.class;
            case STATUS: return UsStatusWidgetProvider.class;
            case LAVAGNA: return UsLavagnaWidgetProvider.class;
            default: return null;
        }
    }

    static boolean validKind(String kind) {
        return providerFor(kind == null ? "" : kind) != null;
    }

    static int[] ids(Context context, String kind) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return manager.getAppWidgetIds(new ComponentName(context, providerFor(kind)));
    }

    /** Snapshot of everything a render needs, read once per refresh. */
    static final class State {
        final JSONObject snapshot;
        final JSONObject action;
        final boolean hasCredential;
        final UsWidgetStore store;
        final Instant now = Instant.now();
        Instant nextChange = null;

        State(Context context) {
            store = new UsWidgetStore(context);
            snapshot = store.read();
            action = store.readAction();
            String owner = store.owner();
            hasCredential = !owner.isEmpty() && (gallery || !new UsWidgetCredentialStore(context).readToken(owner).isEmpty());
        }

        void needsUpdateAt(Instant at) {
            if (at == null || !at.isAfter(now)) return;
            if (nextChange == null || at.isBefore(nextChange)) nextChange = at;
        }
    }

    static synchronized void refreshAll(Context context) {
        Context app = context.getApplicationContext();
        State state = new State(app);
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        boolean any = false;
        for (String kind : KINDS) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(app, providerFor(kind)));
            for (int id : ids) {
                any = true;
                try {
                    manager.updateAppWidget(id, render(app, kind, state, manager.getAppWidgetOptions(id)));
                } catch (RuntimeException ignored) {
                    // A launcher may reject one oversized/invalid update; the others still refresh.
                }
            }
        }
        Instant next = state.nextChange;
        // The picker's own previews (Android 15+), rarely; its needs never move the widgets' next tick.
        UsWidgetPreviews.update(app, state);
        schedule(app, any ? next : null);
    }

    /** Quick local response for the Ti penso tap: do not decode/refresh the
     * private Photo widget before showing Invio.... The final async result
     * uses refreshAll to keep global scheduling unchanged. */
    static void refreshThink(Context context) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        int[] placed = manager.getAppWidgetIds(new ComponentName(app, UsThinkWidgetProvider.class));
        if (placed.length == 0) return;
        State state = new State(app);
        for (int id : placed) {
            try { manager.updateAppWidget(id, UsThinkWidgetProvider.render(app, state, manager.getAppWidgetOptions(id))); }
            catch (RuntimeException ignored) { /* launcher cannot block widget send */ }
        }
    }

    static void refresh(Context context, String kind, int appWidgetId) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        State state = new State(app);
        manager.updateAppWidget(appWidgetId, render(app, kind, state, manager.getAppWidgetOptions(appWidgetId)));
    }

    static RemoteViews render(Context context, String kind, State state, Bundle options) {
        switch (kind) {
            case THINK: return UsThinkWidgetProvider.render(context, state, options);
            case POSTIT: return UsPostitWidgetProvider.render(context, state, options);
            case NOI: return UsNoiWidgetProvider.render(context, state, options);
            case DAILY: return UsDailyWidgetProvider.render(context, state, options);
            case MESSAGE: return UsMessageWidgetProvider.render(context, state, options);
            case DAYS: return UsDaysWidgetProvider.render(context, state, options);
            case MEMORIES: return UsMemoriesWidgetProvider.render(context, state, options);
            case STATUS: return UsStatusWidgetProvider.render(context, state, options);
            case LAVAGNA: return UsLavagnaWidgetProvider.render(context, state, options);
            default: return UsPhotoWidgetProvider.render(context, state, options);
        }
    }

    /**
     * Ti penso ×N: the tick right after a burst of taps, in case the process
     * dies before its timer (UsThinkWidgetActionReceiver). It is always the
     * earliest moment; the tick's refreshAll then schedules the next one.
     */
    static void wakeAt(Context context, Instant at) {
        schedule(context.getApplicationContext(), at);
    }

    private static void schedule(Context context, Instant at) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent tick = PendingIntent.getBroadcast(context, 4300,
            new Intent(context, UsWidgetSystemReceiver.class).setAction(ACTION_TICK),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (at == null) {
            alarms.cancel(tick);
            return;
        }
        // Inexact and non-waking: the widget is only seen with the screen on,
        // and the alarm is delivered as soon as the phone wakes.
        alarms.set(AlarmManager.RTC, at.toEpochMilli(), tick);
    }

    /** The widget gallery (androidTest) draws one layout per size, as before Android 12. Never set in the app. */
    static volatile boolean gallery = false;

    /** Pastello: from this width (dp) the 4x2 layout instead of the 2x2. */
    static final float MEDIUM_MIN_WIDTH_DP = 250f;

    /** Asks for the one layout of the given size (the picker's preview is a single picture). */
    static final String OPTION_SINGLE = "us.single";

    /** One layout for the reported size instead of Android 12's set by size: the gallery, the picker's preview. */
    static boolean single(Bundle options) {
        return gallery || (options != null && options.getBoolean(OPTION_SINGLE, false));
    }

    /** The 2x2 and the 4x2 layout: Android 12+ picks by size itself, before it the reported width decides. */
    static RemoteViews sized(Bundle options, RemoteViews small, RemoteViews medium) {
        if (!single(options) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> sizes = new ArrayMap<>();
            sizes.put(new SizeF(110f, 110f), small);
            sizes.put(new SizeF(MEDIUM_MIN_WIDTH_DP, 110f), medium);
            return new RemoteViews(sizes);
        }
        int width = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        return width >= MEDIUM_MIN_WIDTH_DP ? medium : small;
    }

    /**
     * Pastello portrait: the round photo with its ring (prepared by US), or
     * a plain circle in that person's colour until it arrives.
     */
    static void avatar(RemoteViews views, byte[] raw, int id, int colour) {
        android.graphics.Bitmap bitmap = null;
        if (raw != null) {
            try { bitmap = android.graphics.BitmapFactory.decodeByteArray(raw, 0, raw.length); }
            catch (RuntimeException ignored) {}
        }
        if (bitmap != null) {
            views.setImageViewBitmap(id, bitmap);
            views.setInt(id, "setColorFilter", 0);
        } else {
            views.setImageViewResource(id, R.drawable.us_widget_pastel_circle);
            views.setInt(id, "setColorFilter", colour);
        }
    }

    /** Opens US on a destination. ACTION_VIEW so @capacitor/app emits appUrlOpen on a warm app too. */
    static PendingIntent open(Context context, String destination, int requestCode) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("us://widget/" + destination));
        intent.setPackage(context.getPackageName());
        if (launch != null && launch.getComponent() != null) intent.setComponent(launch.getComponent());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The phone's dark theme: the widgets take Midnight, the night colours of US. */
    static boolean night(Context context) {
        int mode = context.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        return mode == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    }

    /**
     * A colour set from code in its light (Pastello) and dark (Midnight) form.
     * From Android 12 the launcher switches by itself when the theme changes;
     * before, the colour of the theme at render time (redrawn at the next tick).
     */
    static void themedColor(RemoteViews views, Context context, int id, String method, int light, int dark) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) views.setColorInt(id, method, light, dark);
        else views.setInt(id, method, night(context) ? dark : light);
    }

    static float density(Context context) {
        return context.getResources().getDisplayMetrics().density;
    }
}
