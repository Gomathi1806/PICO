import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import {
  MAX_PROMPT_LENGTH,
  clampText,
  isImagePromptBlocked,
} from "@/lib/safety";
import {
  NETWORK,
  OPERATOR_ADDRESS,
  ensureX402Ready,
  x402Server,
} from "@/lib/x402-config";

// Image generation route using Pollinations (Flux model)

const handler = safeHandler(
  "image",
  async (req: NextRequest): Promise<NextResponse> => {
    await ensureX402Ready();

    const { prompt } = (await req.json()) as { prompt?: string };
    if (!prompt || prompt.trim().length < 3) {
      return NextResponse.json(
        { error: "Prompt is required (3+ chars)." },
        { status: 400 },
      );
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: `Prompt too long (max ${MAX_PROMPT_LENGTH} chars).` },
        { status: 400 },
      );
    }
    if (isImagePromptBlocked(prompt)) {
      return NextResponse.json(
        {
          error:
            "That prompt contains terms we don't generate images for. Try something else.",
        },
        { status: 400 },
      );
    }

  // Use the 'flux' model — the highest quality open model available.
    try {
      const network = req.headers.get("X-X402-Network") || DEFAULT_NETWORK;
      await ensureX402Ready(network);
      
      const body = await req.json();
      const { prompt } = body as { prompt?: string };

      if (!prompt) {
        return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
      }

      const seed = Math.floor(Math.random() * 1000000);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?seed=${seed}&nologo=true`;

      return NextResponse.json({ kind: "image", url, prompt });
    } catch (err: any) {
      console.error("[pico] Image Error:", err);
      return NextResponse.json({ error: `Image generation failed: ${err.message}` }, { status: 500 });
    }
  }
);

export const POST = withX402((req) => ({
  accepts: {
    scheme: "exact",
    price: "$0.10",
    network: req.headers.get("X-X402-Network") || DEFAULT_NETWORK,
    payTo: OPERATOR_ADDRESS,
  },
  description: "Generate an image from a prompt",
}), x402Server, undefined, undefined, true);
