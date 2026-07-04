/**
 * lib/ai-provider.ts
 *
 * Unified AI text + image helpers with automatic fallback.
 *
 * Text:  Pollinations (free) → Groq (fast) → Google Gemini (reliable)
 * Image: Pollinations (free) → Fal.ai (paid, reliable)
 *
 * Each tool route just calls `chatCompletion(…)` or `generateImage(…)`
 * and never worries about provider selection or retries.
 */

// ─── Text completion ────────────────────────────────────────────────

type Message = { role: "system" | "user" | "assistant"; content: string };

interface ChatOptions {
  messages: Message[];
  /** Max tokens for the response. Defaults to 512. */
  maxTokens?: number;
}

/**
 * Try Pollinations → Groq → Google Gemini.
 * Returns the assistant's text.
 */
export async function chatCompletion(opts: ChatOptions): Promise<string> {
  const { messages, maxTokens = 512 } = opts;

  // ── Attempt 1: Pollinations (free, no key) ──
  try {
    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, model: "openai" }),
    });
    if (res.ok) {
      const text = (await res.text()).trim();
      if (text.length > 0) return text;
    }
    console.warn(`[ai] Pollinations text returned ${res.status}, trying Groq…`);
  } catch (e) {
    console.warn("[ai] Pollinations text error, trying Groq…", e);
  }

  // ── Attempt 2: Groq (fast, generous free tier — 30 req/min) ──
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages,
          max_tokens: maxTokens,
          temperature: 0.7,
        }),
      });

      if (groqRes.ok) {
        const data = (await groqRes.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text && text.length > 0) return text;
      }
      console.warn(`[ai] Groq returned ${groqRes.status}, trying Gemini…`);
    } catch (e) {
      console.warn("[ai] Groq error, trying Gemini…", e);
    }
  }

  // ── Attempt 3: Google Gemini (15 req/min free, very reliable) ──
  const geminiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (geminiKey) {
    try {
      // Convert OpenAI-style messages to Gemini format
      const systemMsg = messages.find((m) => m.role === "system");
      const userMsgs = messages.filter((m) => m.role !== "system");

      const geminiContents = userMsgs.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const geminiBody: Record<string, unknown> = {
        contents: geminiContents,
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: 0.7,
        },
      };

      if (systemMsg) {
        geminiBody.systemInstruction = {
          parts: [{ text: systemMsg.content }],
        };
      }

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiBody),
        }
      );

      if (geminiRes.ok) {
        const geminiData = (await geminiRes.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = geminiData.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text && text.length > 0) return text;
      }
      const errBody = await geminiRes.text().catch(() => "");
      console.warn(`[ai] Gemini returned ${geminiRes.status}: ${errBody.slice(0, 200)}`);
    } catch (e) {
      console.warn("[ai] Gemini error:", e);
    }
  }

  // All providers failed
  throw new Error(
    "All AI providers failed. Pollinations is rate-limited, " +
    `Groq ${groqKey ? "returned an error" : "key not set"}, ` +
    `Gemini ${geminiKey ? "returned an error" : "key not set"}.`
  );
}

// ─── Image generation ───────────────────────────────────────────────

interface ImageOptions {
  prompt: string;
}

/**
 * Try Pollinations image first; if it fails, fall back to Fal.ai.
 * Returns a publicly accessible image URL.
 */
export async function generateImage(opts: ImageOptions): Promise<string> {
  const { prompt } = opts;
  const seed = Math.floor(Math.random() * 1000000);

  // ── Attempt 1: Pollinations (free, returns a direct image URL) ──
  // No `model` param: flux is auth-only now, and unauthenticated flux
  // requests return 200 with an EMPTY body (broken <img> on the client).
  const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?seed=${seed}&nologo=true`;
  try {
    // Full GET, not HEAD: headers say `200 image/jpeg` even when the body
    // is empty, so only the byte count proves the image really generated.
    // This also warms Pollinations' CDN cache (immutable), so the client
    // <img> load is instant.
    const res = await fetch(pollinationsUrl, {
      signal: AbortSignal.timeout(60_000),
    });
    if (res.ok) {
      const contentType = res.headers.get("content-type") ?? "";
      const bytes = await res.arrayBuffer();
      if (contentType.startsWith("image/") && bytes.byteLength > 0) {
        return pollinationsUrl;
      }
      console.warn(
        `[ai] Pollinations image returned ${res.status} but body was ${bytes.byteLength} bytes (${contentType}), trying Fal.ai…`
      );
    } else {
      console.warn(`[ai] Pollinations image returned ${res.status}, trying Fal.ai…`);
    }
  } catch (e) {
    console.warn("[ai] Pollinations image error, trying Fal.ai…", e);
  }

  // ── Attempt 2: Fal.ai ──
  const falKey = process.env.FAL_KEY;
  if (falKey) {
    try {
      // fal.run (sync) — queue.fal.run only returns {request_id, status_url}
      // and would need polling; the sync endpoint returns images directly.
      const falRes = await fetch("https://fal.run/fal-ai/flux/dev", {
        method: "POST",
        headers: {
          Authorization: `Key ${falKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          image_size: "landscape_4_3",
          num_inference_steps: 28,
          num_images: 1,
        }),
      });

      if (falRes.ok) {
        const falData = (await falRes.json()) as { images?: { url?: string }[] };
        const imageUrl = falData.images?.[0]?.url;
        if (imageUrl) return imageUrl;
      }
      console.warn(`[ai] Fal.ai failed (${falRes.status}).`);
    } catch (e) {
      console.warn("[ai] Fal.ai error:", e);
    }
  }

  // Both providers failed. Don't return the Pollinations URL here — we
  // already verified it serves no image bytes, so the client would just
  // render a broken <img> after the user paid. Surface a real error instead.
  throw new Error(
    `Image generation failed. Pollinations returned no image, ` +
    `Fal.ai ${falKey ? "returned an error" : "key not set"}.`
  );
}
