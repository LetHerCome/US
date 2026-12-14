package com.usapp.widget;

import android.animation.ArgbEvaluator;
import android.animation.Keyframe;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;

/**
 * Ti penso from the widget: the tap counts at once (UsThinkWidgetActionReceiver)
 * and this transparent moment over the Home screen gives the widget's heart
 * its pop, the app's heart (UsUiFoundation.heart): squeezed to .72, past its
 * size to 1.3, settled, in 440 ms, with a wave that opens out. A widget
 * cannot animate itself. Since 14/12/2026 (Ti penso B) the heart is in the
 * widget's corner and counts: this one is drawn exactly over it, in the
 * couple's two colours, with the same «×7» inside. With animations off it
 * only counts. Not exported: only the widget's own PendingIntent opens it.
 */
public final class UsThinkHeartActivity extends Activity {
    private static final int ROSA = 0xFFFF7C96;
    private static final int LILLA = 0xFFA98BFF;

    /**
     * Ti penso ×N (27/11/2026): while the heart is up it covers the widget,
     * so a tap on it is one more tap on the widget (the receiver counts it),
     * with its own pop; it closes a moment after the last one. 03/12/2026
     * («non mi fa cliccare più volte»): 1.6 s, not 0.7. Once it had closed,
     * the next tap reopened it from the launcher, slower than the burst, so
     * the taps of a calm rhythm never added up.
     */
    private static final long LINGER_MS = 1_600;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable closer = this::close;
    private ObjectAnimator pop;
    private ValueAnimator opening;
    private View root;

    private ImageView heart;
    private int glyph;
    private int from = ROSA, to = LILLA;

    /** One more tap; the heart shows how many so far. False when nothing can be sent. */
    private boolean tap() {
        // A plain call, not a broadcast (14/12/2026): Android hands a process one
        // broadcast at a time, and the taps queued up instead of adding up.
        int taps = UsThinkWidgetActionReceiver.tap(this);
        if (taps > 0 && heart != null) {
            heart.setImageBitmap(UsWidgetCharacter.thinkHeart(glyph, from, to, "×" + taps, false,
                UsWidgetCharacter.bold(this)));
        }
        return taps > 0;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The tap first: it never waits for the animation.
        boolean counted = tap();
        Rect bounds = getIntent().getSourceBounds();
        float motion = Settings.Global.getFloat(getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f);
        if (!counted || bounds == null || bounds.isEmpty() || motion == 0f) {
            close();
            return;
        }
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        // Screen coordinates, like the widget's bounds.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        FrameLayout root = new FrameLayout(this);
        this.root = root;
        // Exactly over the widget's counting heart: the corner of the 2x2
        // (us_widget_think.xml: 56dp, 6dp from the top and the end), the end
        // of the 4x2 (us_widget_think_medium.xml: 58dp, 16dp from the end).
        float density = getResources().getDisplayMetrics().density;
        boolean wide = bounds.width() >= UsWidgets.MEDIUM_MIN_WIDTH_DP * density;
        glyph = Math.round((wide ? 58 : 56) * density);
        int centerX = bounds.right - Math.round((wide ? 16 + 29 : 6 + 28) * density);
        int centerY = wide ? bounds.centerY() : bounds.top + Math.round((6 + 28) * density);
        int size = Math.round(glyph * 1.6f);
        // The couple's two colours, as the widget paints its heart.
        org.json.JSONObject snapshot = new UsWidgetStore(this).read();
        boolean night = UsWidgets.night(this);
        UsWidgetCharacter.Person me = UsWidgetCharacter.person(snapshot, true), them = UsWidgetCharacter.person(snapshot, false);
        from = night ? me.night : me.day;
        to = night ? them.night : them.day;
        int ringFrom = from, ringTo = to;
        GradientDrawable ring = new GradientDrawable();
        ring.setShape(GradientDrawable.OVAL);
        ring.setColor(Color.TRANSPARENT);
        View wave = new View(this);
        wave.setBackground(ring);
        root.addView(wave, at(size, centerX - size / 2, centerY - size / 2));

        heart = new ImageView(this);
        heart.setImageBitmap(UsWidgetCharacter.thinkHeart(glyph, from, to, "×1", false,
            UsWidgetCharacter.bold(this)));
        root.addView(heart, at(glyph, centerX - glyph / 2, centerY - glyph / 2));
        setContentView(root);
        root.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);

