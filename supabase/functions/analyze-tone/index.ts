/*
# Analyze Tone — AI-powered tone analysis & content moderation

Proxies comment text to the Groq API for emotion classification and
offensive content detection.

## Auth
The gateway-level `verify_jwt` is OFF (so browser CORS preflight works),
but this function performs its own JWT verification via the Authorization
header. Only signed-in users can call it. Remove the "Manual JWT
verification" block if you want it public.

## Secrets
GROQ_API_KEY is stored as a Supabase Edge Function secret and never
exposed to the browser.
*/

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Max-Age": "86400",
};

const SYSTEM_PROMPT =
  "You are an AI content moderator and emotion classifier. Analyze the user text. Respond ONLY with a JSON object containing: 'label' (one word from: joy, sadness, anger, fear, excitement, surprise, neutral, disgust, trust), 'score' (number 0 to 1 representing confidence), and 'isOffensive' (boolean, true if the text contains profanity, hate speech, harassment, or severe toxicity). Output valid JSON and nothing else.";

const VALID_LABELS = new Set([
  "joy",
  "sadness",
  "anger",
  "fear",
  "excitement",
  "surprise",
  "neutral",
  "disgust",
  "trust",
]);

interface ToneResult {
  label: string;
  score: number;
  isOffensive: boolean;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  // ── 1. CORS preflight ───────────────────────────────────────────────
  // MUST be the first thing, before any auth checks.
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // ── 2. Manual JWT verification ──────────────────────────────────────
  // verify_jwt is OFF at the gateway so browser preflight works.
  // We enforce auth here instead.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const token = authHeader.replace(/^Bearer\s+/i, "");

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Missing SUPABASE_URL / SUPABASE_ANON_KEY");
    return jsonResponse({ error: "Server misconfigured." }, 500);
  }

  const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userError,
  } = await supabaseClient.auth.getUser(token);

  if (userError || !user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  // ── 3. Groq key ─────────────────────────────────────────────────────
  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) {
    return jsonResponse({ error: "Tone analysis is not configured." }, 503);
  }

  // ── 4. Parse request body ───────────────────────────────────────────
  let text: string;
  try {
    const body = await req.json();
    text = body?.text;
    if (typeof text !== "string" || text.trim().length === 0) {
      return jsonResponse({ error: "Missing or empty 'text' field." }, 400);
    }
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  // ── 5. Call Groq ────────────────────────────────────────────────────
  try {
    const groqRes = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: text },
          ],
          temperature: 0,
          max_tokens: 100,
        }),
      }
    );

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error("Groq API error:", groqRes.status, errText);
      return jsonResponse({ error: "Tone analysis service unavailable." }, 502);
    }

    const groqData = await groqRes.json();
    const content: string = groqData?.choices?.[0]?.message?.content ?? "";

    // The model should return pure JSON, but it may wrap it in markdown fences.
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("No JSON found in Groq response:", content);
      return jsonResponse(
        { error: "Could not parse tone analysis result." },
        500
      );
    }

    let parsed: ToneResult;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      console.error("Invalid JSON from Groq:", jsonMatch[0]);
      return jsonResponse(
        { error: "Could not parse tone analysis result." },
        500
      );
    }

    // Validate and normalize the response
    if (!VALID_LABELS.has(parsed.label)) {
      parsed.label = "neutral";
    }
    if (typeof parsed.score !== "number" || isNaN(parsed.score)) {
      parsed.score = 0.5;
    }
    parsed.score = Math.max(0, Math.min(1, parsed.score));
    if (typeof parsed.isOffensive !== "boolean") {
      parsed.isOffensive = false;
    }

    return jsonResponse(parsed);
  } catch (err) {
    console.error("Unexpected error in analyze-tone:", err);
    return jsonResponse({ error: "Tone analysis failed unexpectedly." }, 500);
  }
});
