import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_PROMPT_LENGTH, isImagePromptBlocked } from "@/lib/safety";
import { createMultiNetworkHandler } from "@/lib/x402-config";

const handler = safeHandler(
  "image",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = await req.json();
    const { prompt } = body as { prompt?: string };

    if (!prompt || prompt.trim().length < 3) {
      return NextResponse.json({ error: "Prompt is required (3+ chars)." }, { status: 400 });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json({ error: `Prompt too long (max ${MAX_PROMPT_LENGTH} chars).` }, { status: 400 });
    }
    if (isImagePromptBlocked(prompt)) {
      return NextResponse.json({ error: "Prompt contains blocked terms." }, { status: 400 });
    }

    const seed = Math.floor(Math.random() * 1000000);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?seed=${seed}&nologo=true&model=flux`;

    return NextResponse.json({ kind: "image", url, prompt });
  }
);

export const POST = createMultiNetworkHandler(handler, "$0.10", "Generate an image from a prompt");
