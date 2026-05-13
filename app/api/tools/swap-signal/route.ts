import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { DEFAULT_NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

const handler = safeHandler(
  "swap-signal",
  async (req: NextRequest): Promise<NextResponse> => {
    try {
      const network = req.headers.get("X-X402-Network") || DEFAULT_NETWORK;
      await ensureX402Ready(network);
      
      const body = await req.json();
      const { tokenAddress } = body as { tokenAddress?: string };

      if (!tokenAddress || !/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) {
        return NextResponse.json({ error: "Valid token address required." }, { status: 400 });
      }

      // We can add Uniswap API checks here if needed, but for now we'll use AI for alpha
      const system = "You are an expert DeFi analyst. Provide a tight, 3-bullet alpha summary for the token. Focus on volume, sentiment, and trend." + SAFETY_SUFFIX;
      const userPrompt = `Token Address: ${tokenAddress}\nNetwork: ${network}`;

      const res = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: system },
            { role: "user", content: userPrompt },
          ],
          model: "openai",
        }),
      });

      if (!res.ok) {
        throw new Error(`AI provider failed: ${res.status}`);
      }
      const text = (await res.text()).trim();

      const chainSlug = network.includes("8453") ? "base" : "unichain";
      return NextResponse.json({ 
        kind: "text", 
        text, 
        title: "Swap Signal", 
        sourceUrl: `https://dexscreener.com/${chainSlug}/${tokenAddress}` 
      });
    } catch (err: any) {
      console.error("[pico] Swap Signal Error:", err);
      return NextResponse.json({ error: `Analysis failed: ${err.message}` }, { status: 500 });
    }
  }
);

export const POST = withX402((req) => ({
  accepts: {
    scheme: "exact",
    price: "$0.05",
    network: req.headers.get("X-X402-Network") || DEFAULT_NETWORK,
    payTo: OPERATOR_ADDRESS,
  },
  description: "Get AI alpha before you swap",
}), x402Server, undefined, undefined, true);
