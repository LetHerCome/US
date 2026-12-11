package com.usapp.widget;

import android.content.Context;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashSet;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Private, app-only widget storage (no-backup files dir, never exported).
 *
 * Three separate kinds of data, separately cleared:
 *  - semantic shared state: snapshot-v2.json (written by the WebView);
 *  - action state: think-action-v1.json (owned by the native send path);
 *  - cached private media: media/photo.jpg + media/photo-meta.json.
 * The send secret lives only in its own Keystore-encrypted store, never here.
 * Everything is bound to an account hash; a different account wipes it all.
 */
final class UsWidgetStore {
    static final int MAX_PHOTO_BYTES = 2 * 1024 * 1024;
    private final File directory;
    private final File mediaDirectory;
    private final AtomicFile ownerFile;
    private final AtomicFile snapshotFile;
    private final AtomicFile actionFile;
    private final AtomicFile thinkHistoryFile;
    private final AtomicFile photoFile;
    private final AtomicFile photoMetaFile;

    UsWidgetStore(Context context) {
        directory = new File(context.getNoBackupFilesDir(), "us-widget");
        mediaDirectory = new File(directory, "media");
        if (!mediaDirectory.exists()) mediaDirectory.mkdirs();
        ownerFile = new AtomicFile(new File(directory, "owner-v1.txt"));
        snapshotFile = new AtomicFile(new File(directory, "snapshot-v2.json"));
        actionFile = new AtomicFile(new File(directory, "think-action-v1.json"));
        thinkHistoryFile = new AtomicFile(new File(directory, "think-history-v1.json"));
        photoFile = new AtomicFile(new File(mediaDirectory, "photo.jpg"));
        photoMetaFile = new AtomicFile(new File(mediaDirectory, "photo-meta.json"));
        // V1 kept the action status inside the shared snapshot. It is superseded.
        new File(directory, "snapshot-v1.json").delete();
    }

    // ---------- account ----------

    synchronized boolean activateAccount(String ownerHash) {
        if (!UsWidgetContract.validOwner(ownerHash)) return false;
        String current = owner();
        if (!current.isEmpty() && !current.equals(ownerHash)) wipeAccountData();
        return writeAtomic(ownerFile, ownerHash);
    }

    synchronized String owner() {
        String value = readAtomic(ownerFile).trim();
        return UsWidgetContract.validOwner(value) ? value : "";
    }

    synchronized void clearAll() {
        wipeAccountData();
        ownerFile.delete();
    }

    private void wipeAccountData() {
        snapshotFile.delete();
        actionFile.delete();
        thinkHistoryFile.delete();
        photoFile.delete();
        photoMetaFile.delete();
        // Every hourly photo, whoever's they were.
        File[] photos = mediaDirectory.listFiles((dir, name) -> name.startsWith("photo-") && name.endsWith(".jpg"));
        if (photos != null) for (File file : photos) file.delete();
        for (String slot : PORTRAIT_SLOTS) {
            portraitFile(slot).delete();
            portraitMetaFile(slot).delete();
        }
        for (String slot : AVATAR_SLOTS) {
            portraitFile(slot).delete();
            portraitMetaFile(slot).delete();
        }
    }

    // ---------- semantic snapshot ----------

    synchronized boolean write(JSONObject input) {
        JSONObject normalized = UsWidgetContract.normalize(input);
        if (normalized == null) return false;
        String owner = owner();
        if (owner.isEmpty() || !owner.equals(normalized.optString("ownerHash", ""))) return false;
        if (!writeAtomic(snapshotFile, normalized.toString())) return false;
        // The photo cache follows the snapshot: only the photos it names stay.
        prunePhotos(normalized.optJSONObject("photo"));
        return true;
    }

    /**
     * Widget signal (27/11/2026): the other person's new look, written into
     * this account's snapshot. No snapshot yet (US never opened): nothing.
     */
    synchronized boolean writePartnerLook(JSONObject look) {
        JSONObject next = UsWidgetContract.withPartnerLook(read(), look);
        return next != null && write(next);
    }

