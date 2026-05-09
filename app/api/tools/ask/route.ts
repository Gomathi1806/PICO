import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { withX402 } from "x402-next";
import { safeHandler } from "@/lib/safe-handler";
import { facilitator, NETWORK, OPERATOR_ADDRESS } from "@/lib/x402-config";

const handler = safeHandler("ask", async (req: NextRequest): Promise<NextResponse> => {
  const { question } = (await req.json()) as { question?: string };
  if (!question || question.length < 3) {
    return NextResponse.json(
      { error: "Question is required." },
      { status: 400 },
    );
  }

  const { text } = await generateText({
    model: "anthropic/claude-haiku-4.5",
    system:
      "You answer one question for a Farcaster user. Be direct, concrete, and under 60 words. No preamble, no caveats unless they're load-bearing.",
    prompt: question,
  });

  return NextResponse.json({ kind: "text", text, question });
});

export const POST = withX402(
  handler,
  OPERATOR_ADDRESS,
  {
    price: "$0.05",
    network: NETWORK,
    config: { description: "Ask a one-shot question, no subscription" },
  },
  facilitator,
);
