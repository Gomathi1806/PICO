import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_PROMPT_LENGTH, SAFETY_SUFFIX, clampText } from "@/lib/safety";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

const handler = safeHandler(
  "ask",
  async (req: NextRequest): Promise<NextResponse> => {
    await ensureX402Ready();
    const { question } = (await req.json()) as { question?: string };
    if (!question || question.trim().length < 3) {
      return NextResponse.json(
        { error: "Question is required (3+ chars)." },
        { status: 400 },
      );
    }
    if (question.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: `Question too long (max ${MAX_PROMPT_LENGTH} chars).` },
        { status: 400 },
      );
    }

    const { text } = await generateText({
      model: groq("llama-3.1-8b-instant"),
      system:
        "You answer one question for a Farcaster user. Be direct, concrete, and under 60 words. No preamble, no caveats unless they're load-bearing." +
        SAFETY_SUFFIX,
      prompt: clampText(question),
    });

    return NextResponse.json({ kind: "text", text, question });
  },
);

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.05",
      network: NETWORK,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Ask a one-shot question, no subscription",
  },
  x402Server,
  undefined,
  undefined,
  false,
);
