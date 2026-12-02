package com.mydebtdashboard.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

/** Only "adult" or "minor" (or nothing) ever reaches the web app. */
public class AgeGroupTest {
    @Test public void adultBand() { assertEquals("adult", LauncherActivity.groupFor(18, null)); }
    @Test public void minorBands() {
        assertEquals("minor", LauncherActivity.groupFor(0, 12));
        assertEquals("minor", LauncherActivity.groupFor(13, 15));
        assertEquals("minor", LauncherActivity.groupFor(16, 17));
    }
    @Test public void bandReaching18IsAdult() { assertEquals("adult", LauncherActivity.groupFor(16, 18)); }
    @Test public void unknown() {
        assertNull(LauncherActivity.groupFor(null, null));
        assertNull(LauncherActivity.groupFor(null, 17));
        assertNull(LauncherActivity.groupFor(16, null));
    }
}
