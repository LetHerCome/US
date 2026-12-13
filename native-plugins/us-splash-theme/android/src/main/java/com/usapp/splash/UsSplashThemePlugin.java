package com.usapp.splash;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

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
 */
@CapacitorPlugin(name = "UsSplashTheme")
public class UsSplashThemePlugin extends Plugin {
    static final String DEFAULT_STYLE = "AppTheme.NoActionBarLaunch";
    static final String BOOT_TAG = "UsBoot";
    private long createdAt = 0L;

    @Override
    public void load() {
        // The bridge loads its plugins while the activity is created.
        createdAt = SystemClock.elapsedRealtime();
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
