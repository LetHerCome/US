package com.usapp.splash;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class UsSplashThemePluginTest {
    @Test
    public void bootLineKeepsTheNumbers() {
        String line = "resumed=0 reason=oggi page=120 script=980 session=1010 couple=1600 oggi=2100 shown=2500 long=4/310/120";
        assertEquals(line, UsSplashThemePlugin.cleanLine(line));
    }

    @Test
    public void bootLineDropsFreeText() {
        assertEquals("reason=oggi name=beax", UsSplashThemePlugin.cleanLine("reason=oggi  name=\"bea\"\n<x>"));
        assertEquals("", UsSplashThemePlugin.cleanLine(null));
        assertTrue(UsSplashThemePlugin.cleanLine("x".repeat(500)).length() <= 300);
        assertEquals("a b", UsSplashThemePlugin.cleanLine("aè\n\"' b"));
    }

    @Test
    public void launchKindIsOneOfTwoWords() {
        assertEquals("restored", UsSplashThemePlugin.launchKindOf(true));
        assertEquals("fresh", UsSplashThemePlugin.launchKindOf(false));
        assertEquals("window.UsLaunchKind='fresh';", UsSplashThemePlugin.launchScript("fresh"));
        assertEquals("window.UsLaunchKind='restored';", UsSplashThemePlugin.launchScript("restored"));
        assertEquals("", UsSplashThemePlugin.launchScript("';alert(1);'"));
        assertEquals("", UsSplashThemePlugin.launchScript(""));
        assertEquals("", UsSplashThemePlugin.launchScript(null));
    }

    @Test
    public void theSplashStaysUntilThePagePaintsAtMostTwoAndAHalfSeconds() {
        assertTrue(UsSplashThemePlugin.keepSplash(false, 0L));
        assertTrue(UsSplashThemePlugin.keepSplash(false, 2499L));
        assertEquals(false, UsSplashThemePlugin.keepSplash(false, 2500L));
        assertEquals(false, UsSplashThemePlugin.keepSplash(true, 10L));
        assertEquals(false, UsSplashThemePlugin.keepSplash(false, -1L));
    }

    @Test
    public void themesStayAClosedList() {
        assertEquals("AppTheme.NoActionBarLaunch.Rose", UsSplashThemePlugin.styleFor("rose"));
        assertEquals("AppTheme.NoActionBarLaunch", UsSplashThemePlugin.styleFor("../evil"));
    }
}