    /** Come stai che conta (D13): the other person's Come stai from a widget signal. */
    /** Widget signal "think" (03/12/2026): their newer Ti penso, with its taps. */
    synchronized boolean writePartnerThink(String at, String taps) {
        JSONObject next = UsWidgetContract.withPartnerThink(read(), at, taps);
        return next != null && write(next);
    }

    /**
     * Widget in tempo reale (03/12/2026): what widget-board-read answered for
     * this owner. The lavagna's two pictures first (light and dark paper),
     * then the snapshot; a picture that is not one leaves everything as it was.
     */
    synchronized boolean writeBoard(String ownerHash, String kind, JSONObject answer) {
        if (answer == null || ownerHash == null || ownerHash.isEmpty() || !ownerHash.equals(owner())
            || !answer.optBoolean("ready", false) || !kind.equals(answer.optString("kind", ""))) return false;
        JSONObject payload = answer.optJSONObject("payload");
        if (payload == null) return false;
        if ("lavagna".equals(kind) && "ready".equals(payload.optString("state", ""))) {
            byte[] light = base64(answer.optString("light", ""));
            byte[] dark = base64(answer.optString("dark", ""));
            if (light == null || dark == null || !writeNoiPortrait(ownerHash, "lavagna", light)
                || !writeNoiPortrait(ownerHash, "lavagna_night", dark)) return false;
        }
        JSONObject next = UsWidgetContract.withBoard(read(), kind, payload);
        return next != null && write(next);
    }

    private static byte[] base64(String value) {
        if (value == null || value.isEmpty() || value.length() > MAX_PHOTO_BYTES * 4 / 3 + 4) return null;
        try { return java.util.Base64.getDecoder().decode(value); } catch (Exception ignored) { return null; }
    }

    synchronized boolean writePartnerStatus(JSONObject status) {
        JSONObject next = UsWidgetContract.withPartnerStatus(read(), status);
        return next != null && write(next);
    }

    synchronized JSONObject read() {
        String json = readAtomic(snapshotFile);
        if (json.isEmpty()) return null;
        try {
            JSONObject normalized = UsWidgetContract.normalize(new JSONObject(json));
            String owner = owner();
            if (normalized == null || owner.isEmpty() || !owner.equals(normalized.optString("ownerHash", ""))) return null;
            return normalized;
        } catch (Exception ignored) {
            return null;
        }
    }

    // ---------- Ti penso action state ----------

    synchronized JSONObject readAction() {
        try {
            JSONObject action = new JSONObject(readAtomic(actionFile));
            String owner = owner();
            if (owner.isEmpty() || !owner.equals(action.optString("ownerHash", ""))) return null;
            return action;
        } catch (Exception ignored) {
            return null;
        }
    }

    /** Records the action status; keeps the pending action id, its reply and its taps for idempotent retries. */
    synchronized boolean writeAction(String status, String actionId) {
        JSONObject previous = readAction();
        boolean same = previous != null && actionId != null && actionId.equals(previous.optString("actionId", ""));
        return writeAction(status, actionId, previous != null && previous.optBoolean("reply", false),
            same ? UsWidgetModels.taps(previous, "taps") : 1);
    }

    /** reply: the tap answered the partner's thought ("Ricambiato", not "Inviato"). */
    synchronized boolean writeAction(String status, String actionId, boolean reply) {
        return writeAction(status, actionId, reply, 1);
    }

    /** taps (Ti penso ×N, 27/11/2026): how many taps this burst carries, 1..99. */
    synchronized boolean writeAction(String status, String actionId, boolean reply, int taps) {
        String owner = owner();
        if (owner.isEmpty()) return false;
        JSONObject previous = readAction();
        try {
            String now = Instant.now().toString();
            JSONObject next = new JSONObject()
                .put("ownerHash", owner)
                .put("status", status)
                .put("at", now)
                .put("actionId", actionId == null ? "" : actionId)
                .put("sentAt", status.equals("sent") ? now : previous == null ? "" : previous.optString("sentAt", ""))
                .put("reply", reply)
                .put("taps", Math.max(1, Math.min(UsWidgetModels.MAX_TAPS, taps)));
            return writeAtomic(actionFile, next.toString());
        } catch (Exception ignored) {
            return false;
        }
    }

