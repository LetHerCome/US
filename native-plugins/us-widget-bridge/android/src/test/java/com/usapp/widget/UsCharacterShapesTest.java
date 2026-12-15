package com.usapp.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

/** Widget del redesign (26/11/2026): the characters the widgets draw are the app's (personaggi.js). */
public class UsCharacterShapesTest {
    private static final String[] SHAPES = { "palla", "quadrato", "triangolo", "goccia", "nuvola" };
    private static final String[] HEADS = { "", "cappello", "fiocco", "cuffie", "corona", "coroncina", "festa", "cento", "natale", "capodanno" };
    private static final String[] FACES = { "", "occhiali", "sole", "sciarpina", "gala", "macchinetta", "sciarpa_natale" };
    private static final String[] MOODS = { "felice", "innamorato", "dorme", "giu", "stanco", "teso", "lavoro", "studio", "palestra", "viaggio", "tavola", "malato", "festa", "nervoso" };
    private static final String[] REACTIONS = { "", "cuore", "festa", "saluta", "sera" };

    @Test
    public void everyCombinationDrawsAndParses() {
        for (String shape : SHAPES) for (String head : HEADS) for (String face : FACES) for (String mood : MOODS) for (String reaction : REACTIONS) {
            List<UsCharacterShapes.Op> ops = UsCharacterShapes.draw(shape, 0xFFFF7C96, mood, reaction, head, face, 0xFFF7EFE9);
            assertTrue(ops.size() >= 6);
            for (UsCharacterShapes.Op op : ops) {
                if (op.text != null) continue;
                List<UsCharacterShapes.Segment> segments = UsCharacterShapes.parse(op.d);
                assertFalse(shape + head + face + mood + reaction + ": " + op.d, segments.isEmpty());
                for (UsCharacterShapes.Segment s : segments) for (float v : s.v) assertTrue(op.d, Float.isFinite(v));
                if (op.clip != null) assertFalse(UsCharacterShapes.parse(op.clip).isEmpty());
            }
        }
    }

    @Test
    public void theEllipseIsTwoHalfArcs() {
        List<UsCharacterShapes.Segment> s = UsCharacterShapes.parse(UsCharacterShapes.ell(50, 60, 10, 5));
        assertEquals(UsCharacterShapes.Segment.MOVE, s.get(0).type);
        assertEquals(UsCharacterShapes.Segment.ARC, s.get(1).type);
        // The oval around (50, 60), radii 10 and 5, half a turn each.
        assertEquals(40f, s.get(1).v[0], 0.01f);
        assertEquals(55f, s.get(1).v[1], 0.01f);
        assertEquals(60f, s.get(1).v[2], 0.01f);
        assertEquals(65f, s.get(1).v[3], 0.01f);
        assertEquals(180f, Math.abs(s.get(1).v[5]), 0.01f);
        assertEquals(UsCharacterShapes.Segment.CLOSE, s.get(s.size() - 1).type);
    }

    @Test
    public void relativeCommandsFollowTheCurrentPoint() {
        List<UsCharacterShapes.Segment> s = UsCharacterShapes.parse("M10 20 h12 v22 h-12 q-4 -11 0 -22 Z");
        assertEquals(22f, s.get(1).v[0], 0f);
        assertEquals(42f, s.get(2).v[1], 0f);
        assertEquals(10f, s.get(3).v[0], 0f);
        assertEquals(10f, s.get(4).v[2], 0f);
        assertEquals(20f, s.get(4).v[3], 0f);
    }

