import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

// Pollinations.ai — completely free, no API key required
// Docs: https://image.pollinations.ai
const POLLINATIONS_BASE = "https://image.pollinations.ai/prompt";

const handler = safeHandler("image", async (req: NextRequest): Promise<NextResponse> => {
  await ensureX402Ready();
  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt || prompt.length < 3) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  // Pollinations returns the image directly at a URL — no POST needed, just GET
  const encoded = encodeURIComponent(prompt);
  const imageUrl = `${POLLINATIONS_BASE}/${encoded}?width=1024&height=1024&model=flux&nologo=true&enhance=true`;

  // Verify the image is reachable
  const check = await fetch(imageUrl, { method: "HEAD" });
  if (!check.ok) {
    return NextResponse.json(
      { error: "Image provider failed.", detail: `HTTP ${check.status}` },
      { status: 502 },
    );
  }

  return NextResponse.json({ kind: "image", url: imageUrl, prompt });
});

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.10",
      network: NETWORK,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Generate an image from a prompt",
  },
  x402Server,
  undefined,
  undefined,
  true, // sync facilitator on first request
);
