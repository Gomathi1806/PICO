import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_NETWORK, IS_MAINNET, OPERATOR_ADDRESS } from "@/lib/x402-config";

export async function GET(req: NextRequest) {
  const id = process.env.CDP_API_KEY_ID || "missing";
  const secret = process.env.CDP_API_KEY_SECRET || "missing";
  
  const idStatus = id === "missing" ? "MISSING" : `Present (${id.slice(0, 20)}...)`;
  const secretStatus = secret === "missing" ? "MISSING" : `Present (${secret.length} chars, starts with ${secret.slice(0, 20)}...)`;
  const hasBeginHeader = secret.includes("BEGIN EC PRIVATE KEY");
  const hasEndHeader = secret.includes("END EC PRIVATE KEY");
  const hasNewlines = secret.includes("\n");
  const hasLiteralNewlines = secret.includes("\\n");

  // Test facilitator connectivity
  let facilitatorStatus = "not tested";
  try {
    const facilRes = await fetch("https://api.cdp.coinbase.com/platform/v2/x402/supported", {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    facilitatorStatus = `HTTP ${facilRes.status} (${facilRes.statusText})`;
  } catch (err: any) {
    facilitatorStatus = `Error: ${err.message}`;
  }

  // Also test old facilitator
  let oldFacilitatorStatus = "not tested";
  try {
    const oldRes = await fetch("https://x402.org/facilitator/supported-payment-kinds", {
      method: "GET",
    });
    oldFacilitatorStatus = `HTTP ${oldRes.status} (${oldRes.statusText})`;
  } catch (err: any) {
    oldFacilitatorStatus = `Error: ${err.message}`;
  }

  return NextResponse.json({
    network: DEFAULT_NETWORK,
    isMainnet: IS_MAINNET,
    operator: OPERATOR_ADDRESS,
    cdp: {
      id: idStatus,
      secret: secretStatus,
      hasBeginHeader,
      hasEndHeader,
      hasNewlines,
      hasLiteralNewlines,
    },
    facilitator: {
      cdp: facilitatorStatus,
      oldPublic: oldFacilitatorStatus,
    },
    env: {
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "not set",
      NEXT_PUBLIC_X402_NETWORK: process.env.NEXT_PUBLIC_X402_NETWORK || "not set",
      FIRECRAWL_API_KEY: process.env.FIRECRAWL_API_KEY ? "present" : "MISSING",
      NEYNAR_API_KEY: process.env.NEYNAR_API_KEY ? "present" : "MISSING",
    }
  });
}
