package com.usapp.widget;

import java.util.Locale;

/**
 * The widgets speak the phone's language, like the app (i18n.js): Italian
 * when the phone's first language is Italian, English on every other phone.
 * What has a Context reads strings.xml (English in values/, Italian in
 * values-it/); the models are pure Java without a Context, so they pick here.
 */
final class UsWidgetText {
    private UsWidgetText() {}

    static boolean italian() {
        return "it".equals(Locale.getDefault().getLanguage());
    }

    /** The Italian text on Italian phones, the English one elsewhere. */
    static String t(String it, String en) {
        return italian() ? it : en;
    }
}
