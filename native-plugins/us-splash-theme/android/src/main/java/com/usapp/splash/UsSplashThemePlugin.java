package com.usapp.splash;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebView;
import androidx.annotation.RequiresApi;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

/**
 * 18/10/2026: the launch splash takes the colour of the app theme ("Atmosfera").
 * Android 13+ remembers the splash theme an app sets for its next cold start
 * (SplashScreen.setSplashScreenTheme); older versions keep the default colour.
 * The web layer sends a theme id from a closed list, never a resource name.
 *
 * 13/12/2026, misure d'avvio (piano D): bootDone() is the end of an opening. It calls
 * Activity.reportFullyDrawn() (the «Fully drawn» line of ActivityTaskManager) and
 * writes one «UsBoot» line in logcat with the web steps (numbers only, see index.html
 * UsBoot), the ms since Android started the process and since this screen was created.
 *
 * 15/12/2026, the opening (founder: «se l'applicazione è ancora in background si riapre e
 * basta, se l'applicazione viene chiusa invece si deve rifare lo splash screen»). UsActivity
 * says, before the page exists, whether Android gave its screen back (savedInstanceState:
 * the phone closed US while it was in the background, still among the recent apps) or it
 * starts anew (swiped away, closed with Back, first time). The page reads it before its
 * first line as window.UsLaunchKind, 'restored' or 'fresh' (index.html UsForeground).
 */
@CapacitorPlugin(name = "UsSplashTheme")
public class UsSplashThemePlugin extends Plugin {
    static final String DEFAULT_STYLE = "AppTheme.NoActionBarLaunch";
    static final String BOOT_TAG = "UsBoot";
    private long createdAt = 0L;
    private static volatile String launchKind = "";
    // 1.7.1 (founder's video, 15/12/2026): 1.6 s of black between the system splash and the
    // opening. The splash now stays until the page has painted its first frame (painted()),
    // never longer than KEEP_MAX_MS: a page that never says so still opens.
    static final long KEEP_MAX_MS = 2500L;
    private static volatile boolean webPainted = false;

    /** Called by UsActivity before its bridge exists: given back by Android, or new. */
    public static void noteLaunch(Bundle savedInstanceState) {
        launchKind = launchKindOf(savedInstanceState != null);
        webPainted = false;
    }

    /** UsActivity's SplashScreen.setKeepOnScreenCondition: true while the page has not painted. */
    public static boolean keepSplash(long shownForMs) {
        return keepSplash(webPainted, shownForMs);
    }

    static boolean keepSplash(boolean painted, long shownForMs) {
        return !painted && shownForMs >= 0L && shownForMs < KEEP_MAX_MS;
    }

    static String launchKindOf(boolean restored) {
        return restored ? "restored" : "fresh";
    }

    /** The line the page reads before its own: only the two known words. */
    static String launchScript(String kind) {
        return "restored".equals(kind) || "fresh".equals(kind) ? "window.UsLaunchKind='" + kind + "';" : "";
    }

    @Override
    public void load() {
        // The bridge loads its plugins while the activity is created, before the page.
        createdAt = SystemClock.elapsedRealtime();
        String script = launchScript(launchKind);
        launchKind = "";
        if (script.isEmpty()) return;
        try {
            WebView webView = getBridge().getWebView();
            String appUrl = getBridge().getAppUrl();
            if (webView == null || appUrl == null || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
            // The same origin Capacitor gives its own first script.
            String origin = Uri.parse(appUrl).buildUpon().path(null).fragment(null).clearQuery().build().toString();
            WebViewCompat.addDocumentStartJavaScript(webView, script, Collections.singleton(origin));
        } catch (RuntimeException ignored) {
            // Without it the page keeps its own rule (30 minutes).
        }
    }

    /** Numbers, letters and = / . - _ only, at most 300 characters: never free text. */
    static String cleanLine(String line) {
        if (line == null) return "";
        String clean = line.replaceAll("[^A-Za-z0-9=/ ._-]", "").replaceAll(" +", " ").trim();
        return clean.length() > 300 ? clean.substring(0, 300) : clean;
    }

    /** Theme id → style of the app (styles.xml in res/values and res/values-v31). */
    static String styleFor(String theme) {
        if (theme == null) return DEFAULT_STYLE;
        switch (theme) {
            case "rose": return DEFAULT_STYLE + ".Rose";
            case "midnight": return DEFAULT_STYLE + ".Midnight";
            case "film": return DEFAULT_STYLE + ".Film";
            case "blue_hour": return DEFAULT_STYLE + ".BlueHour";
            case "graphite": return DEFAULT_STYLE + ".Graphite";
            default: return DEFAULT_STYLE;
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        Activity activity = getActivity();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || activity == null) {
            call.resolve(new JSObject().put("applied", false));
            return;
        }
        String name = styleFor(call.getString("theme", "")).replace('.', '_');
        int style = activity.getResources().getIdentifier(name, "style", activity.getPackageName());
        if (style == 0) {
            call.resolve(new JSObject().put("applied", false));
            return;
        }
        activity.runOnUiThread(() -> call.resolve(new JSObject().put("applied", apply(activity, style))));
    }

    /** The page's first frame is on screen (index.html, right after the opening): the splash may go. */
    @PluginMethod
    public void painted(PluginCall call) {
        webPainted = true;
        call.resolve();
    }

    @PluginMethod
    public void bootDone(PluginCall call) {
        long nowMs = SystemClock.elapsedRealtime();
        long process = nowMs - Process.getStartElapsedRealtime();
        long activity = createdAt > 0L ? nowMs - createdAt : -1L;
        String versionCode = "";
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? String.valueOf(info.getLongVersionCode()) : String.valueOf(info.versionCode);
        } catch (Exception ignored) {
            // The version is only a label of the line.
        }
        Log.i(BOOT_TAG, cleanLine(call.getString("line", "")) + " process=" + process + " activity=" + activity + " vc=" + versionCode);
        Activity current = getActivity();
        if (current != null) {
            current.runOnUiThread(() -> {
                try {
                    current.reportFullyDrawn();
                } catch (RuntimeException ignored) {
                    // Measuring never breaks the app.
                }
            });
        }
        call.resolve(new JSObject().put("process", process).put("activity", activity).put("versionCode", versionCode));
    }

    @RequiresApi(Build.VERSION_CODES.TIRAMISU)
    private static boolean apply(Activity activity, int style) {
        try {
            activity.getSplashScreen().setSplashScreenTheme(style);
            return true;
        } catch (RuntimeException error) {
            return false;
        }
    }
}
