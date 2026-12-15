import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { readBoard } from "../_shared/widget-board-core.mjs";
import { sha256Hex } from "../_shared/widget-think-contract.mjs";
import { supabaseSecretKey } from "../_shared/supabase-secret.ts";

// Widget in tempo reale (founder, 03/12/2026): a widget told by a silent
// signal that the couple's lavagna or post-its changed fetches them here,
// with US closed. Authenticated only by the device widget credential of
// «Ti penso» (header X-US-Widget-Token, never in the URL), like
// widget-think-send; nothing is written.

const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (new URL(request.url).searchParams.has("token")) return json({ error: "query_token_forbidden" }, 400);
    const token = (request.headers.get("x-us-widget-token") || "").trim();
    if (!TOKEN_PATTERN.test(token)) return json({ error: "invalid_widget_token" }, 400);
    const body = await request.json().catch(() => ({}));
    const url = Deno.env.get("SUPABASE_URL") || "";
    const secret = supabaseSecretKey();
    if (!url || !secret) return json({ error: "server_configuration_missing" }, 500);
    const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await readBoard(admin, { tokenHash: await sha256Hex(token), kind: body?.kind });
    if ("unauthorized" in result) return json({ error: "invalid_widget_credential" }, 401);
    return json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (message === "invalid_kind") return json({ error: message }, 400);
    console.error("widget board read failed", message);
    return json({ error: "widget_board_read_failed" }, 500);
  }
});
