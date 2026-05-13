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

export const NETWORK = Array.from(new Set(Object.values(NETWORK_ALIAS)));
export const IS_MAINNET = (process.env.X402_NETWORK?.trim().toLowerCase() === "base") || (process.env.X402_NETWORK?.trim().toLowerCase() === "unichain");
export const IS_UNICHAIN = (process.env.X402_NETWORK?.trim().toLowerCase().includes("unichain"));
export const IS_BASE = (process.env.X402_NETWORK?.trim().toLowerCase().includes("base"));

export const OPERATOR_ADDRESS = (process.env.OPERATOR_WALLET_ADDRESS?.trim() ||
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

/**
 * Pick the right facilitator for the network:
 * - Base mainnet (eip155:8453)       → Coinbase CDP
 * - Unichain mainnet (eip155:130)    → Coinbase CDP (same CDP supports Unichain)
 * - testnets                         → public facilitator at www.x402.org/facilitator
 *
 * IMPORTANT: The non-www URL (x402.org/facilitator) returns a 308 redirect to
 * www.x402.org/facilitator, which HTTPFacilitatorClient does NOT follow.
 * Always use the "www" variant for the public facilitator.
 */
const facilitatorClient = IS_MAINNET
  ? new HTTPFacilitatorClient(cdpFacilitator)
  : new HTTPFacilitatorClient({ url: "https://www.x402.org/facilitator" });

console.log(`[pico] Networks: ${NETWORK.join(", ")}, IS_MAINNET: ${IS_MAINNET}, IS_UNICHAIN: ${IS_UNICHAIN}`);
console.log(`[pico] Facilitator: ${IS_MAINNET ? "CDP (api.cdp.coinbase.com)" : "Public (www.x402.org/facilitator)"}`);

/**
 * Shared x402 resource server.
 * withX402 calls initialize() on the first request (syncFacilitatorOnStart
 * defaults to true) — this fetches supported payment kinds from the facilitator.
 */
export const x402Server = new x402ResourceServer(facilitatorClient);
for (const alias of Object.values(NETWORK_ALIAS)) {
  x402Server.register(alias, new ExactEvmScheme());
}

/** 
 * Ensures the x402 server is initialized and throws a clear error
 * if CDP credentials are required but missing or invalid.
 */
let isInitialized = false;

export async function ensureX402Ready() {
  if (IS_MAINNET) {
    const id = process.env.CDP_API_KEY_ID;
    let secret = process.env.CDP_API_KEY_SECRET;
    
    if (!id || !secret) {
      throw new Error("Missing CDP_API_KEY_ID or CDP_API_KEY_SECRET for Base mainnet. Please configure these in Vercel.");
    }
    
    if (!secret) {
      throw new Error("CDP_API_KEY_SECRET is invalid or missing.");
    }

    if (!process.env.OPERATOR_WALLET_ADDRESS || process.env.OPERATOR_WALLET_ADDRESS.startsWith("0x00000000")) {
      throw new Error("OPERATOR_WALLET_ADDRESS is missing or invalid. On Base mainnet, you must provide a real wallet address to receive USDC payments.");
    }
  }

  if (!isInitialized) {
    try {
      console.log(`[pico] Initializing x402Server for network: ${NETWORK}...`);
      await x402Server.initialize();
      isInitialized = true;
      console.log("[pico] x402Server initialization successful.");
    } catch (error: any) {
      console.error("[pico] Failed to initialize x402Server:", error);
      // Construct a very detailed error message for the user
      const detail = error.message || JSON.stringify(error);
      throw new Error(`Facilitator initialization failed: ${detail}. Check your CDP_API_KEY_ID and SECRET in Vercel.`);
    }
  }
}

