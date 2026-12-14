package com.usapp.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.text.Layout;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Ti penso, «il suo avatar» (founder, 14/12/2026; tavola L2zSBMXUVhYHJ6FEbdPQTh,
 * idea B; before it the heart alone, 04/11 and 26/11/2026, «molto povero»):
 * their avatar with the face of the moment, their name on a line of its own
 * and how they are; the heart in the corner. The tap opens
 * UsThinkHeartActivity over the Home screen: every tap there is one more
 * («×7» inside the heart), and when the heart closes ONE Ti penso leaves with
 * all of them; then «Inviato ×7» for a while. Their thought, still
 * unanswered: the avatar in love, «5 min fa / Bea / ti ha pensato 5 volte».
 * Without the send credential the heart is quieter and opens US. The class
 * name is stable: placed widgets keep working.
 */
public class UsThinkWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        UsWidgets.refreshAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        UsWidgets.refresh(context, UsWidgets.THINK, appWidgetId);
    }

    @Override
    public void onDisabled(Context context) {
        UsWidgets.refreshAll(context);
    }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        UsWidgetModels.Think model = UsWidgetModels.think(state.snapshot, state.action, state.hasCredential, state.now);
        state.needsUpdateAt(model.nextChange);
        RemoteViews small = fill(context, state, new RemoteViews(context.getPackageName(), R.layout.us_widget_think), model, false);
        RemoteViews medium = fill(context, state, new RemoteViews(context.getPackageName(), R.layout.us_widget_think_medium), model, true);
        return UsWidgets.sized(options, small, medium);
    }

    private static RemoteViews fill(Context context, UsWidgets.State state, RemoteViews views, UsWidgetModels.Think model, boolean wide) {
        UsWidgetCharacter.Person me = UsWidgetCharacter.person(state.snapshot, true);
        UsWidgetCharacter.Person partner = UsWidgetCharacter.person(state.snapshot, false);
        // How they are, under their name: their Come stai while it lasts, «dorme» while the avatar sleeps.
        UsWidgetModels.StatusPerson theirs = UsWidgetModels.statusPerson(
            UsWidgetContract.optObject(UsWidgetContract.optObject(state.snapshot, "status"), "partner"), state.now);
        state.needsUpdateAt(theirs.nextChange);
        String theirFace = UsWidgetCharacter.face(state, false);
        String status = "dorme".equals(theirFace) ? context.getString(R.string.us_widget_think_asleep) : theirs.shown ? theirs.line : "";
        UsWidgetModels.ThinkFace face = UsWidgetModels.thinkFace(model, status);
        boolean got = face.heart.equals("got");
        UsWidgetCharacter.put(views, context, R.id.us_think_partner, partner, got ? "innamorato" : theirFace, "", wide ? 96 : 84);
        // Their light: the card is theirs (the heart carries both colours).
        UsWidgetCharacter.glow(views, context, R.id.us_widget_glow, null, partner, UsWidgetCharacter.CORNERS);
        String under = face.under;
        if (wide && got) under += " · " + context.getString(R.string.us_widget_think_tap_back_lower);
        // «oggi 12 tra voi» where there is room: the app's count and the widget's own sends after it.
        if (wide && face.heart.equals("idle")) {
            java.time.Instant written = UsWidgetContract.instant(state.snapshot.optString("updatedAt", ""));
            int today = UsWidgetModels.thinkCount(state.snapshot, written == null ? 0 : state.store.countThinkSentSince(written, state.now), state.now);
            if (today > 0) under = (under.isEmpty() ? "" : under + " · ") + UsWidgetModels.thinkToday(today);
        }
        text(views, R.id.us_think_over, face.over);
        text(views, R.id.us_think_when, under);
        if (wide) {
            // A long name gets smaller before it is cut (the names rule, 14/12/2026).
            UsWidgetArt.serif(views, context, R.id.us_think_title, face.name, face.name.length() > 12 ? 18f : 21f, 150, 1, false, Layout.Alignment.ALIGN_NORMAL);
            UsWidgetCharacter.thinkHeart(views, context, R.id.us_widget_heart, me, partner, 58, face.heart, face.count);
        } else {
            views.setTextViewText(R.id.us_think_label, face.name);
            views.setTextViewTextSize(R.id.us_think_label, android.util.TypedValue.COMPLEX_UNIT_SP, face.name.length() > 13 ? 13f : 15f);
            boolean counting = face.heart.equals("count");
            views.setViewVisibility(R.id.us_widget_heart, counting ? View.GONE : View.VISIBLE);
            views.setViewVisibility(R.id.us_think_count, counting ? View.VISIBLE : View.GONE);
            UsWidgetCharacter.thinkHeart(views, context, counting ? R.id.us_think_count : R.id.us_widget_heart, me, partner, counting ? 56 : 30, face.heart, face.count);
        }
        String said = model.canSend ? context.getString(R.string.us_widget_send) : context.getString(R.string.us_widget_open);
        views.setContentDescription(R.id.us_widget_root, model.line.isEmpty() ? said : model.line + (model.when.isEmpty() ? "" : ", " + model.when) + ". " + said);
        // The whole widget is the heart: every tap opens it over the Home screen, where the next taps add up.
        PendingIntent heart = !model.canSend ? UsWidgets.open(context, "think", 4101) : heartIntent(context);
        views.setOnClickPendingIntent(R.id.us_widget_root, heart);
        return views;
    }

    private static void text(RemoteViews views, int id, String value) {
        views.setTextViewText(id, value);
        views.setViewVisibility(id, value == null || value.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** The heart: the app's animation over the Home screen, the send at once. */
    private static PendingIntent heartIntent(Context context) {
        Intent intent = new Intent(context, UsThinkHeartActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        return PendingIntent.getActivity(context, 4103, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
