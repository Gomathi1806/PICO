import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { lookupProtocol, formatSafeScoreLine } from "@/lib/safescore";

import { createMultiNetworkHandler } from "@/lib/x402-config";

// SafeScore / Rug Check — pays a few cents of USDC, returns a DeFi
// protocol's rug-risk score scanned live off DeFiLlama. Like every pico
// tool, the result is meant to be posted straight back as a cast.

const handler = safeHandler(
  "safescore",
  async (req: NextRequest): Promise<NextResponse> => {
    const { protocol } = (await req.json()) as { protocol?: string };

    if (!protocol || protocol.trim().length < 2) {
      return NextResponse.json(
        { error: "Protocol name is required (2+ chars). Try: Aave, Pendle, GMX." },
        { status: 400 }
      );
    }

    const result = await lookupProtocol(protocol.trim());

    if (!result) {
      return NextResponse.json({
        kind: "text",
        title: "SafeScore",
        text:
          `No DeFiLlama data found for "${protocol.trim()}". ` +
          `Try the exact protocol name (e.g. Aave, Pendle, Aerodrome, GMX).`,
      });
    }

    // Build a cast-ready breakdown.
    const factors = result.factors.slice(0, 3).map((f) => `• ${f}`).join("\n");
    const text =
      `${formatSafeScoreLine(result)}\n` +
      `chain: ${result.chain} · TVL: ${formatTvl(result.tvl)}\n` +
      `${factors}\n` +
      `\nnot financial advice — verify before depositing`;

    return NextResponse.json({
      kind: "text",
      title: `SafeScore: ${result.protocol}`,
      text,
      // structured payload so the UI can render a coloured score badge
      safescore: {
        protocol: result.protocol,
        score: result.safeScore,
        rating: result.rating,
        emoji: result.emoji,
        chain: result.chain,
      },
    });
  }
);

function formatTvl(tvl: number): string {
  if (tvl >= 1e9) return `$${(tvl / 1e9).toFixed(2)}B`;
  if (tvl >= 1e6) return `$${(tvl / 1e6).toFixed(1)}M`;
  if (tvl >= 1e3) return `$${(tvl / 1e3).toFixed(0)}K`;
  return `$${tvl.toFixed(0)}`;
}

export const POST = createMultiNetworkHandler(
  handler,
  "$0.05",
  "Check a DeFi protocol's rug-risk SafeScore"
);
