package com.usapp.widget;

import android.content.Context;
import java.util.Map;
import org.json.JSONObject;

/**
 * Widget signals (founder, 27/11/2026): the other person changed colour,
 * shape or outfit, or left the couple, while US was closed. The server sends
 * a silent FCM v3 packet (native-push-transport.mjs widgetSignal); the app's
 * messaging service checks the installation and calls apply() under the
 * owner gate's lock. Nothing else in the packet: no name, photo or text.
 *
 *  - "look": shape, head, face and two colours, validated again here by
 *    UsWidgetContract.character, written into this account's snapshot;
 *  - "status" (Come stai che conta, 27/11/2026, D13): their Come stai, one
 *    of the twelve keys, the words' form and the server's two instants,
 *    validated again by UsWidgetContract.statusPerson;
 *  - "clear": the same cleanup as logout (credential, snapshot, photos,
 *    portraits), so the widgets forget the partner's name, photo and Come stai;
 *  - "think" (widget in tempo reale, 03/12/2026): their last Ti penso, its
 *    instant and taps («Bea ti ha pensato 5 volte» with US closed);
 *  - "board": the couple's lavagna or post-its changed. Nothing of them is in
 *    the packet: pullBoard fetches them (widget-board-read, the Ti penso
 *    credential), outside the owner gate's lock because it uses the network.
 */
public final class UsWidgetSignals {
    private UsWidgetSignals() {}

    /** True when the widget state changed and the widgets should be redrawn. */
    public static boolean apply(Context context, Map<String, String> data) {
        if (context == null || data == null) return false;
        final Context app = context.getApplicationContext();
        final String signal = data.get("s");
        if ("clear".equals(signal)) {
            new UsWidgetCredentialStore(app).clear();
            new UsWidgetStore(app).clearAll();
            return true;
        }
        if ("status".equals(signal)) {
            try {
                final JSONObject status = new JSONObject();
                for (String key : new String[] { "status", "form", "at", "until" }) {
                    final String value = data.get(key);
                    status.put(key, value == null ? "" : value);
                }
                return new UsWidgetStore(app).writePartnerStatus(status);
            } catch (Exception ignored) {
                return false;
            }
        }
        if ("think".equals(signal)) return new UsWidgetStore(app).writePartnerThink(data.get("at"), data.get("n"));
        if (!"look".equals(signal)) return false;
        try {
            final JSONObject look = new JSONObject();
            for (String key : new String[] { "shape", "head", "face", "color", "day" }) {
                final String value = data.get(key);
                look.put(key, value == null ? "" : value);
            }
            return new UsWidgetStore(app).writePartnerLook(look);
        } catch (Exception ignored) {
            return false;
        }
    }

    /** True for the signal pullBoard handles (network, outside the lock). */
    public static boolean isBoard(Map<String, String> data) {
        return data != null && "board".equals(data.get("s"));
    }

    /**
     * Fetches the couple's lavagna or post-its for this installation's owner
     * and writes them. Runs on the messaging thread (FCM allows the time);
     * the owner is checked again before writing, so a logout in between wins.
     */
    public static boolean pullBoard(Context context, Map<String, String> data) {
        if (context == null || !isBoard(data)) return false;
        final String kind = data.get("kind");
        if (!"lavagna".equals(kind) && !"postit".equals(kind)) return false;
        final Context app = context.getApplicationContext();
        final UsWidgetStore store = new UsWidgetStore(app);
        final String owner = store.owner();
        if (owner.isEmpty()) return false;
        final UsWidgetCredentialStore credentials = new UsWidgetCredentialStore(app);
        final String token = credentials.readToken(owner);
        if (token.isEmpty()) return false;
        final JSONObject answer = new UsWidgetActionClient().readBoard(credentials.functionsBase(owner), token, kind);
        if (answer == null || !owner.equals(store.owner())) return false;
        if (answer.optBoolean("unauthorized", false)) {
            credentials.clear();
            return true;
        }
        return store.writeBoard(owner, kind, answer);
    }

    public static void refresh(Context context) {
        UsWidgets.refreshAll(context);
    }
}
