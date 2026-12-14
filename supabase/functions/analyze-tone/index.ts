const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  // 1. ALWAYS answer preflight first — before anything else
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

  // 2. Parse body safely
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
          max_tokens: 100,
        }),
      }
    );

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error("Groq error:", groqRes.status, errText);
      return jsonResponse({ error: "Tone analysis service unavailable." }, 502);
    }

    const groqData = await groqRes.json();
    const content: string = groqData?.choices?.[0]?.message?.content ?? "";

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("No JSON in Groq response:", content);
      return jsonResponse({ error: "Could not parse tone result." }, 500);
    }

    let parsed: { label?: string; score?: number; isOffensive?: boolean };
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      console.error("Bad JSON from Groq:", jsonMatch[0]);
      return jsonResponse({ error: "Could not parse tone result." }, 500);
    }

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
    return jsonResponse({ error: "Tone analysis failed." }, 500);
  }
});
