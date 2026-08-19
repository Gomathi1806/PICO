[![Listed on x402-list](https://x402-list.com/badge/pico.svg)](https://x402-list.com/services/pico?utm_source=badge&utm_medium=referral&utm_campaign=embed)

# pico — pennies of AI, settled inline

A Farcaster Mini App that runs AI tools and charges a few cents of USDC per
call over the [x402](https://x402.org) protocol. Distribution is via casts:
every output gets posted back as a cast, branded `made with pico`.
Users pick a tool (image gen, scrape, ask, summarize thread), pay a few cents
of USDC via the [x402](https://x402.org) protocol, and post the result back as
a cast — without leaving the app.

The Mini App is a thin **distribution layer** on top of upstream APIs
(fal.ai, Firecrawl, Anthropic via the Vercel AI Gateway, Neynar). It collects
USDC from users via x402, calls the upstream, and returns the result. The
operator's take rate is the difference between what the user pays and the
upstream cost.

## Stack

- Next.js 16 App Router + TypeScript + Tailwind v4
- [`x402-next`](https://www.npmjs.com/package/x402-next) `withX402` route wrappers for paywalled API routes
- [`x402-fetch`](https://www.npmjs.com/package/x402-fetch) on the client to handle the 402 → sign → retry loop
- [`@coinbase/x402`](https://www.npmjs.com/package/@coinbase/x402) facilitator (gas-sponsored USDC on Base mainnet)
- [`@farcaster/miniapp-sdk`](https://www.npmjs.com/package/@farcaster/miniapp-sdk) for wallet + cast composer
- [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) (`anthropic/claude-haiku-4.5`) for text tools
- shadcn/ui for the UI

## Tools

| Tool | Endpoint | Price | Upstream |
|---|---|---|---|
| Image | `POST /api/tools/image` | $0.10 | fal.ai (FLUX Schnell) |
| Scrape | `POST /api/tools/scrape` | $0.05 | Firecrawl + AI Gateway |
| Ask AI | `POST /api/tools/ask` | $0.05 | AI Gateway |
| Summarize Thread | `POST /api/tools/summarize-thread` | $0.05 | Neynar + AI Gateway |

## Local development

```bash
pnpm install
cp .env.example .env.local
# Fill in keys (see "Required environment" below), then:
pnpm dev
```

Open http://localhost:3000 — the launcher renders, but x402 payments will
fail until you open it inside a Farcaster client (or wire up a different
wallet for testing). For local testing, you can target `base-sepolia` with a
funded test wallet.

### Required environment

The app needs these keys (see `.env.example`):

| Key | Purpose | Required |
|---|---|---|
| `OPERATOR_WALLET_ADDRESS` | Receives x402 payments | Yes |
| `X402_NETWORK` | `base` (prod) or `base-sepolia` (test) | Yes |
| `NEXT_PUBLIC_X402_NETWORK` | Same value, exposed to client | Yes |
| `NEXT_PUBLIC_APP_URL` | Public URL (used in the Farcaster manifest) | Yes |
| `CDP_API_KEY_ID` / `CDP_API_KEY_SECRET` | Coinbase facilitator (mainnet) | Mainnet only |
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway | Off-Vercel only — Vercel deploys auto-inject `VERCEL_OIDC_TOKEN` |
| `FAL_KEY` | Image gen | For `/api/tools/image` |
| `FIRECRAWL_API_KEY` | Web scrape | For `/api/tools/scrape` |
| `NEYNAR_API_KEY` | Cast lookup | For `/api/tools/summarize-thread` |

## Deploy to Vercel

```bash
# 1) Link the repo to a Vercel project
vercel link

# 2) Set the network and operator wallet (per environment)
echo "base" | vercel env add X402_NETWORK production
echo "base" | vercel env add NEXT_PUBLIC_X402_NETWORK production
echo "0xYourOperatorAddress" | vercel env add OPERATOR_WALLET_ADDRESS production

# 3) Add the rest from your local .env.local — repeat per key
vercel env add CDP_API_KEY_ID production
vercel env add CDP_API_KEY_SECRET production
vercel env add FAL_KEY production
vercel env add FIRECRAWL_API_KEY production
vercel env add NEYNAR_API_KEY production
# AI_GATEWAY_API_KEY is optional on Vercel (OIDC handles it).

# 4) Set the public app URL after the first deploy
echo "https://your-app.vercel.app" | vercel env add NEXT_PUBLIC_APP_URL production

# 5) Deploy
vercel --prod
```

## Register the Mini App with Farcaster

After deployment:

1. Open `https://your-app.vercel.app/.well-known/farcaster.json` and confirm the manifest renders.
2. Generate an `accountAssociation` block (signed proof of domain ownership) using the tooling at <https://miniapps.farcaster.xyz/docs>. Paste it into `app/.well-known/farcaster.json/route.ts`.
3. Submit the Mini App via the Farcaster developer tools so it appears in the launcher.
4. Drop assets into `public/`: `icon.png`, `og.png`, `splash.png`.

## How payments flow

```
Farcaster user                  Mini App (this app)             Upstream API
──────────────                  ────────────────────             ────────────
1. POST /api/tools/image
   (no payment)
                          ──>   2. withX402: 402 Required
                                   { price: $0.10, payTo: OP }
3. x402-fetch signs USDC
   payment header (viem +
   Farcaster wallet)
4. POST /api/tools/image with
   X-PAYMENT header
                          ──>   5. Verify via CDP facilitator
                                6. Run handler → fal.ai     ──>  fal.run/...
                                                            <──  image URL
                                7. Settle on-chain (CDP
                                   sponsors gas on Base)
                                8. Return { url, prompt }
                          <──   9. 200 OK with image
10. Render result, "Cast it"
    opens Warpcast composer
    pre-filled with the image
```

`withX402` settles only on `status < 400`, so failed upstream calls don't
charge the user.

## Take rate

Set `price` in each route to (cost + your margin). For the v1 numbers:

| Tool | User pays | Upstream cost (est.) | Margin |
|---|---|---|---|
| Image | $0.10 | ~$0.003 | ~$0.097 |
| Scrape | $0.05 | ~$0.005 (Firecrawl) + ~$0.002 (AI) | ~$0.043 |
| Ask AI | $0.05 | ~$0.001 | ~$0.049 |
| Summarize Thread | $0.05 | ~$0.001 (Neynar) + ~$0.002 (AI) | ~$0.047 |

Monitor real costs after launch and adjust prices in `lib/tools.ts` and the
matching route file.

## What's not in v1

Things to consider next, in rough priority order:

- **Refunds / disputes** — x402's `exact` scheme doesn't support refunds
  natively. If the upstream succeeds but the user reports the result is bad,
  you'd need to reimburse out of band.
- **Tool catalog as data** — adding a 5th tool today still means a new route
  file. Worth migrating to a config-driven approach once the surface stabilizes.
- **Observability** — add structured logging on each `/api/tools/*` (latency,
  upstream cost, paid amount) to surface unit-economics drift.
- **Mainnet `accountAssociation`** — required for Farcaster listing.
- **Migrate to x402 v2 (`@x402/next`)** — `x402-next` v1 is in security-only
  maintenance per the README; v2 is the supported track.

## License

MIT