    /**
     * The answer to a burst's send (03/12/2026). If no newer burst started
     * while it travelled, it becomes the action state as before. If one did
     * (the person kept tapping), that burst stays and only learns from this
     * answer: a sent one sets sentAt, so the next waits the server's spacing;
     * a failed one hands its taps over, so none is lost. True when the answer
     * became the state.
     */
    synchronized boolean finishAction(String result, String actionId, int taps) {
        JSONObject current = readAction();
        if (current == null || actionId == null || actionId.equals(current.optString("actionId", ""))
            || !"counting".equals(current.optString("status", ""))) {
            writeAction(result, actionId);
            return true;
        }
        try {
            String owner = owner();
            if (owner.isEmpty()) return false;
            if ("sent".equals(result)) {
                current.put("sentAt", Instant.now().toString());
            } else if (!"unauthorized".equals(result)) {
                current.put("taps", Math.min(UsWidgetModels.MAX_TAPS, UsWidgetModels.taps(current, "taps") + Math.max(1, taps)));
            }
            writeAtomic(actionFile, current.toString());
        } catch (Exception ignored) {}
        return false;
    }

    /** sentAt on the current action: the next send waits the server's spacing from here. */
    synchronized void markSentAt(Instant at) {
        JSONObject action = readAction();
        if (action == null) return;
        try {
            action.put("sentAt", at.toString());
            writeAtomic(actionFile, action.toString());
        } catch (Exception ignored) {}
    }

    // Confirmed native-widget sends are kept on the device, scoped to the active account.
    // A rolling 24-hour interval is used; no additional backend endpoint is called.
    private JSONArray recentThinkEvents(Instant now) {
        JSONArray events = new JSONArray();
        String ownerHash = owner();
        if (ownerHash.isEmpty()) return events;
        try {
            JSONObject stored = new JSONObject(readAtomic(thinkHistoryFile));
            if (!ownerHash.equals(stored.optString("ownerHash", ""))) return events;
            JSONArray previous = stored.optJSONArray("events");
            if (previous == null) return events;
            HashSet<String> seen = new HashSet<>();
            long cutoff = now.minusSeconds(86400).toEpochMilli();
            for (int i = 0; i < previous.length(); i++) {
                JSONObject entry = previous.optJSONObject(i);
                if (entry == null) continue;
                String id = entry.optString("id", "");
                Instant timestamp = UsWidgetContract.instant(entry.optString("at", ""));
                if (id.isEmpty() || timestamp == null || timestamp.toEpochMilli() <= cutoff
                    || timestamp.isAfter(now) || !seen.add(id)) continue;
                events.put(entry);
            }
        } catch (Exception ignored) {}
        return events;
    }

    synchronized boolean recordThinkSent(String actionId, Instant now) {
        if (actionId == null || actionId.isEmpty() || owner().isEmpty()) return false;
        JSONArray events = recentThinkEvents(now);
        for (int i = 0; i < events.length(); i++) {
            if (actionId.equals(events.optJSONObject(i).optString("id"))) return true;
        }
        try {
            events.put(new JSONObject().put("id", actionId).put("at", now.toString()));
            return writeAtomic(thinkHistoryFile, new JSONObject()
                .put("ownerHash", owner()).put("events", events).toString());
        } catch (Exception ignored) { return false; }
    }

    synchronized int countThinkSent24h(Instant now) {
        return recentThinkEvents(now).length();
    }

    /** The widget's own sends after {@code since} (the app's count covers the ones before). */
    synchronized int countThinkSentSince(Instant since, Instant now) {
        JSONArray events = recentThinkEvents(now);
        int count = 0;
        for (int i = 0; i < events.length(); i++) {
            Instant at = UsWidgetContract.instant(events.optJSONObject(i).optString("at", ""));
            if (at != null && at.isAfter(since)) count++;
        }
        return count;
    }

    synchronized Instant nextThinkExpiry(Instant now) {
        JSONArray events = recentThinkEvents(now);
        Instant next = null;
        for (int i = 0; i < events.length(); i++) {
            Instant at = UsWidgetContract.instant(events.optJSONObject(i).optString("at", ""));
            if (at == null) continue;
            Instant expiry = at.plusSeconds(86400).plusMillis(1000);
            if (next == null || expiry.isBefore(next)) next = expiry;
        }
        return next;
    }

