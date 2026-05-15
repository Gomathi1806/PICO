import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_PROMPT_LENGTH, SAFETY_SUFFIX, clampText } from "@/lib/safety";
import { createMultiNetworkHandler, DEFAULT_NETWORK } from "@/lib/x402-config";

/**
 * Common tokens on Base + Unichain, keyed by uppercase symbol.
 * Add more as needed — minimum-viable symbol resolver so users can type
 * "USDC" or "WETH" instead of pasting an address.
 */
const TOKEN_BY_NETWORK: Record<string, Record<string, `0x${string}`>> = {
  "eip155:8453": {
    USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    WETH: "0x4200000000000000000000000000000000000006",
    ETH: "0x4200000000000000000000000000000000000006",
    CBBTC: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
    DEGEN: "0x4ed4E862860beD51a9570b96d89aF5E1B0Efefed",
    AERO: "0x940181a94A35A4569E4529A3CDfB74e38FD98631",
  },
  "eip155:130": {
    UNI: "0x8f187aA05619a017077f5308904739877ce9eA21",
    USDC: "0x078D782b760474a361dDA0AF3839290b0EF57AD6",
    WETH: "0x4200000000000000000000000000000000000006",
    ETH: "0x4200000000000000000000000000000000000006",
  },
};

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const BARE_ADDRESS_RE = /^[a-fA-F0-9]{40}$/;

function normalizeToken(
  input: string,
  network: string,
): `0x${string}` | null {
  const t = input.trim();
  if (ADDRESS_RE.test(t)) return t as `0x${string}`;
  // Tolerate users who paste an address without the 0x prefix.
  if (BARE_ADDRESS_RE.test(t)) return `0x${t}` as `0x${string}`;
  // Symbol lookup (case-insensitive).
  const map = TOKEN_BY_NETWORK[network];
  if (map) {
    const hit = map[t.toUpperCase()];
    if (hit) return hit;
  }
  return null;
}

type DexPair = {
  chainId?: string;
  baseToken?: { name?: string; symbol?: string };
  priceUsd?: string;
  priceChange?: { h1?: number; h24?: number };
  volume?: { h24?: number };
  liquidity?: { usd?: number };
  fdv?: number;
  url?: string;
};

async function fetchDexScreener(address: string): Promise<DexPair | null> {
  try {
    const r = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${address}`,
      { headers: { accept: "application/json" }, cache: "no-store" },
    );
    if (!r.ok) return null;
    const data = (await r.json()) as { pairs?: DexPair[] };
    const pairs = data.pairs ?? [];
    if (pairs.length === 0) return null;
    // Most-liquid pair wins
    return pairs.reduce((best, p) =>
      (p.liquidity?.usd ?? 0) > (best.liquidity?.usd ?? 0) ? p : best,
    );
  } catch {
    return null;
  }
}

const handler = safeHandler(
  "swap-signal",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = (await req.json()) as { token?: string; context?: string };
    const tokenInput = body.token?.trim() ?? "";
    const userContext = body.context?.trim() ?? "";

    if (!tokenInput) {
      return NextResponse.json(
        {
          error:
            "Enter a token name (e.g. USDC, UNI, WETH) or a full 0x address.",
        },
        { status: 400 },
      );
    }
    if (tokenInput.length > 80) {
      return NextResponse.json(
        { error: "Token input too long." },
        { status: 400 },
      );
    }
    if (userContext.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: `Context too long (max ${MAX_PROMPT_LENGTH} chars).` },
        { status: 400 },
      );
    }

    const network =
      req.headers.get("x-x402-network") ||
      req.headers.get("X-X402-Network") ||
      DEFAULT_NETWORK;
    const address = normalizeToken(tokenInput, network);

    if (!address) {
      const known = Object.keys(TOKEN_BY_NETWORK[network] ?? {})
        .slice(0, 6)
        .join(", ");
      return NextResponse.json(
        {
          error: `"${tokenInput}" isn't recognized on ${network}. Try a known symbol${
            known ? ` (${known})` : ""
          } or paste a full 0x address (42 chars).`,
        },
        { status: 400 },
      );
    }

    // Enrich with DexScreener — free, no auth. Gives the LLM real numbers
    // so the signal isn't a generic hallucination.
    const dex = await fetchDexScreener(address);
    const factsBlock = dex
      ? [
          dex.baseToken?.symbol
            ? `Symbol: ${dex.baseToken.symbol}${
                dex.baseToken.name ? ` (${dex.baseToken.name})` : ""
              }`
            : null,
          dex.priceUsd ? `Price (USD): $${dex.priceUsd}` : null,
          dex.priceChange?.h1 != null
            ? `1h change: ${dex.priceChange.h1.toFixed(2)}%`
            : null,
          dex.priceChange?.h24 != null
            ? `24h change: ${dex.priceChange.h24.toFixed(2)}%`
            : null,
          dex.volume?.h24 != null
            ? `24h volume: $${Math.round(dex.volume.h24).toLocaleString()}`
            : null,
          dex.liquidity?.usd != null
            ? `Liquidity: $${Math.round(dex.liquidity.usd).toLocaleString()}`
            : null,
          dex.fdv != null
            ? `FDV: $${Math.round(dex.fdv).toLocaleString()}`
            : null,
        ]
          .filter(Boolean)
          .join("\n")
      : "No DexScreener data available for this address.";

    const system =
      `You are a sober DeFi analyst writing a pre-swap signal for a Farcaster user. ` +
      `Output exactly 3 bullets:\n` +
      ` • Liquidity & price action (use the numbers given — be specific)\n` +
      ` • One concrete risk or red flag (low liquidity, sharp move, illiquid pair, no data, no on-chain history, etc.)\n` +
      ` • A neutral take on the user's stated intent\n` +
      `Never give a buy/sell recommendation. No "DYOR" or generic warnings. Just describe what you see.` +
      SAFETY_SUFFIX;

    const userPrompt = [
      `Network: ${network}`,
      `Address: ${address}`,
      "",
      "On-chain snapshot (DexScreener, most-liquid pair):",
      factsBlock,
      "",
      userContext
        ? `User intent: ${clampText(userContext)}`
        : "User intent: (none provided)",
    ].join("\n");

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

    if (!res.ok) throw new Error(`AI provider failed: ${res.status}`);
    const text = (await res.text()).trim();

    const chainSlug = network.includes("8453")
      ? "base"
      : network.includes("130")
        ? "unichain"
        : "base";

    return NextResponse.json({
      kind: "text",
      text,
      title: dex?.baseToken?.symbol
        ? `Swap Signal · ${dex.baseToken.symbol}`
        : "Swap Signal",
      sourceUrl:
        dex?.url ?? `https://dexscreener.com/${chainSlug}/${address}`,
    });
  },
);

export const POST = createMultiNetworkHandler(
  handler,
  "$0.05",
  "AI alpha on any token before you swap",
);
