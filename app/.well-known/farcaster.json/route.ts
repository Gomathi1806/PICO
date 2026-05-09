import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

const APP_URL = getAppUrl();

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
      iconUrl: `${pico-silk.vercel.app}/icon.png`,
      homeUrl: pico-silk.vercel.app,
      imageUrl: `${pico-silk.vercel.app}/og.png`,
      buttonTitle: "Open pico",
      splashImageUrl: `${pico-silk.vercel.app}/splash.png`,
      splashBackgroundColor: "#0a0a0a",
      description: "Pennies of AI, settled inline over x402.",
      primaryCategory: "utility",
      tags: ["ai", "x402", "usdc", "payments", "micropayments"],
    },
    "accountAssociation": {
    "header": "eyJmaWQiOjkyNzgwNCwidHlwZSI6ImF1dGgiLCJrZXkiOiIweDhDRDBFYzJlY0Q4ZEIzYjdCRjE2NDg2NjcwZDA2QzhmYjk5NGFBMDYifQ",
    "payload": "eyJkb21haW4iOiIifQ",
    "signature": "W7fabkXUWSz1qmH7qj7A0kglqdeWqxxbzcIMO4Akc6smQYtJSEm1nX8yKn9mGP/vIHyw5CwaJcLwDIKPF6rcyBs="
  }
  });
}
