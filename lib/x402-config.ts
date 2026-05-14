import { facilitator as cdpFacilitator } from "@coinbase/x402";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";

// Clean up env vars immediately to handle any leading/trailing whitespace or escaped literal newlines
const keyId = process.env.CDP_API_KEY_ID || process.env.cdp_api_key_id;
if (keyId) {
  process.env.CDP_API_KEY_ID = keyId.trim();
}
const keySecret = process.env.CDP_API_KEY_SECRET || process.env.cdp_api_key_secret;
if (keySecret) {
  process.env.CDP_API_KEY_SECRET = keySecret.trim().replace(/\\n/g, "\n");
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

// Provide an array of facilitator clients so that both CDP and x402.org networks can be supported and queried
const facilitatorClients = [
  new HTTPFacilitatorClient(cdpFacilitator),
  new HTTPFacilitatorClient({ url: "https://www.x402.org/facilitator" })
];

export const x402Server = new x402ResourceServer(facilitatorClients);

let initialized = false;

export async function ensureAllX402Ready() {
  if (initialized) return;

  // Sync env vars again just in case dynamic evaluation populated them later
  const currentKeyId = process.env.CDP_API_KEY_ID || process.env.cdp_api_key_id;
  if (currentKeyId) {
    process.env.CDP_API_KEY_ID = currentKeyId.trim();
  }
  const currentKeySecret = process.env.CDP_API_KEY_SECRET || process.env.cdp_api_key_secret;
  if (currentKeySecret) {
    process.env.CDP_API_KEY_SECRET = currentKeySecret.trim().replace(/\\n/g, "\n");
  }

  // Register the exact scheme for all active networks to avoid missing_scheme errors
  const networks = ["eip155:8453", "eip155:84532", "eip155:130", "eip155:1301"];
  
  for (const net of networks) {
    try {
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

// A helper wrapper that dynamically constructs the RouteConfig for the requested network
// and ensures the server is initialized before handling the request.
export function createMultiNetworkHandler<T = unknown>(
  handler: (req: NextRequest) => Promise<NextResponse<T>>,
  price: string,
  description: string
) {
  return async function POST(req: NextRequest) {
    try {
      await ensureAllX402Ready();

      // Dynamically identify exactly which network the client is requesting for this specific interaction
      const requestedNet = req.headers.get("x-x402-network") || req.headers.get("X-X402-Network") || DEFAULT_NETWORK;
      const targetNetwork = (NETWORK_ALIAS[requestedNet.trim().toLowerCase()] ?? DEFAULT_NETWORK) as any;

      // Check if the server actually initialized and supports this network
      // This prevents the uncatchable "Facilitator does not support..." error from withX402
      if (!x402Server.hasRegisteredScheme(targetNetwork, "exact")) {
        return NextResponse.json({ 
          error: `Network ${targetNetwork} not registered. Check server configuration.` 
        }, { status: 500 });
      }

      const supportedKind = x402Server.getSupportedKind(2, targetNetwork, "exact");
      if (!supportedKind) {
        return NextResponse.json({ 
          error: `Facilitator initialization failed for ${targetNetwork}. Check CDP credentials and network connectivity.` 
        }, { status: 500 });
      }

      // By passing only the requested target network in the accepts configuration, we ensure that
      // route validation only verifies the active network option, avoiding crashes when another option is unsupported.
      const accepts = [{
        scheme: "exact" as const,
        price,
        network: targetNetwork,
        payTo: OPERATOR_ADDRESS,
      }];

      const wrapped = withX402(handler, {
        accepts,
        description
      }, x402Server, undefined, undefined, false);

      return await wrapped(req);
    } catch (error: any) {
      console.error("[pico] createMultiNetworkHandler failed:", error);
      return NextResponse.json({ 
        error: `Internal Server Error: ${error.message || "Unknown error"}` 
      }, { status: 500 });
    }
  }
}
