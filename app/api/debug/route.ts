import { NextRequest, NextResponse } from "next/server";
import { IS_MAINNET, DEFAULT_NETWORK, OPERATOR_ADDRESS } from "@/lib/x402-config";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    network: DEFAULT_NETWORK,
    isMainnet: IS_MAINNET,
    operator: OPERATOR_ADDRESS,
    cdp: {
      id: process.env.CDP_API_KEY_ID ? "configured" : "missing",
      secret: process.env.CDP_API_KEY_SECRET ? "configured" : "missing",
    },
    firecrawl: process.env.FIRECRAWL_API_KEY ? "configured" : "missing",
    neynar: process.env.NEYNAR_API_KEY ? "configured" : "missing"
  });
}
