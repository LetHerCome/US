package com.usapp.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** Widget signals (27/11/2026): the partner's new look patched into the snapshot. */
public class UsWidgetSignalsTest {
    private static final String OWNER = "a".repeat(64);

    private static JSONObject snapshot() throws Exception {
        return UsWidgetContract.normalize(new JSONObject()
            .put("schemaVersion", 2)
            .put("ownerHash", OWNER)
            .put("think", new JSONObject().put("partnerName", "Beatrice"))
            .put("couple", new JSONObject()
                .put("names", new JSONArray().put("Francesco").put("Beatrice"))
                .put("colors", new JSONObject().put("me", "#ff7c96").put("partner", "#a98bff"))
                .put("characters", new JSONObject()
                    .put("me", new JSONObject().put("shape", "palla").put("color", "#ff7c96"))
                    .put("partner", new JSONObject().put("shape", "quadrato").put("head", "fiocco").put("color", "#a98bff"))))
            .put("status", new JSONObject().put("partner", new JSONObject().put("status", "felice")
                .put("at", "2026-11-27T08:00:00Z").put("until", "2026-11-27T20:00:00Z"))));
    }

    // Widget in tempo reale (03/12/2026): their Ti penso with US closed.
    @Test
    public void theirNewerThinkWithItsTaps() throws Exception {
        JSONObject next = UsWidgetContract.withPartnerThink(snapshot(), "2026-12-03T02:00:00Z", "5");
        assertEquals("2026-12-03T02:00:00Z", next.getJSONObject("think").getString("lastReceivedAt"));
        assertEquals(5, next.getJSONObject("think").getInt("lastReceivedTaps"));
        assertEquals("the rest stays", "Beatrice", next.getJSONObject("think").getString("partnerName"));
        assertNull("an older one changes nothing", UsWidgetContract.withPartnerThink(next, "2026-12-03T01:00:00Z", "2"));
        assertNull("the same one changes nothing", UsWidgetContract.withPartnerThink(next, "2026-12-03T02:00:00Z", "2"));
        assertNull(UsWidgetContract.withPartnerThink(next, "yesterday", "2"));
        assertEquals(99, UsWidgetContract.withPartnerThink(next, "2026-12-03T03:00:00Z", "400").getJSONObject("think").getInt("lastReceivedTaps"));
        assertEquals(1, UsWidgetContract.withPartnerThink(next, "2026-12-03T03:00:00Z", "x").getJSONObject("think").getInt("lastReceivedTaps"));
        assertNull(UsWidgetContract.withPartnerThink(null, "2026-12-03T03:00:00Z", "1"));
    }

    // Widget in tempo reale (03/12/2026): the lavagna and post-its from widget-board-read.
    @Test
    public void theBoardFromTheServerIsCheckedLikeTheAppsOwn() throws Exception {
        JSONObject drawn = UsWidgetContract.withBoard(snapshot(), "lavagna",
            new JSONObject().put("state", "ready").put("by", "partner").put("at", "2026-12-03T02:00:00Z"));
        assertEquals("ready", drawn.getJSONObject("lavagna").getString("state"));
        assertEquals("partner", drawn.getJSONObject("lavagna").getString("by"));
        JSONObject written = UsWidgetContract.withBoard(drawn, "postit", new JSONObject().put("state", "ready")
            .put("text", "ciao amore").put("color", "purple").put("by", "someone").put("more", 300)
            .put("second", new JSONObject().put("text", "pizza?").put("color", "pink").put("by", "me")));
        JSONObject postit = written.getJSONObject("postit");
        assertEquals("ciao amore", postit.getString("text"));
        assertEquals("an unknown paper is yellow", "yellow", postit.getString("color"));
        assertEquals("", postit.getString("by"));
        assertEquals(99, postit.getInt("more"));
        assertEquals("pizza?", postit.getJSONObject("second").getString("text"));
        assertEquals("ready", written.getJSONObject("lavagna").getString("state"));
        assertNull("only the two boards", UsWidgetContract.withBoard(snapshot(), "photo", new JSONObject()));
    }

