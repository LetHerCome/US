package com.usapp.widget;

import static org.junit.Assert.assertTrue;

import android.content.Context;
import androidx.test.core.app.ApplicationProvider;
import java.io.File;
import java.nio.file.Files;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/**
 * The widget gallery on the PC, without a phone or an emulator (14/12/2026):
 * the real providers and layouts, drawn by Robolectric's native graphics.
 * PNGs in build/widget-gallery.
 *
 * ./gradlew :us-widget-bridge:testDebugUnitTest --tests "*UsWidgetGalleryJvmTest"
 */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, qualifiers = "it-rIT-w411dp-h891dp-xxhdpi")
public class UsWidgetGalleryJvmTest {
    @Test
    public void drawsEveryWidget() throws Exception {
        Context context = ApplicationProvider.getApplicationContext();
        File assets = new File("src/androidTest/assets");
        File out = new File("build/widget-gallery");
        UsWidgetGallery.drawAll(context, (name) -> Files.readAllBytes(new File(assets, name).toPath()), out);
        String[] drawn = out.list();
        assertTrue("every widget drawn", drawn != null && drawn.length >= 80);
    }
}
