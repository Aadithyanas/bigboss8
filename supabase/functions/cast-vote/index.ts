import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// In-isolate sliding window + cooldown limiter (complements DB-level private.vote_rate_limits)
const burstStore = new Map<
  string,
  { windowStart: number; count: number; lastAttemptAt: number }
>();
const WINDOW_MS = 60_000;
const MIN_USER_COOLDOWN_MS = 2_000;
const MAX_USER_REQUESTS_PER_WINDOW = 8;
const MAX_IP_REQUESTS_PER_WINDOW = 25;

function isBurstLimited(
  key: string,
  maxRequests: number,
  minIntervalMs = 0
): boolean {
  const now = Date.now();
  const entry = burstStore.get(key);
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    burstStore.set(key, { windowStart: now, count: 1, lastAttemptAt: now });
    return false;
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    return true;
  }
  if (minIntervalMs > 0 && now - entry.lastAttemptAt < minIntervalMs) {
    return true;
  }
  entry.lastAttemptAt = now;
  return false;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, code: "METHOD_NOT_ALLOWED", message: "Method not allowed." },
      405
    );
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return jsonResponse(
      { success: false, code: "AUTH_REQUIRED", message: "Please log in to vote." },
      401
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse(
      { success: false, code: "AUTH_REQUIRED", message: "Please log in to vote." },
      401
    );
  }

  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  if (
    isBurstLimited(`ip:${clientIp}`, MAX_IP_REQUESTS_PER_WINDOW) ||
    isBurstLimited(`user:${user.id}`, MAX_USER_REQUESTS_PER_WINDOW, MIN_USER_COOLDOWN_MS)
  ) {
    return jsonResponse(
      {
        success: false,
        code: "RATE_LIMITED",
        message: "Too many voting requests. Please wait a minute and try again.",
      },
      429
    );
  }

  let payload: { contestant_id?: unknown; captcha_token?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse(
      { success: false, code: "INVALID_PAYLOAD", message: "Invalid JSON request body." },
      400
    );
  }

  const contestantId =
    typeof payload.contestant_id === "string" ? payload.contestant_id.trim() : "";

  if (!UUID_REGEX.test(contestantId)) {
    return jsonResponse(
      {
        success: false,
        code: "INVALID_CONTESTANT",
        message: "Invalid contestant identifier.",
      },
      400
    );
  }

  // Optional Turnstile verification if TURNSTILE_SECRET_KEY is configured in Edge secrets
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (turnstileSecret) {
    const captchaToken =
      typeof payload.captcha_token === "string" ? payload.captcha_token : "";
    if (!captchaToken) {
      return jsonResponse(
        {
          success: false,
          code: "CAPTCHA_REQUIRED",
          message: "Please complete the verification challenge.",
        },
        400
      );
    }

    const verifyBody = new URLSearchParams({
      secret: turnstileSecret,
      response: captchaToken,
      remoteip: clientIp,
    });
    const verifyRes = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: verifyBody }
    );
    const verifyJson = (await verifyRes.json()) as { success?: boolean };
    if (!verifyJson.success) {
      return jsonResponse(
        {
          success: false,
          code: "CAPTCHA_FAILED",
          message: "Verification failed. Please try again.",
        },
        403
      );
    }
  }

  const { data, error } = await supabase.rpc("cast_vote", {
    p_contestant_id: contestantId,
  });

  if (error) {
    return jsonResponse(
      {
        success: false,
        code: "VOTE_ERROR",
        message: error.message || "Unable to submit vote right now.",
      },
      500
    );
  }

  const result = (data ?? {}) as {
    success?: boolean;
    code?: string;
    message?: string;
    vote?: Record<string, unknown>;
  };

  if (result.success) {
    return jsonResponse(result, 200);
  }

  const statusByCode: Record<string, number> = {
    AUTH_REQUIRED: 401,
    RATE_LIMITED: 429,
    VOTING_CLOSED: 403,
    ALREADY_VOTED: 409,
    MAX_VOTES_REACHED: 409,
    INVALID_CONTESTANT: 400,
  };

  return jsonResponse(result, statusByCode[result.code ?? ""] ?? 400);
});
