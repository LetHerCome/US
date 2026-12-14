package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.text.Layout;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.util.ArrayMap;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Map;

/**
 * Distanza e batteria, Foto protagonista (founder, 02/11/2026); it replaced
 * Noi and its map. Since 04/11/2026 only the other person: an illustration
 * with a dotted path and a heart, her small portrait and name, the distance
 * the app computed in Fraunces (never a map, never where you are), how old
 * it is and her battery. 2x2 and 4x2;
 * a Noi placed before as 2x1 gets a one-row card. The class name is stable:
 * placed widgets keep working.
 */
public final class UsNoiWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        UsWidgets.refreshAll(context);
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        UsWidgets.refresh(context, UsWidgets.NOI, id);
    }
    @Override public void onDisabled(Context context) { UsWidgets.refreshAll(context); }

    static RemoteViews render(Context context, UsWidgets.State state, Bundle options) {
        UsWidgetModels.Couple couple = UsWidgetModels.couple(state.snapshot, state.now);
        String partner = UsWidgetContract.optObject(state.snapshot, "think").optString("partnerName", "").trim();
        state.needsUpdateAt(couple.batteryNextChange);
        state.needsUpdateAt(couple.distanceNextChange);
        RemoteViews row = fill(context, state, couple, partner, R.layout.us_widget_noi, 26f, 150);
        RemoteViews small = fill(context, state, couple, partner, R.layout.us_widget_noi_small, 38f, 140);
        RemoteViews medium = fill(context, state, couple, partner, R.layout.us_widget_noi_medium, 34f, 150);
        // 2x1: the battery, or how old the distance is when the battery is unknown.
        if (!couple.batteryShown()) {
            row.setViewVisibility(R.id.us_noi_battery, View.VISIBLE);
            row.setTextViewText(R.id.us_noi_battery, couple.distanceAgo);
        }
        // 2x2 and 4x2 (ritocco, 14/12/2026): the avatars, each name whole under its own, the battery a
        // chip in the corner, a small heart on the thread, a light of each colour from its side.
        UsWidgetCharacter.Person me = UsWidgetCharacter.person(state.snapshot, true);
        UsWidgetCharacter.Person them = UsWidgetCharacter.person(state.snapshot, false);
        String theirFace = UsWidgetCharacter.face(state, false);
        UsWidgetCharacter.put(small, context, R.id.us_noi_partner, them, theirFace, "", 36);
        UsWidgetCharacter.put(medium, context, R.id.us_noi_partner, them, theirFace, "", 64);
        UsWidgetCharacter.put(medium, context, R.id.us_noi_me, me, UsWidgetCharacter.face(state, true), "", 64);
        UsWidgetCharacter.heart(medium, context, R.id.us_noi_heart, me, them, 14, true);
        UsWidgetCharacter.glow(small, context, R.id.us_widget_glow, null, them, UsWidgetCharacter.CORNERS);
        UsWidgetCharacter.glow(medium, context, R.id.us_widget_glow, me, them, UsWidgetCharacter.BOTTOM);
        String name = partner.isEmpty() ? context.getString(R.string.us_widget_person) : partner;
        for (RemoteViews views : new RemoteViews[] { small, medium }) {
            UsWidgets.themedColor(views, context, R.id.us_noi_label, "setTextColor", 0xFFB8452F, me.night);
            views.setViewVisibility(R.id.us_noi_battery_row, couple.batteryShown() ? View.VISIBLE : View.GONE);
            views.setTextViewText(R.id.us_noi_partner_name, name);
            views.setTextViewText(R.id.us_noi_caption, couple.distanceAgo);
            views.setViewVisibility(R.id.us_noi_caption, couple.distanceAgo.isEmpty() ? View.GONE : View.VISIBLE);
        }
        if (!UsWidgets.single(options) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> sizes = new ArrayMap<>();
            sizes.put(new SizeF(110f, 40f), row);
            sizes.put(new SizeF(110f, 110f), small);
            sizes.put(new SizeF(UsWidgets.MEDIUM_MIN_WIDTH_DP, 110f), medium);
            return new RemoteViews(sizes);
        }
        int width = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int height = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (width >= UsWidgets.MEDIUM_MIN_WIDTH_DP && height >= 110) return medium;
        return height >= 110 ? small : row;
    }

    private static RemoteViews fill(Context context, UsWidgets.State state, UsWidgetModels.Couple couple, String partner, int layout,
                                    float distanceSp, int distanceWidthDp) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setOnClickPendingIntent(R.id.us_noi_root, UsWidgets.open(context, "noi", 4401));
        UsWidgetArt.serif(views, context, R.id.us_noi_distance, distance(context, couple), distanceSp, distanceWidthDp, 2, false,
            layout == R.layout.us_widget_noi_medium ? Layout.Alignment.ALIGN_CENTER : Layout.Alignment.ALIGN_NORMAL);
        renderBattery(context, views, couple);
        views.setContentDescription(R.id.us_noi_root, description(context, couple, partner));
        return views;
    }

    /** "12 km" with a smaller unit, as on the board; "< 3 km" (the app's "meno di 3 km"
     *  does not fit this big serif); or "Distanza non ancora nota". */
    static CharSequence distance(Context context, UsWidgetModels.Couple couple) {
        if (!couple.distanceNear && couple.distanceText.isEmpty()) {
            // A sentence, not a number: small, so it never covers the portraits.
            SpannableString unknown = new SpannableString(context.getString(R.string.us_widget_noi_unknown));
            unknown.setSpan(new RelativeSizeSpan(0.36f), 0, unknown.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            return unknown;
        }
        String shown = couple.distanceNear ? "< 3 km" : couple.distanceText;
        SpannableString text = new SpannableString(shown);
        int space = shown.lastIndexOf(' ');
        if (space > 0) text.setSpan(new RelativeSizeSpan(0.47f), space + 1, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return text;
    }

    // Batteria del partner: the glyph and the percentage. Older than an hour it
    // is quieter; low and not charging, corallo.
    private static void renderBattery(Context context, RemoteViews views, UsWidgetModels.Couple couple) {
        int visibility = couple.batteryShown() ? View.VISIBLE : View.GONE;
        views.setViewVisibility(R.id.us_noi_battery_icon, visibility);
        views.setViewVisibility(R.id.us_noi_battery, visibility);
        if (!couple.batteryShown()) return;
        int color = couple.batteryOld ? 0x996B5F5A : couple.batteryLow() ? 0xFFB3261E : 0xFF231B1D;
        int dark = couple.batteryOld ? 0x66F7EFE9 : couple.batteryLow() ? 0xFFFF8B7B : 0xFFF7EFE9;
        int glyph;
        switch (couple.batteryGlyph()) {
            case "charging": glyph = R.drawable.us_widget_battery_charging; break;
            case "low": glyph = R.drawable.us_widget_battery_low; break;
            case "medium": glyph = R.drawable.us_widget_battery_medium; break;
            default: glyph = R.drawable.us_widget_battery_high;
        }
        views.setImageViewResource(R.id.us_noi_battery_icon, glyph);
        UsWidgets.themedColor(views, context, R.id.us_noi_battery_icon, "setColorFilter", color, dark);
        views.setTextViewText(R.id.us_noi_battery, couple.batteryLevel + "%");
        UsWidgets.themedColor(views, context, R.id.us_noi_battery, "setTextColor", color, dark);
    }

    static String description(Context context, UsWidgetModels.Couple couple, String partner) {
        String distance = couple.distanceNear ? context.getString(R.string.us_widget_noi_near)
            : couple.distanceText.isEmpty() ? context.getString(R.string.us_widget_noi_unknown)
            : context.getString(R.string.us_widget_noi_distance, couple.distanceText);
        return distance + (couple.distanceAgo.isEmpty() ? "" : ", " + couple.distanceAgo)
            + batteryDescription(context, couple, partner) + ". " + context.getString(R.string.us_widget_noi_open);
    }

    static String batteryDescription(Context context, UsWidgetModels.Couple couple, String partner) {
        if (!couple.batteryShown()) return "";
        return ". " + (partner.isEmpty() ? context.getString(R.string.us_widget_noi_battery, couple.batteryLevel)
                : context.getString(R.string.us_widget_noi_battery_of, partner, couple.batteryLevel))
            + (couple.batteryCharging ? ", " + context.getString(R.string.us_widget_noi_charging) : "")
            + (couple.batteryOld ? ", " + context.getString(R.string.us_widget_noi_battery_old) : "");
    }
}
