import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_PROMPT_LENGTH, clampText } from "@/lib/safety";
import { createMultiNetworkHandler } from "@/lib/x402-config";
import { chatCompletion } from "@/lib/ai-provider";

const SAFETY_SUFFIX = " Never generate harmful, illegal, or explicit content.";

const handler = safeHandler(
  "ask",
  async (req: NextRequest): Promise<NextResponse> => {
    const { question } = (await req.json()) as { question?: string };
    if (!question || question.trim().length < 3) {
      return NextResponse.json({ error: "Question is required (3+ chars)." }, { status: 400 });
    }
    if (question.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json({ error: `Question too long (max ${MAX_PROMPT_LENGTH} chars).` }, { status: 400 });
    }

    const system = "You answer one question for a Farcaster user. Be direct and under 60 words." + SAFETY_SUFFIX;

    const text = await chatCompletion({
      messages: [
        { role: "system", content: system },
        { role: "user", content: clampText(question) },
      ],
    });

    return NextResponse.json({ kind: "text", text, question });
  }
);

export const POST = createMultiNetworkHandler(handler, "$0.05", "Ask a one-shot question");