    // WebView-prepared portraits, never a signed URL: "me" and "partner" are
    // the round ones of every Pastello widget. "pair", the two-person portrait
    // of the old Noi 2x1, is no longer written; it stays so the wipe removes it.
    // "memories" and "memories_wide": the stack of Ricordi a pila, drawn by US
    // as one picture for the 2x2 and one for the 4x2. "lavagna" and
    // "lavagna_night": the couple's drawing in Pastello and Midnight ink.
    static final String[] PORTRAIT_SLOTS = { "pair", "me", "partner", "memories", "memories_wide", "lavagna", "lavagna_night" };
    // Gli avatar (11/12/2026): each person's head as US paints it, one small
    // transparent picture per face (avatar_me_felice, avatar_partner_dorme...).
    static final String[] AVATAR_SLOTS = avatarSlots();
    static final int MAX_AVATAR_BYTES = 256 * 1024;

    private static String[] avatarSlots() {
        String[] faces = UsCharacterShapes.AVATAR_FACES;
        String[] out = new String[faces.length * 2];
        for (int i = 0; i < faces.length; i++) {
            out[i] = avatarSlot(true, faces[i]);
            out[faces.length + i] = avatarSlot(false, faces[i]);
        }
        return out;
    }

    static String avatarSlot(boolean me, String face) {
        return "avatar_" + (me ? "me" : "partner") + "_" + face;
    }

    static boolean isAvatarSlot(String slot) {
        for (String known : AVATAR_SLOTS) if (known.equals(slot)) return true;
        return false;
    }

    static boolean validPortraitSlot(String slot) {
        for (String known : PORTRAIT_SLOTS) if (known.equals(slot)) return true;
        return isAvatarSlot(slot);
    }

    private AtomicFile portraitFile(String slot) {
        return new AtomicFile(new File(mediaDirectory, "pair".equals(slot) ? "noi-portrait.jpg" : "noi-portrait-" + slot + ".png"));
    }

    private AtomicFile portraitMetaFile(String slot) {
        return new AtomicFile(new File(mediaDirectory, "pair".equals(slot) ? "noi-portrait-meta.json" : "noi-portrait-" + slot + "-meta.json"));
    }

    synchronized boolean writeNoiPortrait(String ownerHash, String slot, byte[] bytes) {
        if (!validPortraitSlot(slot) || !owner().equals(ownerHash) || ownerHash.isEmpty() || bytes == null ||
            bytes.length < 64 || bytes.length > (isAvatarSlot(slot) ? MAX_AVATAR_BYTES : MAX_PHOTO_BYTES) || !isImage(bytes)) return false;
        AtomicFile file = portraitFile(slot);
        FileOutputStream output = null;
        try {
            output = file.startWrite();
            output.write(bytes);
            output.flush();
            file.finishWrite(output);
            return writeAtomic(portraitMetaFile(slot),
                new JSONObject().put("ownerHash", ownerHash).toString());
        } catch (Exception ignored) {
            if (output != null) file.failWrite(output);
            return false;
        }
    }

    synchronized byte[] readNoiPortrait(String slot) {
        String activeOwner = owner();
        if (activeOwner.isEmpty() || !validPortraitSlot(slot)) return null;
        try {
            JSONObject meta = new JSONObject(readAtomic(portraitMetaFile(slot)));
            if (!activeOwner.equals(meta.optString("ownerHash", ""))) return null;
            return portraitFile(slot).readFully();
        } catch (Exception ignored) { return null; }
    }

    // ---------- cached private photo ----------

    /**
     * Foto & giorni: Oggi's photo of this hour and of the next two, one file
     * each (media/photo-<key>.jpg), listed in photo-meta.json for this account.
     * The first key is the one Oggi shows now.
     */
    static final int MAX_PHOTOS = 3;

    private AtomicFile photoFile(String key) {
        return new AtomicFile(new File(mediaDirectory, "photo-" + key + ".jpg"));
    }