    @Test
    public void facesAndReactionsAreTheApps() {
        assertEquals("innamorato", UsCharacterShapes.faceOf("festa"));
        assertEquals("giu", UsCharacterShapes.faceOf("malato"));
        assertEquals("teso", UsCharacterShapes.faceOf("nervoso"));
        assertEquals("felice", UsCharacterShapes.faceOf("lavoro"));
        assertEquals("felice", UsCharacterShapes.faceOf(""));
        // Asleep: no open eyes, the z's.
        List<UsCharacterShapes.Op> sleeping = UsCharacterShapes.draw("palla", 0xFFFF7C96, "felice", "sera", "", "", 0xFFF7EFE9);
        assertTrue(sleeping.stream().anyMatch(op -> "z".equals(op.text)));
        // Heart eyes are the red hearts (#FF4F6F).
        assertTrue(UsCharacterShapes.draw("palla", 0xFFFF7C96, "felice", "cuore", "", "", 0).stream().anyMatch(op -> op.fill == 0xFFFF4F6F));
        // The outline is the dark of the colour, never black (Stile unico).
        assertEquals(UsCharacterShapes.mix(0xFFFF7C96, 0.42, 0xFF1A1020), UsCharacterShapes.edge(0xFFFF7C96));
    }

    @Test
    public void theAvatarsFaceFollowsTheReactionThenComeStai() {
        // Gli avatar (11/12/2026): the reaction first.
        assertEquals("innamorato", UsCharacterShapes.avatarFace("lavoro", "cuore"));
        assertEquals("festa", UsCharacterShapes.avatarFace("", "festa"));
        assertEquals("felice", UsCharacterShapes.avatarFace("giu", "saluta"));
        assertEquals("felice", UsCharacterShapes.avatarFace("", "coccola"));
        assertEquals("dorme", UsCharacterShapes.avatarFace("felice", "sera"));
        assertEquals("malato", UsCharacterShapes.avatarFace("malato", "sera"));
        // Then Come stai; what they are doing and nothing said: the calm face.
        String[][] pairs = { { "dorme", "dorme" }, { "malato", "malato" }, { "giu", "giu" }, { "stanco", "stanco" },
            { "nervoso", "teso" }, { "teso", "teso" }, { "innamorato", "innamorato" }, { "festa", "festa" },
            { "occhiolino", "occhiolino" }, { "felice", "felice" }, { "", "normale" }, { "lavoro", "normale" },
            { "studio", "normale" }, { "palestra", "normale" }, { "viaggio", "normale" }, { "tavola", "normale" } };
        for (String[] pair : pairs) assertEquals(pair[0], pair[1], UsCharacterShapes.avatarFace(pair[0], ""));
        assertEquals("normale", UsCharacterShapes.avatarFace(null, null));
        for (String face : new String[] { "", "lavoro", "felice", "nervoso", "../x" }) {
            for (String reaction : REACTIONS) {
                assertTrue(java.util.Arrays.asList(UsCharacterShapes.AVATAR_FACES).contains(UsCharacterShapes.avatarFace(face, reaction)));
            }
        }
        // Nothing said still smiles in the shape (the widget's face is "" then).
        assertEquals("felice", UsCharacterShapes.faceOf(""));
    }

    @Test
    public void onlyTheTwentyAvatarSlotsAreKept() {
        assertEquals(20, UsWidgetStore.AVATAR_SLOTS.length);
        for (String face : UsCharacterShapes.AVATAR_FACES) {
            assertTrue(UsWidgetStore.validPortraitSlot("avatar_me_" + face));
            assertTrue(UsWidgetStore.validPortraitSlot("avatar_partner_" + face));
            assertEquals("avatar_partner_" + face, UsWidgetStore.avatarSlot(false, face));
        }
        for (String slot : new String[] { "avatar_me_", "avatar_me_lavoro", "avatar_them_felice", "avatar_me_felice.png",
            "avatar_me_../felice", "AVATAR_ME_FELICE", "avatar_me_felice ", null }) {
            assertFalse(String.valueOf(slot), UsWidgetStore.validPortraitSlot(slot));
        }
        assertTrue(UsWidgetStore.validPortraitSlot("lavagna_night"));
        assertTrue(UsWidgetStore.MAX_AVATAR_BYTES < UsWidgetStore.MAX_PHOTO_BYTES);
    }

