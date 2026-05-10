import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

// Hugging Face Inference API — Open Source Stable Diffusion XL
const HF_MODEL = "stabilityai/stable-diffusion-2-1";

const handler = safeHandler("image", async (req: NextRequest): Promise<NextResponse> => {
  await ensureX402Ready();
  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt || prompt.length < 3) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  const hfToken = process.env.HUGGING_FACE_API_KEY;
  if (!hfToken) {
    return NextResponse.json(
      { error: "HUGGING_FACE_API_KEY not configured on the server." },
      { status: 500 },
    );
  }

  const res = await fetch(`https://api-inference.huggingface.co/models/${HF_MODEL}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${hfToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ 
      inputs: prompt,
      options: { wait_for_model: true }
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json(
      { error: "Image provider failed (Hugging Face).", detail },
      { status: 502 },
    );
  }

  // Hugging Face returns the image as binary data
  const buffer = await res.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");
  const dataUrl = `data:image/png;base64,${base64}`;

  return NextResponse.json({ kind: "image", url: dataUrl, prompt });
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