    synchronized boolean writePhoto(String ownerHash, String key, byte[] bytes) {
        String owner = owner();
        if (owner.isEmpty() || !owner.equals(ownerHash) || key == null || !UsWidgetContract.MEDIA_KEY.matcher(key).matches()) return false;
        if (bytes == null || bytes.length < 64 || bytes.length > MAX_PHOTO_BYTES || !isImage(bytes)) return false;
        AtomicFile file = photoFile(key);
        FileOutputStream output = null;
        try {
            output = file.startWrite();
            output.write(bytes);
            output.flush();
            file.finishWrite(output);
        } catch (Exception ignored) {
            if (output != null) file.failWrite(output);
            return false;
        }
        try {
            JSONArray keys = new JSONArray().put(key);
            for (String other : photoKeys()) if (!other.equals(key) && keys.length() < MAX_PHOTOS + 1) keys.put(other);
            // The single photo.jpg of before Pastello is not needed any more.
            photoFile.delete();
            return writeAtomic(photoMetaFile, new JSONObject().put("ownerHash", owner).put("keys", keys).toString());
        } catch (Exception ignored) {
            return false;
        }
    }

    /** The cached photo bytes, only when they belong to this account. */
    synchronized byte[] readPhoto(String expectedKey) {
        if (expectedKey == null || !photoKeys().contains(expectedKey)) return null;
        try { return photoFile(expectedKey).readFully(); }
        catch (Exception ignored) { return null; }
    }

    synchronized String photoKey() {
        java.util.List<String> keys = photoKeys();
        return keys.isEmpty() ? "" : keys.get(0);
    }

    private java.util.List<String> photoKeys() {
        java.util.List<String> keys = new java.util.ArrayList<>();
        try {
            JSONObject meta = new JSONObject(readAtomic(photoMetaFile));
            if (owner().isEmpty() || !owner().equals(meta.optString("ownerHash"))) return keys;
            JSONArray list = meta.optJSONArray("keys");
            for (int i = 0; list != null && i < list.length(); i++) {
                String key = list.optString(i, "");
                if (UsWidgetContract.MEDIA_KEY.matcher(key).matches()) keys.add(key);
            }
        } catch (Exception ignored) {}
        return keys;
    }

    /** Only the photos the snapshot names stay on the phone. */
    private void prunePhotos(JSONObject photo) {
        HashSet<String> keep = new HashSet<>();
        if (photo != null && "ready".equals(photo.optString("state"))) {
            keep.add(photo.optString("key", ""));
            JSONArray next = photo.optJSONArray("next");
            for (int i = 0; next != null && i < next.length(); i++) keep.add(next.optJSONObject(i).optString("key", ""));
        }
        try {
            JSONArray kept = new JSONArray();
            for (String key : photoKeys()) {
                if (keep.contains(key)) kept.put(key);
                else photoFile(key).delete();
            }
            if (kept.length() == 0) photoMetaFile.delete();
            else writeAtomic(photoMetaFile, new JSONObject().put("ownerHash", owner()).put("keys", kept).toString());
        } catch (Exception ignored) {}
    }

    synchronized void clearPhoto() {
        for (String key : photoKeys()) photoFile(key).delete();
        photoFile.delete();
        photoMetaFile.delete();
    }

    static boolean isImage(byte[] bytes) {
        boolean jpeg = (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8;
        boolean png = (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
        boolean webp = bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' && bytes[8] == 'W' && bytes[9] == 'E';
        return jpeg || png || webp;
    }

    // ---------- files ----------

    static String readAtomic(AtomicFile file) {
        try (FileInputStream input = file.openRead()) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[2048];
            int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            return output.toString(StandardCharsets.UTF_8.name());
        } catch (Exception ignored) {
            return "";
        }
    }

    static boolean writeAtomic(AtomicFile file, String value) {
        FileOutputStream output = null;
        try {
            output = file.startWrite();
            output.write(value.getBytes(StandardCharsets.UTF_8));
            output.flush();
            file.finishWrite(output);
            return true;
        } catch (Exception error) {
            if (output != null) file.failWrite(output);
            return false;
        }
    }
}