    @Test
    public void theNewLookReplacesOnlyThePartner() throws Exception {
        JSONObject look = new JSONObject().put("shape", "goccia").put("head", "").put("face", "sole").put("color", "#6FD6C8").put("day", "#8ac6ba");
        JSONObject next = UsWidgetContract.withPartnerLook(snapshot(), look);
        JSONObject couple = next.getJSONObject("couple");
        JSONObject partner = couple.getJSONObject("characters").getJSONObject("partner");
        assertEquals("goccia", partner.getString("shape"));
        assertEquals("", partner.getString("head"));
        assertEquals("sole", partner.getString("face"));
        assertEquals("#6fd6c8", partner.getString("color"));
        assertEquals("#8ac6ba", partner.getString("day"));
        assertEquals("#6fd6c8", couple.getJSONObject("colors").getString("partner"));
        // Everything else stays: my character, the names, Come stai, the owner.
        assertEquals("palla", couple.getJSONObject("characters").getJSONObject("me").getString("shape"));
        assertEquals("#ff7c96", couple.getJSONObject("colors").getString("me"));
        assertEquals("Beatrice", couple.getJSONArray("names").getString(1));
        assertEquals("felice", next.getJSONObject("status").getJSONObject("partner").getString("status"));
        assertEquals(OWNER, next.getString("ownerHash"));
    }

    @Test
    public void aHostileLookOnlyEmptiesFields() throws Exception {
        JSONObject look = new JSONObject().put("shape", "<b>").put("head", "corona").put("face", "x").put("color", "red").put("day", "");
        JSONObject partner = UsWidgetContract.withPartnerLook(snapshot(), look)
            .getJSONObject("couple").getJSONObject("characters").getJSONObject("partner");
        assertEquals("", partner.getString("shape"));
        assertEquals("corona", partner.getString("head"));
        assertEquals("", partner.getString("color"));
        // No colour in the look: the partner's dots keep theirs.
        assertEquals("#a98bff", UsWidgetContract.withPartnerLook(snapshot(), look).getJSONObject("couple").getJSONObject("colors").getString("partner"));
    }

    @Test
    public void noSnapshotNoLookNothing() throws Exception {
        assertNull(UsWidgetContract.withPartnerLook(null, new JSONObject()));
        assertNull(UsWidgetContract.withPartnerLook(snapshot(), null));
    }

    @Test
    public void theirComeStaiReplacesOnlyThePartnersState() throws Exception {
        JSONObject status = new JSONObject().put("status", "lavoro").put("form", "f")
            .put("at", "2026-11-27T12:00:00.123Z").put("until", "2026-11-28T00:00:00.123Z");
        JSONObject next = UsWidgetContract.withPartnerStatus(snapshot(), status);
        JSONObject partner = next.getJSONObject("status").getJSONObject("partner");
        assertEquals("lavoro", partner.getString("status"));
        assertEquals("f", partner.getString("form"));
        assertEquals("2026-11-27T12:00:00.123Z", partner.getString("at"));
        // The rest stays: the characters, the owner.
        assertEquals("quadrato", next.getJSONObject("couple").getJSONObject("characters").getJSONObject("partner").getString("shape"));
        assertEquals(OWNER, next.getString("ownerHash"));
        // No state, or a hostile one: nothing shown, never half a state.
        JSONObject none = UsWidgetContract.withPartnerStatus(snapshot(), new JSONObject().put("status", "").put("form", "").put("at", "").put("until", ""));
        assertEquals("", none.getJSONObject("status").getJSONObject("partner").getString("status"));
        JSONObject hostile = UsWidgetContract.withPartnerStatus(snapshot(), new JSONObject().put("status", "<b>").put("form", "x").put("at", "ieri").put("until", "domani"));
        JSONObject p = hostile.getJSONObject("status").getJSONObject("partner");
        assertEquals("", p.getString("status"));
        assertEquals("", p.getString("form"));
        assertEquals("", p.getString("at"));
        assertNull(UsWidgetContract.withPartnerStatus(null, status));
        assertNull(UsWidgetContract.withPartnerStatus(snapshot(), null));
    }
}
