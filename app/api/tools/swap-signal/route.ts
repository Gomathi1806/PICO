import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX, clampText } from "@/lib/safety";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

const handler = safeHandler(
  "swap-signal",
  async (req: NextRequest): Promise<NextResponse> => {
    await ensureX402Ready();
    const { token, context } = (await req.json()) as { token?: string; context?: string };

    if (!token || token.trim().length === 0) {
      return NextResponse.json(
        { error: "Token is required." },
        { status: 400 },
      );
    }

    // 1. Fetch Real-Time Data from Uniswap API
    const uniswapApiKey = process.env.UNISWAP_API_KEY;
    let liveDataString = "Live API data unavailable (No UNISWAP_API_KEY provided).";
    
    if (uniswapApiKey) {
      try {
        // Basic GraphQL query for token data on Uniswap API
        const query = `
          query {
            tokens(chain: UNICHAIN, filter: { text: "${token.toUpperCase()}" }) {
              id
              symbol
              name
              project {
                volumeUsd
                tvlUsd
              }
              market {
                price { value }
                pricePercentChange { value }
              }
            }
          }
        `;
        
        const apiRes = await fetch("https://api.uniswap.org/v1/graphql", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": uniswapApiKey,
          },
          body: JSON.stringify({ query }),
        });

        if (apiRes.ok) {
          const data = await apiRes.json();
          const tokenData = data?.data?.tokens?.[0];
          if (tokenData) {
            liveDataString = `REAL-TIME UNISWAP DATA:\n- Token: ${tokenData.name} (${tokenData.symbol})\n- Price: $${tokenData.market?.price?.value || "Unknown"}\n- 24h Change: ${tokenData.market?.pricePercentChange?.value || "Unknown"}%\n- Volume (USD): $${tokenData.project?.volumeUsd || "Unknown"}\n- TVL (USD): $${tokenData.project?.tvlUsd || "Unknown"}\n- Contract: ${tokenData.id}`;
          } else {
            liveDataString = `Real-time data: Token '${token}' not found on Uniswap API for Unichain.`;
          }
        }
      } catch (err) {
        console.error("[pico] Uniswap API error:", err);
        liveDataString = "Failed to fetch live Uniswap data.";
      }
    }

    // 2. Generate AI Signal using the Real-Time Data
    const system =
      "You are an expert Unichain and Uniswap V4 DeFi analyst. A user is asking for a swap signal or alpha on a token. " +
      "Analyze the token considering recent crypto trends, potential Uniswap V4 hook interactions (like MEV mitigation or custom fees), " +
      "AND the provided real-time Uniswap API data. " +
      "Provide a 'Signal Score' (0-100), a 'Verdict' (e.g. Bullish, Bearish, Neutral, Risky), and 2-3 bullet points of rationale based heavily on the real-time volume, TVL, and price changes. " +
      "Keep it concise and punchy. " + SAFETY_SUFFIX;

    const userPrompt = `Token: ${token}\nContext/Intent: ${context || "None provided"}\n\n${liveDataString}`;

    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: system },
          { role: "user", content: clampText(userPrompt) },
        ],
        model: "openai",
        seed: Math.floor(Math.random() * 1000000),
      }),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "Unknown error");
      console.error("[pico] Pollinations failed:", res.status, errorText);
      throw new Error(`AI provider failed: ${res.status} ${res.statusText}`);
    }
    const text = (await res.text()).trim();

    return NextResponse.json({ kind: "text", text, title: `Swap Signal: ${token}` });
  },
);

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.05",
      network: NETWORK as any,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Get AI alpha before you swap",
  },
  x402Server,
  undefined,
  undefined,
  true,
);
