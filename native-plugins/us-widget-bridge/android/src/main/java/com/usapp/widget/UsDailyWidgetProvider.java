package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.Layout;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.widget.RemoteViews;

/**
 * La domanda di oggi (founder, 04/11/2026; widget del redesign 26/11/2026):
 * the question first, in Fraunces and as big as it fits, then «Rispondi»
 * (the two of you blended at night, ceralacca on paper), which opens it in
 * US; the 4x2 adds their character, waving once they answered, and who has
 * answered. Never an answer. At midnight in Rome it asks to open US for the
 * new one: the widget never reads the network.
 */
public final class UsDailyWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        UsWidgets.refreshAll(context);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        UsWidgets.refresh(context, UsWidgets.DAILY, id);
    }
    @Override public void onDisabled(Context context) { UsWidgets.refreshAll(context); }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        UsWidgetModels.Daily daily = UsWidgetModels.daily(state.snapshot, state.now);
        String partner = UsWidgetContract.optObject(state.snapshot, "think").optString("partnerName", "").trim();
        String who = partner.isEmpty() ? context.getString(R.string.us_widget_other_person) : partner;
        String question = daily.shown() ? daily.question : context.getString(daily.state.equals(UsWidgetModels.Daily.STALE)
            ? R.string.us_widget_daily_new : R.string.us_widget_daily_open);
        String button = button(context, daily.state);

        UsWidgetCharacter.Person me = UsWidgetCharacter.person(state.snapshot, true);
        UsWidgetCharacter.Person them = UsWidgetCharacter.person(state.snapshot, false);
        RemoteViews small = base(context, R.layout.us_widget_daily, button, me, them);
        UsWidgetArt.serif(small, context, R.id.us_daily_question, question, 17f, 140, 4, false, Layout.Alignment.ALIGN_NORMAL);
        RemoteViews medium = base(context, R.layout.us_widget_daily_medium, button, me, them);
        UsWidgetArt.serif(medium, context, R.id.us_daily_question, question, 19f, 310, 3, false, Layout.Alignment.ALIGN_NORMAL);
        medium.setTextViewText(R.id.us_daily_status, status(context, daily.state, who, !partner.isEmpty()));
        // Their character: waving once they answered and you have not (personaggi.js reactionOf).
        UsWidgetCharacter.put(medium, context, R.id.us_daily_partner, them, UsWidgetCharacter.face(state, false), daily.state.equals("your_turn") ? "saluta" : "", 34);
        UsWidgetCharacter.glow(small, context, R.id.us_widget_glow, me, them, UsWidgetCharacter.CORNERS);
        UsWidgetCharacter.glow(medium, context, R.id.us_widget_glow, me, them, UsWidgetCharacter.CORNERS);
        int label = me.night;
        UsWidgets.themedColor(small, context, R.id.us_daily_label, "setTextColor", 0xFFB8452F, label);
        UsWidgets.themedColor(medium, context, R.id.us_daily_label, "setTextColor", 0xFFB8452F, label);
        String spoken = context.getString(R.string.us_widget_daily_name) + ". " + question + ". " + status(context, daily.state, who, !partner.isEmpty()).toString().replace('\n', ' ');
        small.setContentDescription(R.id.us_daily_root, spoken);
        medium.setContentDescription(R.id.us_daily_root, spoken);
        // The question turns at midnight in Rome.
        if (daily.shown()) state.needsUpdateAt(UsWidgetModels.nextRomeMidnight(state.now));
        return UsWidgets.sized(options, small, medium);
    }

    private static RemoteViews base(Context context, int layout, String button, UsWidgetCharacter.Person me, UsWidgetCharacter.Person them) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setOnClickPendingIntent(R.id.us_daily_root, UsWidgets.open(context, "daily", 4501));
        views.setOnClickPendingIntent(R.id.us_daily_answer, UsWidgets.open(context, "daily", 4502));
        views.setTextViewText(R.id.us_daily_answer, button);
        views.setContentDescription(R.id.us_daily_answer, button);
        UsWidgetCharacter.pill(views, context, R.id.us_daily_pill, me, them, 104, 36);
        return views;
    }

    /** The pill: «Rispondi» while you can answer, «Leggi» once both have, «Apri» otherwise. */
    static String button(Context context, String state) {
        switch (state) {
            case "todo": case "your_turn": return context.getString(R.string.us_widget_daily_answer);
            case "ready": return context.getString(R.string.us_widget_daily_read);
            default: return context.getString(R.string.us_widget_daily_button_open);
        }
    }

    /**
     * «Bea ha risposto. / Tocca a te» on two lines (ritocco, 14/12/2026: the
     * name's line is never cut by what follows), the part that asks something in bold.
     */
    static CharSequence status(Context context, String state, String who, boolean named) {
        String plain;
        String bold;
        switch (state) {
            case "todo": plain = ""; bold = context.getString(R.string.us_widget_daily_todo); break;
            case "your_turn": plain = (named ? context.getString(R.string.us_widget_daily_answered, who) : context.getString(R.string.us_widget_daily_answered_nameless)) + ".\n"; bold = capital(context.getString(R.string.us_widget_daily_turn)); break;
            case "waiting": plain = context.getString(R.string.us_widget_daily_you_answered) + ".\n"; bold = capital(context.getString(R.string.us_widget_daily_waiting_for, who)); break;
            case "ready": plain = ""; bold = context.getString(R.string.us_widget_daily_ready); break;
            default: return context.getString(R.string.us_widget_daily_new);
        }
        SpannableString text = new SpannableString(plain + bold);
        text.setSpan(new StyleSpan(Typeface.BOLD), plain.length(), text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return text;
    }


    private static String capital(String text) {
        return text.isEmpty() ? text : text.substring(0, 1).toUpperCase(java.util.Locale.getDefault()) + text.substring(1);
    }
}
