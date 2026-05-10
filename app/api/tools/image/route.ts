import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

import { HfInference } from "@huggingface/inference";

// Hugging Face Inference API — Open Source Stable Diffusion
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

  const hf = new HfInference(hfToken);

  try {
    const response = await hf.textToImage({
      model: HF_MODEL,
      inputs: prompt,
      parameters: {
        negative_prompt: "blurry, low quality, distorted",
        // @ts-ignore - The SDK types might not match the latest API options
        wait_for_model: true,
      },
    });

    // The SDK returns a Blob (or similar). Convert to Buffer then to Base64.
    const buffer = Buffer.from(await (response as any).arrayBuffer());
    const base64 = buffer.toString("base64");
    const dataUrl = `data:image/png;base64,${base64}`;

    return NextResponse.json({ kind: "image", url: dataUrl, prompt });
  } catch (err: any) {
    console.error("Hugging Face error:", err);
    return NextResponse.json(
      { error: "Image provider failed (Hugging Face).", detail: err.message },
      { status: 502 },
    );
  }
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
