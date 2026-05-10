import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

const handler = safeHandler("ask", async (req: NextRequest): Promise<NextResponse> => {
  await ensureX402Ready();
  const { question } = (await req.json()) as { question?: string };
  if (!question || question.length < 3) {
    return NextResponse.json(
      { error: "Question is required." },
      { status: 400 },
    );
  }

  const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    system:
      "You answer one question for a Farcaster user. Be direct, concrete, and under 60 words. No preamble, no caveats unless they're load-bearing.",
    prompt: question,
  });

  return NextResponse.json({ kind: "text", text, question });
});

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
  undefined, // paywallConfig
  undefined, // paywall
  true, // sync facilitator on first request
);
