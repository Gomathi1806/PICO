/**
 * lib/ai-provider.ts
 *
 * Unified AI text + image helpers with automatic fallback.
 *
 * Text:  Pollinations (free) → Groq (fast, generous free tier)
 * Image: Pollinations (free) → Fal.ai (paid, reliable)
 *
 * Each tool route just calls `chatCompletion(…)` or `generateImage(…)`
 * and never worries about provider selection or retries.
 */

// ─── Text completion ────────────────────────────────────────────────

type Message = { role: "system" | "user" | "assistant"; content: string };

interface ChatOptions {
  messages: Message[];
  /** Max tokens for the response (Groq only). Defaults to 512. */
  maxTokens?: number;
}

/**
 * Try Pollinations first; if it 429s or 402s, fall back to Groq.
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
    // If 429/402/5xx → fall through
    console.warn(`[ai] Pollinations text returned ${res.status}, trying Groq…`);
  } catch (e) {
    console.warn("[ai] Pollinations text error, trying Groq…", e);
  }

  // ── Attempt 2: Groq (fast, generous free tier) ──
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    throw new Error("AI provider failed: Pollinations is rate-limited and GROQ_API_KEY is not set.");
  }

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

  if (!groqRes.ok) {
    const body = await groqRes.text().catch(() => "");
    throw new Error(`Groq failed (${groqRes.status}): ${body.slice(0, 200)}`);
  }

  const data = (await groqRes.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("Groq returned an empty response.");
  return text;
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
  const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?seed=${seed}&nologo=true&model=flux`;
  try {
    const res = await fetch(pollinationsUrl, { method: "HEAD" });
    if (res.ok || res.status === 200 || res.status === 302) {
      return pollinationsUrl;
    }
    console.warn(`[ai] Pollinations image returned ${res.status}, trying Fal.ai…`);
  } catch (e) {
    console.warn("[ai] Pollinations image error, trying Fal.ai…", e);
  }

  // ── Attempt 2: Fal.ai ──
  const falKey = process.env.FAL_KEY;
  if (!falKey) {
    // Return the Pollinations URL anyway — the client-side <img> may still work
    // even if our HEAD check failed (some CDN quirks).
    return pollinationsUrl;
  }

  const falRes = await fetch("https://queue.fal.run/fal-ai/flux/dev", {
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

  if (!falRes.ok) {
    // Last resort: return Pollinations URL and hope client-side fetch works
    console.warn(`[ai] Fal.ai failed (${falRes.status}), returning Pollinations URL as fallback.`);
    return pollinationsUrl;
  }

  const falData = (await falRes.json()) as { images?: { url?: string }[] };
  const imageUrl = falData.images?.[0]?.url;
  if (!imageUrl) {
    return pollinationsUrl;
  }
  return imageUrl;
}
