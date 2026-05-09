import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

const APP_URL = getAppUrl();

/**
 * Reads the signed proof of domain ownership from env vars and returns it as
 * the accountAssociation block. Generate the three values once at:
 *   https://farcaster.xyz/~/developers/mini-apps/manifest
 * (or in Warpcast: Settings → Developer → Mini Apps → Domains)
 *
 * The tool will sign a payload binding your FID to this domain and give you
 * three JWT-style strings. Drop them into Vercel as:
 *   FARCASTER_HEADER, FARCASTER_PAYLOAD, FARCASTER_SIGNATURE
 *
 * If any of the three are missing, the manifest is served without the
 * accountAssociation block — fine for dev / embed previews, but Farcaster
 * won't list the Mini App in discovery without it.
 */
function getAccountAssociation() {
  const header = process.env.FARCASTER_HEADER?.trim();
  const payload = process.env.FARCASTER_PAYLOAD?.trim();
  const signature = process.env.FARCASTER_SIGNATURE?.trim();
  if (!header || !payload || !signature) return undefined;
  return { header, payload, signature };
}

export async function GET() {
  const accountAssociation = getAccountAssociation();

  const miniapp = {
    version: "1",
    // Identity
    name: "pico",
    subtitle: "Pay-per-use AI",
    description:
      "Pennies of AI for Farcaster — image gen, scrape, ask, summarize. Each call is a few cents of USDC, settled inline over the x402 protocol.",
    tagline: "Pennies of AI, settled inline.",

    // Discovery
    primaryCategory: "utility",
    tags: ["ai", "x402", "usdc", "payments", "micropayments"],

    // Visual identity
    iconUrl: `${APP_URL}/icon.png`,
    imageUrl: `${APP_URL}/og.png`,
    heroImageUrl: `${APP_URL}/hero.png`,
    splashImageUrl: `${APP_URL}/splash.png`,
    splashBackgroundColor: "#0a0a0a",
    screenshotUrls: [`${APP_URL}/screenshot.png`],

    // Open Graph (when the Mini App URL is shared elsewhere)
    ogTitle: "pico — pennies of AI, settled inline",
    ogDescription:
      "Pay-per-use AI for Farcaster: image, scrape, ask, summarize. A few cents of USDC per call over x402.",
    ogImageUrl: `${APP_URL}/og.png`,

    // Behavior
    homeUrl: APP_URL,
    buttonTitle: "Open pico",
    castShareUrl: APP_URL,
    webhookUrl: `${APP_URL}/api/webhook`,
  };

  return NextResponse.json({
    ...(accountAssociation ? { accountAssociation } : {}),
    miniapp,
    // Some clients still read the older `frame` key — keep it in sync.
    frame: miniapp,
  });
}
