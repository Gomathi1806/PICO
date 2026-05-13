import { facilitator as cdpFacilitator } from "@coinbase/x402";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";

// Fix literal newlines from Vercel UI copy-paste BEFORE the facilitator tries to use the secret
if (process.env.CDP_API_KEY_SECRET?.includes("\\n")) {
  process.env.CDP_API_KEY_SECRET = process.env.CDP_API_KEY_SECRET.replace(/\\n/g, "\n");
}

/**
 * v2 protocol uses CAIP-2 network identifiers, not v1's "base" / "base-sepolia".
 * We accept either form in env vars and normalize here.
 *
 * Supported networks:
 *   base            → eip155:8453  (Base mainnet)
 *   base-sepolia    → eip155:84532 (Base testnet)
 *   unichain        → eip155:130   (Unichain mainnet)
 *   unichain-sepolia→ eip155:1301  (Unichain testnet)
 */
const NETWORK_ALIAS: Record<
  string,
  "eip155:8453" | "eip155:84532" | "eip155:130" | "eip155:1301"
> = {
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

let initializedNetworks = new Set<string>();

export async function ensureX402Ready(network: string = DEFAULT_NETWORK) {
  if (IS_MAINNET) {
    const id = process.env.CDP_API_KEY_ID;
    const secret = process.env.CDP_API_KEY_SECRET;
    if (!id || !secret) {
      throw new Error("Missing CDP_API_KEY_ID/SECRET for mainnet. Configure in Vercel.");
    }
  }

  if (!initializedNetworks.has(network)) {
    try {
      console.log(`[pico] Registering & initializing network: ${network}...`);
      x402Server.register(network as any, new ExactEvmScheme());
      await x402Server.initialize();
      initializedNetworks.add(network);
      console.log(`[pico] x402 success for ${network}`);
    } catch (error: any) {
      console.error(`[pico] x402 failed for ${network}:`, error);
      throw new Error(`Facilitator init failed for ${network}: ${error.message}`);
    }
  }
}

