import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { supabaseSecretKey } from "../_shared/supabase-secret.ts";
import { isOriginAllowed } from "../_shared/s32-account-deletion-core.mjs";
import { appleSignInConfig } from "../_shared/apple-sign-in.mjs";
import { handleAppleCode } from "../_shared/apple-sign-in-store.mjs";

// Accedi con Apple (17/12/2026): right after «Continua con Apple» the iPhone
// app sends Apple's one-time authorization code; it becomes Apple's refresh
// token in public.apple_sign_in_tokens (service role only), revoked by
// delete-account (App Store 5.1.1(v), TN3194). Without the Sign in with Apple
// key (APPLE_SIGN_IN_KEY_ID, APPLE_SIGN_IN_PRIVATE_KEY) it answers
// not_configured and stores nothing. Logs carry step names and outcomes only.

const BASE_HEADERS: Record<string, string> = {
  "Content-Type": "application/json;charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Vary": "Origin",
};

const makeHeaders = (origin: string | null): Record<string, string> => {
  if (!origin || !isOriginAllowed(origin, Deno.env.get("US_ALLOWED_ORIGINS") || "")) return { ...BASE_HEADERS };
  return {
    ...BASE_HEADERS,
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
  };
};

const log = (entry: Record<string, unknown>) => {
  console.log(JSON.stringify({ fn: "apple-sign-in-token", ...entry }));
};

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const headers = makeHeaders(origin);
  try {
    const result = await handleAppleCode({
      method: request.method,
      origin,
      authorization: request.headers.get("authorization"),
      readBody: () => request.json(),
      env: { US_ALLOWED_ORIGINS: Deno.env.get("US_ALLOWED_ORIGINS") },
      config: appleSignInConfig((key: string) => Deno.env.get(key)),
      createClient: () => {
        const url = Deno.env.get("SUPABASE_URL") || "";
        const secret = supabaseSecretKey();
        if (!url || !secret) return null;
        return createClient(url, secret, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
      },
      log,
    });
    if (result.body === null) return new Response(null, { status: result.status, headers });
    return new Response(JSON.stringify(result.body), { status: result.status, headers });
  } catch (_error) {
    log({ step: "fatal", outcome: "error" });
    return new Response(JSON.stringify({ error: "apple_code_failed" }), { status: 500, headers });
  }
});
