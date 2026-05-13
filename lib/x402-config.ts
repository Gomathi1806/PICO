import { facilitator as cdpFacilitator } from "@coinbase/x402";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";

// Fix literal newlines from Vercel UI copy-paste BEFORE the facilitator tries to use the secret
if (process.env.CDP_API_KEY_SECRET?.includes("\\n")) {
  process.env.CDP_API_KEY_SECRET = process.env.CDP_API_KEY_SECRET.replace(/\\n/g, "\n");
}

const NETWORK_ALIAS: Record<string, "eip155:8453" | "eip155:84532" | "eip155:130" | "eip155:1301"> = {
  // Base
  base: "eip155:8453",
  "eip155:8453": "eip155:8453",
  "base-sepolia": "eip155:84532",
  "eip155:84532": "eip155:84532",
  // Unichain
  unichain: "eip155:130",
  "eip155:130": "eip155:130",
  "unichain-sepolia": "eip155:1301",
  "eip155:1301": "eip155:1301",
};

export const DEFAULT_NETWORK = (NETWORK_ALIAS[(process.env.X402_NETWORK?.trim() || "base-sepolia").toLowerCase()] ?? "eip155:84532") as string;
export const IS_MAINNET = (process.env.X402_NETWORK?.trim().toLowerCase() === "base") || (process.env.X402_NETWORK?.trim().toLowerCase() === "unichain");

export const OPERATOR_ADDRESS = (process.env.OPERATOR_WALLET_ADDRESS?.trim() ||
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

const facilitatorClient = IS_MAINNET
  ? new HTTPFacilitatorClient(cdpFacilitator)
  : new HTTPFacilitatorClient({ url: "https://www.x402.org/facilitator" });

export const x402Server = new x402ResourceServer(facilitatorClient);

let initialized = false;

export async function ensureAllX402Ready() {
  if (initialized) return;

  if (IS_MAINNET) {
    const id = process.env.CDP_API_KEY_ID;
    const secret = process.env.CDP_API_KEY_SECRET;
    if (!id || !secret) {
      throw new Error("Missing CDP_API_KEY_ID/SECRET for mainnet. Configure in Vercel.");
    }
  }

  const networks = IS_MAINNET ? ["eip155:8453", "eip155:130"] : ["eip155:84532", "eip155:1301"];
  
  for (const net of networks) {
    try {
      console.log(`[pico] Registering & initializing network: ${net}...`);
      x402Server.register(net as any, new ExactEvmScheme());
    } catch (error: any) {
      console.error(`[pico] Failed to register ${net}:`, error);
    }
  }
  
  try {
    await x402Server.initialize();
    initialized = true;
    console.log(`[pico] x402 success for all configured networks`);
  } catch (error: any) {
    console.error(`[pico] x402 initialization failed:`, error);
  }
}

// A helper wrapper that dynamically constructs the RouteConfig for all active networks
// and ensures the server is initialized before handling the request.
export function createMultiNetworkHandler<T = unknown>(
  handler: (req: NextRequest) => Promise<NextResponse<T>>,
  price: string,
  description: string
) {
  return async function POST(req: NextRequest) {
    await ensureAllX402Ready();

    const networks = IS_MAINNET ? ["eip155:8453", "eip155:130"] : ["eip155:84532", "eip155:1301"];
    const accepts = networks.map(net => ({
      scheme: "exact" as const,
      price,
      network: net as any,
      payTo: OPERATOR_ADDRESS,
    }));

    const wrapped = withX402(handler, {
      accepts,
      description
    }, x402Server, undefined, undefined, false);

    return wrapped(req);
  }
}
