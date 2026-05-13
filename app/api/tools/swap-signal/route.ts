import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { createMultiNetworkHandler, DEFAULT_NETWORK } from "@/lib/x402-config";

const handler = safeHandler(
  "swap-signal",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = await req.json();
    const { tokenAddress } = body as { tokenAddress?: string };
    const network = req.headers.get("X-X402-Network") || DEFAULT_NETWORK;

    if (!tokenAddress || !/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) {
      return NextResponse.json({ error: "Valid token address required." }, { status: 400 });
    }

    const system = "You are a DeFi analyst. Provide a 3-bullet alpha summary for the token." + SAFETY_SUFFIX;
    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: system },
          { role: "user", content: `Token Address: ${tokenAddress}\nNetwork: ${network}` },
        ],
        model: "openai",
      }),
    });

    if (!res.ok) throw new Error(`AI provider failed: ${res.status}`);
    const text = (await res.text()).trim();

    const chainSlug = network.includes("8453") ? "base" : "unichain";
    return NextResponse.json({ 
      kind: "text", 
      text, 
      title: "Swap Signal", 
      sourceUrl: `https://dexscreener.com/${chainSlug}/${tokenAddress}` 
    });
  }
);

export const POST = createMultiNetworkHandler(handler, "$0.05", "Get AI alpha before you swap");
