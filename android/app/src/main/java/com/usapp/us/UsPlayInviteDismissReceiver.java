package com.usapp.us;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * «Non ora» on the Play Us invite (13/12/2026): it only takes the notice away.
 * The invite itself expires on its own after 3 minutes; nothing is sent.
 * Not exported: only US's own PendingIntent reaches it.
 */
public final class UsPlayInviteDismissReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        final NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.cancel(UsGuardedMessagingService.INVITE_TAG, UsGuardedMessagingService.INVITE_ID);
    }
}
