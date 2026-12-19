package com.usapp.us;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.RemoteMessage;
import com.usapp.pushsupport.UsPushChannels;
import com.usapp.pushsupport.UsPushNotices;
import com.usapp.pushsupport.UsPushOwnerGate;
import com.usapp.pushsupport.UsPushSupportPlugin;
import com.usapp.pushsupport.UsTrovami;
import com.usapp.widget.UsWidgetSignals;
import java.util.Locale;
import java.util.Map;

/**
 * The only effective MESSAGING_EVENT service after manifest merge.
 * FCM v2 is data-only, so Android cannot auto-render it before this gate.
 * No private sender, calendar text, content ref or account id reaches FCM.
 */
public final class UsGuardedMessagingService extends MessagingService {
    // Contract with native-push-transport.mjs (ANDROID_SAFE_COPY, collapse
    // key, data v='2' and the allow-listed kind k): tests/s3-fcm-android-
    // contract.test.js keeps them equal. TITLE/BODY are the fallback when the
    // kind is missing (older server) or unknown.
    private static final String CHANNEL = UsPushChannels.PARTNER;
    // 1.7.2 (B6): promemoria, ricorrenze and richiami go to the «Promemoria»
    // channel, as the server files them (notification-core.mjs, channel
    // 'reminders'), so each one can be quieted without the other. A kind the
    // server also uses for the partner (daily_turn) stays on CHANNEL. The
    // contract test keeps this list equal to the server's.
    static final java.util.List<String> REMINDER_KINDS = java.util.Arrays.asList(
        "test", "daily_new", "game_weekly_turn", "calendar", "anniversary", "challenge", "challenge_reminder",
        "invite_reminder", "birthday_week", "birthday", "anniversary_week", "year_ago", "bacheca",
        "richiamo_risposta", "richiamo_foto", "richiamo_postit", "richiamo_domanda", "richiamo_ricordi",
        "richiamo_trovami", "richiamo_capsula", "richiamo_play_us", "richiamo_lasciato");

