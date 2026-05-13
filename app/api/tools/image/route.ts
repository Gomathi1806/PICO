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
  const encoded = encodeURIComponent(clampText(prompt));
  const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&model=flux&nologo=true&enhance=true`;

  try {
    const res = await fetch(imageUrl);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    // Convert binary image to Base64 to embed it directly in the response
    const buffer = await res.arrayBuffer();
    const base64 = Buffer.from(buffer).toString("base64");
    const dataUrl = `data:image/png;base64,${base64}`;

    return NextResponse.json({ kind: "image", url: dataUrl, prompt });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown error.";
    console.error("[pico] Image fetch error:", err);
    return NextResponse.json(
      { error: "Image provider failed.", detail },
      { status: 502 },
    );
    }
  },
);

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.10",
      network: NETWORK as any,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Generate an image from a prompt",
  },
  x402Server,
  undefined,
  undefined,
  true,
);
