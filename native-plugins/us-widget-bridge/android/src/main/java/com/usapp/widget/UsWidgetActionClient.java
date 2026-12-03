package com.usapp.widget;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * The only network call a widget makes: "Ti penso" with the device-scoped
 * widget credential (never a Supabase session). The server deduplicates on
 * (credential, actionId), so repeating the same actionId cannot send twice.
 * It goes to the Edge of the build that issued the credential (staging or
 * production, UsWidgetEndpoints); an older credential without one, to production.
 */
final class UsWidgetActionClient {
    static final String SENT = "sent";
    static final String FAILED = "failed";
    static final String UNAUTHORIZED = "unauthorized";
    static final String RATE_LIMITED = "rate_limited";
    private static final int TIMEOUT_MS = 4000;

    /** taps (Ti penso ×N, 27/11/2026): the taps of the burst, 1..99; an older server ignores them and stores 1. */
    String send(String functionsBase, String token, String actionId, int taps) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(UsWidgetEndpoints.thinkSend(functionsBase)).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            connection.setUseCaches(false);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("X-US-Widget-Token", token);
            byte[] payload = new JSONObject().put("actionId", actionId).put("taps", Math.max(1, Math.min(UsWidgetModels.MAX_TAPS, taps))).toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(payload.length);
            try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            int status = connection.getResponseCode();
            if (status == 401 || status == 403) return UNAUTHORIZED;
            if (status == 429) return RATE_LIMITED;
            InputStream input = status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream();
            String response = read(input);
            return status >= 200 && status < 300 && new JSONObject(response).optBoolean("sent", false) ? SENT : FAILED;
        } catch (Exception ignored) {
            return FAILED;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /**
     * Widget in tempo reale (03/12/2026): the couple's lavagna (two small
     * pictures) or post-its, with the same credential and to the same Edge as
     * Ti penso. Null when it failed; {"unauthorized":true} when the credential
     * is no longer valid.
     */
    JSONObject readBoard(String functionsBase, String token, String kind) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(UsWidgetEndpoints.boardRead(functionsBase)).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(BOARD_TIMEOUT_MS);
            connection.setReadTimeout(BOARD_TIMEOUT_MS);
            connection.setUseCaches(false);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("X-US-Widget-Token", token);
            byte[] payload = new JSONObject().put("kind", kind).toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(payload.length);
            try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            int status = connection.getResponseCode();
            if (status == 401 || status == 403) return new JSONObject().put("unauthorized", true);
            if (status < 200 || status >= 300) return null;
            return new JSONObject(read(connection.getInputStream(), BOARD_MAX_BYTES));
        } catch (Exception ignored) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static final int BOARD_TIMEOUT_MS = 8000;
    private static final int BOARD_MAX_BYTES = 1_200_000;

    private static String read(InputStream input) throws Exception {
        return read(input, 16_384);
    }

    private static String read(InputStream input, int max) throws Exception {
        if (input == null) return "";
        try (InputStream source = input; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = source.read(buffer)) != -1) {
                if (output.size() + count > max) throw new IllegalStateException("too_large");
                output.write(buffer, 0, count);
            }
            return output.toString(StandardCharsets.UTF_8.name());
        }
    }
}
