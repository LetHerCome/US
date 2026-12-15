// US Plus: RevenueCat → plus_entitlements (founder, 02/12/2026; piano
// docs/product/2026-12-02-us-plus.md §5.3, ramo 5). The logic and its tests
// live in ../_shared/plus-webhook-core.mjs.
// Secrets (set by the founder on each project, never in the repo):
//   REVENUECAT_WEBHOOK_AUTH  the Authorization header configured in RevenueCat
//   REVENUECAT_SECRET_KEY    a RevenueCat secret API key (v1), read only
//   PLUS_SANDBOX_ALLOW       "all" on staging; the founders' user ids in production
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { supabaseSecretKey } from "../_shared/supabase-secret.ts";
import { handleWebhook } from "../_shared/plus-webhook-core.mjs";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const service = supabaseSecretKey();
  if (!url || !service) return json({ error: "server_configuration_missing" }, 500);
  try {
    const payload = await request.json().catch(() => null);
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await handleWebhook({
      authorization: request.headers.get("authorization") || "",
      payload,
      env: {
        secret: Deno.env.get("REVENUECAT_WEBHOOK_AUTH") || "",
        apiKey: Deno.env.get("REVENUECAT_SECRET_KEY") || "",
        sandboxAllow: Deno.env.get("PLUS_SANDBOX_ALLOW") || "",
      },
      admin,
      fetchImpl: fetch,
    });
    return json(result.body, result.status);
  } catch (error) {
    // No event content in the logs: the type of failure only.
    console.error("plus webhook failed", error instanceof Error ? error.message.slice(0, 80) : "unknown");
    return json({ error: "plus_webhook_failed" }, 500);
  }
});
