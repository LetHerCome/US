package com.usapp.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * The widget picker's previews with the couple's own avatars (founder,
 * 14/12/2026: «le anteprime dei personaggini dobbiamo toglierle, ormai
 * solamente avatar»). From Android 15 an app may hand the picker a drawn
 * widget for each provider: here the real widget, as it would look once
 * placed. Older phones, and launchers that do not ask for it, keep the
 * bundled pictures (us_widget_preview_*.png, the app's starting avatars).
 * Android limits how often this may be called, so it is done rarely
 * (UsWidgetModels.previewDue) and taken away at sign-out.
 */
final class UsWidgetPreviews {
    private static final String PREFS = "us_widget_previews", AT = "at", OWNER = "owner";
    /** Kind, then the size the picture is drawn at (dp): the square ones 2x2, the three wide ones 4x2. */
    private static final String[][] SIZES = {
        { UsWidgets.THINK, "172", "172" }, { UsWidgets.POSTIT, "172", "172" }, { UsWidgets.PHOTO, "172", "172" },
        { UsWidgets.MESSAGE, "172", "172" }, { UsWidgets.MEMORIES, "172", "172" }, { UsWidgets.LAVAGNA, "172", "172" },
        { UsWidgets.NOI, "356", "172" }, { UsWidgets.DAILY, "356", "172" }, { UsWidgets.STATUS, "356", "172" } };

    private UsWidgetPreviews() {}

    static void update(Context context, UsWidgets.State state) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String owner = state.snapshot == null ? "" : state.store.owner();
            long now = System.currentTimeMillis();
            if (!UsWidgetModels.previewDue(prefs.getLong(AT, 0), prefs.getString(OWNER, ""), owner, now)) return;
            // Written first: a launcher that refuses must not be asked again at every refresh.
            prefs.edit().putLong(AT, now).putString(OWNER, owner).apply();
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            for (String[] size : SIZES) {
                ComponentName provider = new ComponentName(context, UsWidgets.providerFor(size[0]));
                if (owner.isEmpty()) {
                    manager.removeWidgetPreview(provider, AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN);
                    continue;
                }
                RemoteViews views = UsWidgets.render(context, size[0], state, options(Integer.parseInt(size[1]), Integer.parseInt(size[2])));
                manager.setWidgetPreview(provider, AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN, views);
            }
        } catch (Throwable ignored) {
            // The previews are an extra: nothing here may stop the widgets from refreshing.
        }
    }

    /** One layout, the one of this size (the picker draws the picture once, it does not pick by size). */
    private static Bundle options(int widthDp, int heightDp) {
        Bundle options = new Bundle();
        options.putBoolean(UsWidgets.OPTION_SINGLE, true);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, widthDp);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, widthDp);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, heightDp);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, heightDp);
        return options;
    }
}
