import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { publishBoard } from "../_shared/widget-board-core.mjs";
import { supabaseSecretKey } from "../_shared/supabase-secret.ts";
import { nativeTransport } from "../_shared/native-push-env.ts";

// Widget in tempo reale (founder, 03/12/2026): the caller's phone leaves the
// couple's lavagna (two small pictures) or post-its for the partner's
// widgets, and the partner's phones get a silent signal to fetch them
// (widget-board-core.mjs). User session only; the service role writes.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const MAX_BODY_BYTES = 1_100_000;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const secret = supabaseSecretKey();
    const bearer = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!url || !secret) return json({ error: "server_configuration_missing" }, 500);
    if (!bearer) return json({ error: "authentication_required" }, 401);
    if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);
    const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await admin.auth.getUser(bearer);
    if (authError || !authData.user) return json({ error: "invalid_session" }, 401);
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);
    let body: unknown = {};
    try { body = JSON.parse(raw); } catch (_) { return json({ error: "invalid_body" }, 400); }
    const { data: sender, error: senderError } = await admin.from("profiles").select("id,couple_id").eq("id", authData.user.id).maybeSingle();
    if (senderError || !sender?.couple_id) return json({ error: "profile_not_linked" }, 403);
    const { data: partner } = await admin.from("profiles").select("id").eq("couple_id", sender.couple_id).neq("id", sender.id).maybeSingle();
    return json(await publishBoard(admin, { sender, partner, body, native: nativeTransport() }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (message === "invalid_kind" || message === "invalid_picture") return json({ error: message }, 400);
    console.error("widget board publish failed", message);
    return json({ error: "widget_board_publish_failed" }, 500);
  }
});
