package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.text.Layout;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/**
 * Post-it (founder, 04/11/2026; widget del redesign 26/11/2026): the newest
 * post-it of the couple's board on its paper (yellow, pink, blue, green, the
 * same in both themes), turned a little on the card, its words in Fraunces
 * italic, the tape in the colour of whoever wrote it and "+2" when there are
 * others. The 4x2 shows the last two, one each when you both wrote. The tap
 * opens the board in Noi; nobody writes on the widget.
 */
public final class UsPostitWidgetProvider extends AppWidgetProvider {
    private static final int INK = 0xFF1A1020;

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        UsWidgets.refreshAll(context);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        UsWidgets.refresh(context, UsWidgets.POSTIT, id);
    }
    @Override public void onDisabled(Context context) { UsWidgets.refreshAll(context); }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        JSONObject postit = UsWidgetContract.optObject(state.snapshot, "postit");
        boolean written = "ready".equals(postit.optString("state", "")) && !postit.optString("text", "").isEmpty();
        String text = written ? postit.optString("text", "")
            : context.getString(state.snapshot == null ? R.string.us_widget_connect : R.string.us_widget_postit_empty);
        String color = written ? postit.optString("color", "yellow") : "yellow";
        String by = postit.optString("by", "");
        int more = written ? postit.optInt("more", 0) : 0;
        String partner = UsWidgetContract.optObject(state.snapshot, "think").optString("partnerName", "").trim();
        String who = !written ? "" : by.equals("me") ? context.getString(R.string.us_widget_you)
            : by.equals("partner") ? (partner.isEmpty() ? context.getString(R.string.us_widget_person) : partner) : "";
        JSONObject second = UsWidgetContract.optObject(postit, "second");
        String secondText = written ? second.optString("text", "") : "";

        RemoteViews small = new RemoteViews(context.getPackageName(), R.layout.us_widget_postit);
        RemoteViews medium = new RemoteViews(context.getPackageName(), R.layout.us_widget_postit_medium);
        String spoken = (who.isEmpty() ? context.getString(R.string.us_widget_postit_name) : context.getString(R.string.us_widget_postit_by, who)) + ": " + text
            + (more > 0 ? ". " + context.getString(R.string.us_widget_postit_others, more) : "") + ". " + context.getString(R.string.us_widget_postit_open);
        for (RemoteViews views : new RemoteViews[] { small, medium }) {
            boolean wide = views == medium;
            views.setOnClickPendingIntent(R.id.us_postit_root, UsWidgets.open(context, "postit", 5001));
            views.setInt(R.id.us_postit_paper, "setBackgroundResource", paper(color));
            // Who wrote it sits on the note (ritocco, 14/12/2026), so the words keep three lines.
            boolean signed = by(views, context, state, R.id.us_postit_by, written ? by : "", wide ? 30 : 32);
            UsWidgetArt.serif(views, context, R.id.us_postit_text, text, wide ? 16f : 17f, wide ? 130 : 120, signed ? 3 : 4, true, Layout.Alignment.ALIGN_NORMAL, INK, INK);
            tape(views, context, state, R.id.us_postit_tape, written ? by : "");
            UsWidgetCharacter.glow(views, context, R.id.us_widget_glow, UsWidgetCharacter.person(state.snapshot, true), UsWidgetCharacter.person(state.snapshot, false), UsWidgetCharacter.CORNERS);
            // The 4x2 counts what is not on it.
            int left = wide && !secondText.isEmpty() ? more - 1 : more;
            views.setTextViewText(R.id.us_postit_more, "+" + left);
            views.setViewVisibility(R.id.us_postit_more, left > 0 ? View.VISIBLE : View.GONE);
            views.setContentDescription(R.id.us_postit_root, spoken);
        }
        medium.setViewVisibility(R.id.us_postit_second, secondText.isEmpty() ? View.INVISIBLE : View.VISIBLE);
        if (!secondText.isEmpty()) {
            medium.setInt(R.id.us_postit_paper2, "setBackgroundResource", paper(second.optString("color", "yellow")));
            boolean signed = by(medium, context, state, R.id.us_postit_by2, second.optString("by", ""), 30);
            UsWidgetArt.serif(medium, context, R.id.us_postit_text2, secondText, 16f, 130, signed ? 3 : 4, true, Layout.Alignment.ALIGN_NORMAL, INK, INK);
            tape(medium, context, state, R.id.us_postit_tape2, second.optString("by", ""));
        }
        return UsWidgets.sized(options, small, medium);
    }

    /** The avatar of whoever wrote it, in the note's corner; nobody known, none. */
    private static boolean by(RemoteViews views, Context context, UsWidgets.State state, int id, String by, int widthDp) {
        boolean known = by.equals("me") || by.equals("partner");
        views.setViewVisibility(id, known ? View.VISIBLE : View.GONE);
        if (known) UsWidgetCharacter.put(views, context, id, UsWidgetCharacter.person(state.snapshot, by.equals("me")), UsWidgetCharacter.face(state, by.equals("me")), "", widthDp);
        return known;
    }

    /** The tape in the colour of whoever wrote it; nobody known, none. */
    private static void tape(RemoteViews views, Context context, UsWidgets.State state, int id, String by) {
        boolean known = by.equals("me") || by.equals("partner");
        views.setViewVisibility(id, known ? View.VISIBLE : View.INVISIBLE);
        if (!known) return;
        UsWidgetCharacter.Person p = UsWidgetCharacter.person(state.snapshot, by.equals("me"));
        UsWidgets.themedColor(views, context, id, "setColorFilter", p.day, p.night);
    }

    static int paper(String color) {
        switch (color) {
            case "pink": return R.drawable.us_widget_postit_pink;
            case "blue": return R.drawable.us_widget_postit_blue;
            case "green": return R.drawable.us_widget_postit_green;
            default: return R.drawable.us_widget_postit_yellow;
        }
    }
}
