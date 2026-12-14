package com.usapp.widget;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * The widget gallery on a phone or an emulator (UsWidgetGallery): PNGs in the
 * test app's files (Android/data/com.usapp.widget.test/files/gallery).
 *
 * ./gradlew :us-widget-bridge:connectedDebugAndroidTest, then adb pull.
 * Without a phone: ./gradlew :us-widget-bridge:testDebugUnitTest draws the
 * same gallery on the PC (UsWidgetGalleryJvmTest).
 */
@RunWith(AndroidJUnit4.class)
public class UsWidgetGalleryTest {
    @Test
    public void drawsEveryWidget() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Context assets = InstrumentationRegistry.getInstrumentation().getContext();
        UsWidgetGallery.drawAll(context, (name) -> {
            try (InputStream in = assets.getAssets().open(name); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int n; (n = in.read(buffer)) > 0; ) bytes.write(buffer, 0, n);
                return bytes.toByteArray();
            }
        }, new File(context.getExternalFilesDir(null), "gallery"));
    }
}
