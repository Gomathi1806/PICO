import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

// fal.ai — flux/schnell
const FAL_MODEL = "fal-ai/flux/schnell";

const handler = safeHandler("image", async (req: NextRequest): Promise<NextResponse> => {
  await ensureX402Ready();
  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt || prompt.length < 3) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  const falKey = process.env.FAL_KEY;
  if (!falKey) {
    return NextResponse.json(
      { error: "FAL_KEY not configured on the server." },
      { status: 500 },
    );
  }

  const res = await fetch(`https://fal.run/${FAL_MODEL}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      image_size: "square_hd",
      num_inference_steps: 4,
      enable_safety_checker: true,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json(
      { error: "Image provider failed.", detail },
      { status: 502 },
    );
  }

  const data = (await res.json()) as { images?: { url: string }[] };
  const url = data.images?.[0]?.url;
  if (!url) {
    return NextResponse.json(
      { error: "No image returned by provider." },
      { status: 502 },
    );
  }

  return NextResponse.json({ kind: "image", url, prompt });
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
