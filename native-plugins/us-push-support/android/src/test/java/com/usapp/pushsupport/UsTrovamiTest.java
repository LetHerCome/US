package com.usapp.pushsupport;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import java.util.Locale;
import org.junit.Test;

public class UsTrovamiTest {
    @Test
    public void aNewChannelThatRingsForThirtySeconds() {
        assertEquals("us_trovami", UsTrovami.CHANNEL);
        assertEquals("us_touch", UsTrovami.OLD_CHANNEL);
        assertNotEquals(UsTrovami.CHANNEL, UsTrovami.OLD_CHANNEL);
        assertNotEquals(UsPushChannels.PARTNER, UsTrovami.CHANNEL);
        assertEquals(30_000L, UsTrovami.RING_MS);
        assertEquals("Trovami", UsTrovami.channelName(false));
        assertEquals("Find me", UsTrovami.channelName(true));
    }

    @Test
    public void theVibrationIsTwoBeatsAndAPauseAndStartsAtOnce() {
        assertArrayEquals(new long[] { 0, 120, 110, 200, 650 }, UsTrovami.RING);
        long cycle = 0;
        for (long ms : UsTrovami.RING) cycle += ms;
        // About a second a beat: some thirty beats in thirty seconds.
        assertTrue(cycle >= 900 && cycle <= 1300);
    }

    @Test
    public void theServerTimeIsOnlyDigits() {
        assertEquals(1797180000123L, UsTrovami.sentAt("1797180000123"));
        for (String raw : new String[] { null, "", "0", "0123", "-5", "1.5", " 1", "1 ", "x", "1234567890123456", "١٢٣" }) {
            assertEquals(raw, 0L, UsTrovami.sentAt(raw));
        }
    }

    @Test
    public void aCallOlderThanAMinuteIsNotShown() {
        final long at = 1797180000000L;
        assertFalse(UsTrovami.stale(at, at + 60_000L));
        assertTrue(UsTrovami.stale(at, at + 60_001L));
        // A phone clock a little behind the server is not «old».
        assertFalse(UsTrovami.stale(at, at - 2_000L));
        // Without a time, never stale (an older server).
        assertFalse(UsTrovami.stale(0L, at));
    }

    @Test
    public void theLatencyLineHasOnlyNumbers() {
        final long now = 1797180001500L;
        assertEquals("latency=1500 fcm=700", UsTrovami.latencyLine(1797180000000L, 1797180000800L, now));
        assertEquals("latency=? fcm=700", UsTrovami.latencyLine(0L, 1797180000800L, now));
        assertEquals("latency=? fcm=?", UsTrovami.latencyLine(0L, 0L, now));
    }

    @Test
    public void theNoticeNeverGuessesAGenderAndOpensTrovami() {
        UsPushNotices.Notice it = UsPushNotices.forKind("touch", "Bea", Locale.ITALY);
        assertEquals("US. · Trovami", it.title);
        assertEquals("Bea ti cerca: metti il dito qui ♡", it.body);
        assertEquals("trovami", it.page);
        assertFalse(it.body.matches(".*trova(la|lo)\\b.*"));
        UsPushNotices.Notice en = UsPushNotices.forKind("touch", "Bea", Locale.US);
        assertEquals("US. · Find me", en.title);
        assertEquals("Bea is looking for you: put your finger here ♡", en.body);
        assertEquals("La tua persona ti cerca: metti il dito qui ♡", UsPushNotices.forKind("touch", "", Locale.ITALY).body);
    }
}
