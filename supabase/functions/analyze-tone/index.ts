/*
# Analyze Tone — AI-powered tone analysis & content moderation

This Supabase Edge Function proxies comment text to the Groq API for
emotion classification and offensive content detection.

## How it works
1. Receives a POST request with `{ text: string }` from the frontend.
2. Sends the text to Groq's `openai/gpt-oss-20b` model with a system prompt
   that instructs it to return a JSON object with label, score, and
   isOffensive fields.
3. Parses the JSON response and returns it to the frontend.
4. The `GROQ_API_KEY` secret is read server-side and never exposed to the
   browser.

## Security
- verify_jwt = true (only authenticated users can call this function).
- The Groq API key lives as a Supabase edge function secret, never in the
  frontend bundle.
- CORS headers are set on every response.
*/

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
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
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) {
    return jsonResponse({ error: "Tone analysis is not configured." }, 503);
  }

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

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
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
    });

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
      return jsonResponse({ error: "Could not parse tone analysis result." }, 500);
    }

    let parsed: ToneResult;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      console.error("Invalid JSON from Groq:", jsonMatch[0]);
      return jsonResponse({ error: "Could not parse tone analysis result." }, 500);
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