        // The heart: squeezed at the touch, snaps past its size, settles (440 ms).
        Keyframe k0 = Keyframe.ofFloat(0f, 1f);
        Keyframe k1 = Keyframe.ofFloat(0.14f, 0.72f);
        k1.setInterpolator(new PathInterpolator(0.4f, 0f, 1f, 1f));
        Keyframe k2 = Keyframe.ofFloat(0.48f, 1.3f);
        k2.setInterpolator(new PathInterpolator(0.2f, 1.4f, 0.4f, 1f));
        Keyframe k3 = Keyframe.ofFloat(0.74f, 0.96f);
        k3.setInterpolator(new AccelerateDecelerateInterpolator());
        Keyframe k4 = Keyframe.ofFloat(1f, 1f);
        k4.setInterpolator(new DecelerateInterpolator());
        pop = ObjectAnimator.ofPropertyValuesHolder(heart,
            PropertyValuesHolder.ofKeyframe(View.SCALE_X, k0, k1, k2, k3, k4),
            PropertyValuesHolder.ofKeyframe(View.SCALE_Y, k0.clone(), k1.clone(), k2.clone(), k3.clone(), k4.clone()));
        pop.setDuration(440);

        // The wave: a thick rosa ring that opens out, turns lilla and thins away (420 ms).
        float thick = size / 7f;
        ArgbEvaluator colors = new ArgbEvaluator();
        opening = ValueAnimator.ofFloat(0f, 1f);
        opening.setStartDelay(30);
        opening.setDuration(420);
        opening.setInterpolator(new PathInterpolator(0.16f, 1f, 0.3f, 1f));
        opening.addUpdateListener((animation) -> {
            float t = (float) animation.getAnimatedValue();
            ring.setStroke(Math.max(0, Math.round(thick * (1 - t))), (int) colors.evaluate(t, ringFrom, ringTo));
            float scale = 0.8f + (1.55f - 0.8f) * t;
            wave.setScaleX(scale);
            wave.setScaleY(scale);
            wave.setAlpha(0.85f * (1 - t));
        });
        // A tap on the heart (over the widget) is one more tap; elsewhere it closes.
        // Founder, 27/11/2026 (Samsung): only the first tap counted. The launcher's bounds and the
        // touch can sit in slightly different spaces (status bar, display scaling), so a quick second
        // tap on the heart landed «elsewhere» and closed it. A generous area around the widget, in
        // screen and in window coordinates, counts as the heart; only a tap far away closes.
        Rect target = new Rect(bounds);
        int margin = Math.max(bounds.width(), bounds.height());
        target.inset(-margin, -margin);
        root.setOnTouchListener((view, event) -> {
            if (event.getActionMasked() != MotionEvent.ACTION_DOWN) return true;
            boolean onScreen = target.contains(Math.round(event.getRawX()), Math.round(event.getRawY()));
            boolean inWindow = target.contains(Math.round(event.getX()), Math.round(event.getY()));
            if (onScreen || inWindow) again();
            else close();
            return true;
        });
        play();
    }

    private void play() {
        pop.cancel();
        opening.cancel();
        pop.start();
        opening.start();
        handler.removeCallbacks(closer);
        handler.postDelayed(closer, LINGER_MS);
    }

    private void again() {
        if (!tap()) return;
        if (root != null) root.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        play();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(closer);
        super.onDestroy();
    }

    private static FrameLayout.LayoutParams at(int size, int left, int top) {
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(size, size);
        params.leftMargin = left;
        params.topMargin = top;
        return params;
    }

    private void close() {
        // The heart was up and is gone: the taps counted so far leave now. With
        // animations off it never came up, and the taps add up on the burst's timer.
        if (root != null) UsThinkWidgetActionReceiver.sendNow(this);
        finish();
        overridePendingTransition(0, 0);
    }
}
