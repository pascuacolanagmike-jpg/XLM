const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

const SYSTEM_PROMPT =
  "You are an AI content moderator and emotion classifier. Analyze the user text. Respond ONLY with a valid JSON object containing: 'label' (one word from: joy, sadness, anger, fear, excitement, surprise, neutral, disgust, trust), 'score' (number 0 to 1 representing confidence), and 'isOffensive' (boolean, true if the text contains profanity, hate speech, harassment, or severe toxicity). Output valid JSON and nothing else.";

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  // 1. CORS preflight — MUST be first
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) {
    return jsonResponse({ error: "Tone analysis is not configured." }, 503);
  }

  // 2. Parse body
  let text = "";
  try {
    const body = await req.json();
    text = typeof body?.text === "string" ? body.text.trim() : "";
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  if (text.length === 0) {
    return jsonResponse({ error: "Missing or empty 'text' field." }, 400);
  }

  // 3. Call Groq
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
          max_tokens: 1024, // increased — 100 was truncating the JSON
        }),
      }
    );

    const rawBody = await groqRes.text();

    if (!groqRes.ok) {
      console.error("Groq error:", groqRes.status, rawBody);
      return jsonResponse(
        { error: `Groq API error (${groqRes.status})` },
        502
      );
    }

    let groqData: any;
    try {
      groqData = JSON.parse(rawBody);
    } catch {
      console.error("Groq non-JSON body:", rawBody);
      return jsonResponse({ error: "Groq returned non-JSON." }, 500);
    }

    const content: string = groqData?.choices?.[0]?.message?.content ?? "";
    console.log("Groq content:", content);

    if (!content) {
      console.error("Groq returned empty content");
      return jsonResponse({ error: "Empty response from model." }, 500);
    }

    // 4. Parse JSON — try full match first
    let parsed: { label?: string; score?: number; isOffensive?: boolean } | null =
      null;

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        // fall through to fallback parser below
      }
    }

    // 5. Fallback: extract fields even if JSON was truncated
    if (!parsed) {
      const labelMatch = content.match(/"label"\s*:\s*"([^"]+)"/);
      const scoreMatch = content.match(/"score"\s*:\s*([0-9.]+)/);
      const offMatch = content.match(/"isOffensive"\s*:\s*(true|false)/);

      if (labelMatch || scoreMatch || offMatch) {
        parsed = {
          label: labelMatch?.[1],
          score: scoreMatch ? parseFloat(scoreMatch[1]) : 0.5,
          isOffensive: offMatch?.[1] === "true",
        };
      }
    }

    if (!parsed) {
      console.error("Could not extract tone data from:", content);
      return jsonResponse({ error: "Could not parse tone result." }, 500);
    }

    // 6. Validate + normalize
    const label =
      typeof parsed.label === "string" && VALID_LABELS.has(parsed.label)
        ? parsed.label
        : "neutral";

    const score =
      typeof parsed.score === "number" && !isNaN(parsed.score)
        ? Math.max(0, Math.min(1, parsed.score))
        : 0.5;

    const isOffensive =
      typeof parsed.isOffensive === "boolean" ? parsed.isOffensive : false;

    return jsonResponse({ label, score, isOffensive });
  } catch (err) {
    console.error("Unexpected error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ error: `Unexpected error: ${msg}` }, 500);
  }
});