    static String channelFor(String kind) {
        return kind != null && REMINDER_KINDS.contains(kind) ? UsPushChannels.REMINDERS : CHANNEL;
    }
    private static final String TITLE = "US.";
    private static final String BODY = "Apri US per vedere le novità.";
    private static final String NOTICE_TAG = "us-private-notice";
    private static final int NOTICE_ID = 1701;
    // L'invito di Play Us sulla schermata di blocco (13/12/2026): a notice of
    // its own (it never replaces another one), with «Accetta» and «Non ora»,
    // the countdown of its 3 minutes, gone when the invite expires.
    static final String INVITE_TAG = "us-play-invite";
    static final int INVITE_ID = 1702;
    private static final long INVITE_MS = 180_000L;
    // Trovami (13/12/2026, ex Toccatevi): «vibra 25–30 s come una chiamata». A
    // channel of its own (UsTrovami) whose vibration repeats until the notice is
    // touched, 30 s at most; it opens US on the Trovami page (app link trovami).
    private static final String TOUCH_TAG = "us-trovami";
    private static final int TOUCH_ID = 1705;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        final Map<String, String> data = message.getData();
        // Widget signals (27/11/2026): silent v3 (the partner's new look, or
        // they left). Never a banner, never a JS event: only the widgets move,
        // and only for the account that owns this installation.
        if (message.getNotification() == null && "3".equals(data.get("v"))) {
            applyWidgetSignal(data);
            return;
        }
        // Old payloads are not owner-bound; never call Capacitor's generic
        // fireNotification for them. OS auto-display of OLD notification-type
        // packets must be addressed by safe coordinated rollout and QA.
        if (message.getNotification() != null || !"2".equals(data.get("v"))) return;
        if (!UsPushOwnerGate.accepts(this, data.get("installation"))) return;
        // Trovami (piano A.6): the delay, numbers only, for the measures with adb logcat.
        final long touchAt = "touch".equals(data.get("k")) ? UsTrovami.sentAt(data.get("t")) : 0L;
        if ("touch".equals(data.get("k"))) Log.i("UsTouch", UsTrovami.latencyLine(touchAt, message.getSentTime(), System.currentTimeMillis()));
        // Preserve presentationOptions=[]: no OS banner while US is visible.
        // The v2 event has no private target/ref and no JS navigation action.
        if (!UsPushSupportPlugin.isActivityResumed()) {
            // Ti penso ×N (27/11/2026): n, how many times, only digits and only for the plural kind.
            postPrivateSafeNotice(data.get("installation"), data.get("k"), UsPushNotices.times(data.get("k"), data.get("n")), message.getSentTime(), touchAt);
        }
        PushNotificationsPlugin.sendRemoteMessage(message);
    }

    /**
     * The signal is applied under the owner gate's lock (the same one as
     * logout), so a packet for another account never touches the widgets.
     * The widgets are redrawn after it, outside the lock.
     */
    private void applyWidgetSignal(Map<String, String> data) {
        final boolean[] changed = { false };
        try {
            // Widget in tempo reale (03/12/2026): the lavagna or the post-its
            // changed. The fetch uses the network, so not under the lock: the
            // owner gate first, then UsWidgetSignals checks the owner again.
            if (UsWidgetSignals.isBoard(data)) {
                if (UsPushOwnerGate.accepts(this, data.get("installation")) && UsWidgetSignals.pullBoard(this, data)) UsWidgetSignals.refresh(this);
                return;
            }
            UsPushOwnerGate.postIfCurrent(this, data.get("installation"), () -> changed[0] = UsWidgetSignals.apply(this, data));
            if (changed[0] && "clear".equals(data.get("s"))) UsPushOwnerGate.forgetPartner(this, data.get("installation"));
            if (changed[0]) UsWidgetSignals.refresh(this);
        } catch (RuntimeException ignored) {
            // A widget that cannot be redrawn now is redrawn when US opens.
        }
    }

    private void postPrivateSafeNotice(String installation, String kind, int times, long sentAt, long touchAt) {
        if (Build.VERSION.SDK_INT >= 33
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        final NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null || !manager.areNotificationsEnabled()) return;
        final boolean isTouch = "touch".equals(kind);
        final String channelId = channelFor(kind);
        if (!isTouch) {
            final NotificationChannel channel = ensureChannel(manager, channelId);
            if (channel == null || channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        }
        if (!UsPushOwnerGate.accepts(this, installation)) return;
        final Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch == null || launch.getComponent() == null) return;
        // Under the SAME lock used for native logout/clear: the owner check,
        // the partner name and notify() happen together. If the account
        // changed, nothing is posted and no other account's name is read.
        try {
            UsPushOwnerGate.postIfCurrent(this, installation, (String partnerName) -> {
                final UsPushNotices.Notice notice = UsPushNotices.forKind(kind, partnerName, Locale.getDefault(), times);
                final boolean known = kind != null && java.util.Arrays.asList(UsPushNotices.KINDS).contains(kind);
                if (known && "play_invite".equals(kind)) {
                    postPlayInvite(manager, launch, notice, sentAt);
                    return;
                }
                if (known && "touch".equals(kind)) {
                    postTouch(manager, launch, notice, touchAt);
                    return;
                }
                // Opens the matching tab through the public app link (app-links.mjs):
                // a tab, never an action, a ref or private data.
                final Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("com.usapp.us://open/" + notice.page));
                intent.setComponent(launch.getComponent());
                intent.setPackage(getPackageName());
                intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                final PendingIntent action = PendingIntent.getActivity(
                    this, 1701, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                final Notification notification = new NotificationCompat.Builder(this, channelId)
                    .setSmallIcon(R.drawable.us_adaptive_foreground_v1)
                    .setContentTitle(known ? notice.title : TITLE)
                    .setContentText(known ? notice.body : BODY)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(known ? notice.body : BODY))
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                    .setAutoCancel(true)
                    .setContentIntent(action)
                    .build();
                manager.notify(NOTICE_TAG, NOTICE_ID, notification);
            });
        } catch (RuntimeException ignored) {
            // Permission was revoked or NotificationManager failed: fail closed.
        }
    }

    /**
     * The Play Us invite: its 3 minutes count from when the server sent it, so
     * a late delivery shows the minutes really left, and an expired one is
     * never shown. «Accetta» opens US on the game and accepts (app-links.mjs
     * playus-accetta: only the partner's live invite); a tap opens the invite;
     * «Non ora» only takes the notice away (UsPlayInviteDismissReceiver).
     */
    private void postPlayInvite(NotificationManager manager, Intent launch, UsPushNotices.Notice notice, long sentAt) {
        final long now = System.currentTimeMillis();
        final long expires = (sentAt > 0 && sentAt <= now ? sentAt : now) + INVITE_MS;
        final long left = expires - now;
        if (left < 5_000L) return;
        final boolean en = UsPushNotices.english(Locale.getDefault());
        final PendingIntent open = appLink(launch, "playus", 1702);
        final PendingIntent accept = appLink(launch, "playus-accetta", 1703);
        final Intent dismiss = new Intent(this, UsPlayInviteDismissReceiver.class);
        final PendingIntent later = PendingIntent.getBroadcast(this, 1704, dismiss, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // On a lock screen that hides what notifications say: no name, the invite still shows.
        final Notification hidden = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.us_adaptive_foreground_v1)
            .setContentTitle(notice.title)
            .setContentText(en ? "You have an invite" : "Hai un invito")
            .build();
        final Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.us_adaptive_foreground_v1)
            .setContentTitle(notice.title)
            .setContentText(notice.body)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(hidden)
            .setWhen(expires)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setTimeoutAfter(left)
            .setAutoCancel(true)
            .setContentIntent(open)
            .addAction(0, en ? "Accept" : "Accetta", accept)
            .addAction(0, en ? "Not now" : "Non ora", later)
            .build();
        manager.notify(INVITE_TAG, INVITE_ID, notification);
    }

    /**
     * Trovami: the channel's own vibration, repeated by FLAG_INSISTENT until the
     * notice is touched, and gone after 30 s (Android 8+ takes the vibration from
     * the channel, made once; the user's choices on it stay). No sound of its own:
     * «vibra come una chiamata». A call older than a minute is not shown.
     */
    private void postTouch(NotificationManager manager, Intent launch, UsPushNotices.Notice notice, long touchAt) {
        if (UsTrovami.stale(touchAt, System.currentTimeMillis())) return;
        final boolean en = UsPushNotices.english(Locale.getDefault());
        manager.deleteNotificationChannel(UsTrovami.OLD_CHANNEL);
        if (manager.getNotificationChannel(UsTrovami.CHANNEL) == null) {
            final NotificationChannel created = new NotificationChannel(UsTrovami.CHANNEL, UsTrovami.channelName(en), NotificationManager.IMPORTANCE_HIGH);
            created.setDescription(UsTrovami.channelDescription(en));
            created.enableVibration(true);
            created.setVibrationPattern(UsTrovami.RING);
            created.setSound(null, null);
            created.setShowBadge(false);
            manager.createNotificationChannel(created);
        }
        final NotificationChannel touch = manager.getNotificationChannel(UsTrovami.CHANNEL);
        if (touch == null || touch.getImportance() == NotificationManager.IMPORTANCE_NONE) return;
        // On a lock screen that hides what notifications say: no name.
        final Notification hidden = new NotificationCompat.Builder(this, UsTrovami.CHANNEL)
            .setSmallIcon(R.drawable.us_adaptive_foreground_v1)
            .setContentTitle(notice.title)
            .setContentText(en ? "Someone is looking for you in US" : "Qualcuno ti cerca in US")
            .build();
        final Notification notification = new NotificationCompat.Builder(this, UsTrovami.CHANNEL)
            .setSmallIcon(R.drawable.us_adaptive_foreground_v1)
            .setContentTitle(notice.title)
            .setContentText(notice.body)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(hidden)
            .setTimeoutAfter(UsTrovami.RING_MS)
            .setAutoCancel(true)
            .setContentIntent(appLink(launch, "trovami", 1705))
            .build();
        notification.flags |= Notification.FLAG_INSISTENT;
        manager.notify(TOUCH_TAG, TOUCH_ID, notification);
    }

    /** A public app link of US (app-links.mjs) opened in this app only. */
    private PendingIntent appLink(Intent launch, String page, int code) {
        final Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("com.usapp.us://open/" + page));
        intent.setComponent(launch.getComponent());
        intent.setPackage(getPackageName());
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * The channel normally exists (UsPushSupportPlugin.load() creates both US
     * channels at app start). Create it only when missing, from the same
     * UsPushChannels spec: re-creating an existing channel would rename it
     * and could lower its importance, and the user's own choices must stay.
     */
    private static NotificationChannel ensureChannel(NotificationManager manager, String id) {
        final NotificationChannel existing = manager.getNotificationChannel(id);
        if (existing != null) return existing;
        final boolean en = UsPushNotices.english(Locale.getDefault());
        for (UsPushChannels.Channel spec : UsPushChannels.ALL) {
            if (!id.equals(spec.id)) continue;
            final NotificationChannel channel = new NotificationChannel(spec.id, spec.name(en), spec.importance);
            channel.setDescription(spec.description(en));
            channel.setShowBadge(true);
            manager.createNotificationChannel(channel);
        }
        return manager.getNotificationChannel(id);
    }

    // onNewToken() intentionally inherited from Capacitor's MessagingService:
    // registration and rotation callbacks remain compatible with the plugin.
}
