import { NextResponse } from "next/server";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export async function GET() {
  return NextResponse.json({
    // accountAssociation is required for production. Generate it via the
    // Farcaster Mini App tooling at https://miniapps.farcaster.xyz/docs after
    // your domain is live, then paste the signed payload here.
    // accountAssociation: {
    //   header: "...",
    //   payload: "...",
    //   signature: "...",
    // },
    miniapp: {
      version: "1",
      name: "pico",
      iconUrl: `${APP_URL}/icon.png`,
      homeUrl: APP_URL,
      imageUrl: `${APP_URL}/og.png`,
      buttonTitle: "Open pico",
      splashImageUrl: `${APP_URL}/splash.png`,
      splashBackgroundColor: "#0a0a0a",
      description: "Pennies of AI, settled inline over x402.",
      primaryCategory: "utility",
      tags: ["ai", "x402", "usdc", "payments", "micropayments"],
    },
  });
}
