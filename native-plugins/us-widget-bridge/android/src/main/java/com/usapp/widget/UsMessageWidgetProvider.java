package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.text.Layout;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Lasciato per te (founder, 04/11/2026; widget del redesign 26/11/2026): a
 * paper envelope with the ceralacca seal, its edge in their colour; at the top, in Fraunces, what they left that is still closed for me
 * ("Ti ha lasciato una foto") and "da Bea · 10 min fa"; the tap opens it in
 * US. The surprise stays closed: only the kind and the time (founder,
 * 31/10/2026: "Solo tipo e ora"), never the words, photo or link. 2x2 and 4x2.
 */
public final class UsMessageWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        UsWidgets.refreshAll(context);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        UsWidgets.refresh(context, UsWidgets.MESSAGE, id);
    }
    @Override public void onDisabled(Context context) { UsWidgets.refreshAll(context); }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        UsWidgetModels.Message message = UsWidgetModels.message(state.snapshot, state.now);
        state.needsUpdateAt(message.nextChange);
        String partner = UsWidgetContract.optObject(state.snapshot, "think").optString("partnerName", "").trim();
        RemoteViews small = fill(context, state, message, partner, R.layout.us_widget_message);
        RemoteViews medium = fill(context, state, message, partner, R.layout.us_widget_message_medium);
        UsWidgetArt.serif(small, context, R.id.us_message_text, message.text, 18f, 140, 3, false, Layout.Alignment.ALIGN_NORMAL);
        UsWidgetArt.serif(medium, context, R.id.us_message_text, message.text, 20f, 170, 3, false, Layout.Alignment.ALIGN_NORMAL);
        UsWidgets.themedColor(medium, context, R.id.us_message_label, "setTextColor", 0xFFB8452F, UsWidgetCharacter.person(state.snapshot, true).night);
        // "da Bea · 10 min fa" under it; the 4x2 adds "la scopri solo dentro US".
        String from = context.getString(R.string.us_widget_message_from, partner);
        String who = partner.isEmpty() || message.empty ? message.when
            : message.when.isEmpty() ? from : from + " · " + message.when;
        for (RemoteViews views : new RemoteViews[] { small, medium }) {
            views.setTextViewText(R.id.us_message_when, who);
            views.setViewVisibility(R.id.us_message_when, who.isEmpty() ? View.GONE : View.VISIBLE);
        }
        medium.setTextViewText(R.id.us_message_hint, message.hint);
        medium.setViewVisibility(R.id.us_message_hint, message.hint.isEmpty() ? View.GONE : View.VISIBLE);
        return UsWidgets.sized(options, small, medium);
    }

    private static RemoteViews fill(Context context, UsWidgets.State state, UsWidgetModels.Message message, String partner, int layout) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setOnClickPendingIntent(R.id.us_message_root, UsWidgets.open(context, message.destination, 4601));
        // The envelope's edge: the colour of whoever left it (widget del redesign, 26/11/2026).
        UsWidgetCharacter.Person them = UsWidgetCharacter.person(state.snapshot, false);
        UsWidgets.themedColor(views, context, R.id.us_message_stripe, "setColorFilter", them.day, them.night);
        views.setContentDescription(R.id.us_message_root, description(context, message, partner));
        return views;
    }

    static String description(Context context, UsWidgetModels.Message message, String partner) {
        if (message.empty) return message.text;
        String who = partner.isEmpty() ? context.getString(R.string.us_widget_other_person) : partner;
        return who + " " + Character.toLowerCase(message.text.charAt(0)) + message.text.substring(1)
            + (message.when.isEmpty() ? "" : ", " + message.when) + ". " + context.getString(R.string.us_widget_open);
    }
}