    @Test
    public void withoutAChoiceTheRolesShape() {
        assertEquals("palla", UsCharacterShapes.shapeOr("", false));
        assertEquals("quadrato", UsCharacterShapes.shapeOr("", true));
        assertEquals("nuvola", UsCharacterShapes.shapeOr("nuvola", true));
        assertEquals("quadrato", UsCharacterShapes.shapeOr("stella", true));
    }

    @Test
    public void theContractKeepsOnlyKnownCharacters() throws Exception {
        JSONObject clean = UsWidgetContract.normalize(new JSONObject()
            .put("schemaVersion", 2)
            .put("ownerHash", "a".repeat(64))
            .put("updatedAt", "2026-11-26T10:00:00.000Z")
            .put("couple", new JSONObject().put("names", new JSONArray())
                .put("characters", new JSONObject()
                    .put("me", new JSONObject().put("shape", "nuvola").put("head", "corona").put("face", "gala").put("color", "#6F9BFF").put("day", "#8faad6"))
                    .put("partner", new JSONObject().put("shape", "<svg>").put("head", "elmo").put("face", "occhiali").put("color", "red")))));
        JSONObject me = clean.getJSONObject("couple").getJSONObject("characters").getJSONObject("me");
        assertEquals("nuvola", me.getString("shape"));
        assertEquals("corona", me.getString("head"));
        assertEquals("gala", me.getString("face"));
        assertEquals("#6f9bff", me.getString("color"));
        JSONObject partner = clean.getJSONObject("couple").getJSONObject("characters").getJSONObject("partner");
        assertEquals("", partner.getString("shape"));
        assertEquals("", partner.getString("head"));
        assertEquals("occhiali", partner.getString("face"));
        assertEquals("", partner.getString("color"));
    }

    @Test
    public void comeStaiPutsSomethingInTheirHandsOrOnTheirHead() {
        assertEquals("valigetta", UsCharacterShapes.thingOf("lavoro"));
        assertEquals("libro", UsCharacterShapes.thingOf("studio"));
        assertEquals("fascia", UsCharacterShapes.thingOf("palestra"));
        assertEquals("valigia", UsCharacterShapes.thingOf("viaggio"));
        assertEquals("forchetta", UsCharacterShapes.thingOf("tavola"));
        assertEquals("termometro", UsCharacterShapes.thingOf("malato"));
        assertEquals("", UsCharacterShapes.thingOf("felice"));
        assertEquals("teso", UsCharacterShapes.faceOf("teso"));
        int plain = UsCharacterShapes.draw("palla", 0xFFFF7C96, "felice", "", "", "", 0).size();
        for (String status : new String[] { "lavoro", "studio", "palestra", "viaggio", "tavola", "malato" }) {
            assertTrue(status, UsCharacterShapes.draw("palla", 0xFFFF7C96, status, "", "", "", 0).size() > plain);
        }
        // The thermometer is red; the headband stays inside the body (clipped).
        assertTrue(UsCharacterShapes.draw("goccia", 0xFFFF7C96, "malato", "", "", "", 0).stream().anyMatch(op -> op.stroke == 0xFFE8484A));
        assertTrue(UsCharacterShapes.draw("quadrato", 0xFFFF7C96, "palestra", "", "", "", 0).stream().anyMatch(op -> op.clip != null && op.fill == 0xFFFF5A7A));
        // Asleep: no thing. Not feeling well never sleeps: no z, the thermometer stays.
        assertEquals(UsCharacterShapes.draw("palla", 0xFFFF7C96, "dorme", "", "", "", 0).size(), UsCharacterShapes.draw("palla", 0xFFFF7C96, "lavoro", "sera", "", "", 0).size());
        List<UsCharacterShapes.Op> sick = UsCharacterShapes.draw("palla", 0xFFFF7C96, "malato", "sera", "", "", 0xFFF7EFE9);
        assertFalse(sick.stream().anyMatch(op -> "z".equals(op.text)));
        assertTrue(sick.stream().anyMatch(op -> op.stroke == 0xFFE8484A));
    }
}
