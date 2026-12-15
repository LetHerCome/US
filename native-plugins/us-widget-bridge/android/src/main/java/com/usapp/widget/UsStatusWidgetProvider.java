package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * Come stai (founder, 04/11/2026; widget del redesign 26/11/2026, «Voi due»
 * of personaggi D11): your characters, with the face of your Come stai and
 * what you wear, your names and the state; the 2x2 is the other person. The
 * tap opens the twelve in US, the widget never writes. A state lasts twelve
 * hours; from 22 to 6 the characters sleep, as in the app.
 */
public final class UsStatusWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        UsWidgets.refreshAll(context);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        UsWidgets.refresh(context, UsWidgets.STATUS, id);
    }
    @Override public void onDisabled(Context context) { UsWidgets.refreshAll(context); }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        JSONObject status = UsWidgetContract.optObject(state.snapshot, "status");
        UsWidgetModels.StatusPerson me = UsWidgetModels.statusPerson(UsWidgetContract.optObject(status, "me"), state.now);
        UsWidgetModels.StatusPerson partner = UsWidgetModels.statusPerson(UsWidgetContract.optObject(status, "partner"), state.now);
        state.needsUpdateAt(me.nextChange);
        state.needsUpdateAt(partner.nextChange);
        String partnerName = UsWidgetContract.optObject(state.snapshot, "think").optString("partnerName", "").trim();
        String name = partnerName.isEmpty() ? context.getString(R.string.us_widget_person) : partnerName;
        UsWidgetCharacter.Person mine = UsWidgetCharacter.person(state.snapshot, true);
        UsWidgetCharacter.Person theirs = UsWidgetCharacter.person(state.snapshot, false);
        String myFace = UsWidgetCharacter.face(state, true);
        String theirFace = UsWidgetCharacter.face(state, false);

        RemoteViews small = new RemoteViews(context.getPackageName(), R.layout.us_widget_status);
        RemoteViews medium = new RemoteViews(context.getPackageName(), R.layout.us_widget_status_medium);
        String spoken = spoken(context, context.getString(R.string.us_widget_you), me) + ". " + spoken(context, name, partner)
            + ". " + context.getString(R.string.us_widget_status_open);
        UsWidgetCharacter.put(small, context, R.id.us_status_partner, theirs, theirFace, "", 88);
        UsWidgetCharacter.put(medium, context, R.id.us_status_me, mine, myFace, "", 80);
        UsWidgetCharacter.put(medium, context, R.id.us_status_partner, theirs, theirFace, "", 76);
        UsWidgetCharacter.glow(small, context, R.id.us_widget_glow, null, theirs, UsWidgetCharacter.TOP);
        UsWidgetCharacter.glow(medium, context, R.id.us_widget_glow, mine, theirs, UsWidgetCharacter.TOP);
        medium.setTextViewText(R.id.us_status_me_line, me.shown ? capital(me.line) : context.getString(R.string.us_widget_status_tell));
        for (RemoteViews views : new RemoteViews[] { small, medium }) {
            views.setOnClickPendingIntent(R.id.us_status_root, UsWidgets.open(context, "status", 4801));
            views.setTextViewText(R.id.us_status_partner_name, name);
            views.setTextViewText(R.id.us_status_partner_line, partner.shown ? capital(partner.line) : context.getString(R.string.us_widget_status_none));
            views.setContentDescription(R.id.us_status_root, spoken);
        }
        return UsWidgets.sized(options, small, medium);
    }

    /** "innamorata · da 1 ora" → "Innamorata · da 1 ora". */
    static String capital(String line) {
        if (line == null || line.isEmpty()) return "";
        return line.substring(0, 1).toUpperCase(java.util.Locale.ITALIAN) + line.substring(1);
    }

    static String spoken(Context context, String name, UsWidgetModels.StatusPerson person) {
        return name + ": " + (person.shown ? person.line : context.getString(R.string.us_widget_status_none_lower));
    }
}
