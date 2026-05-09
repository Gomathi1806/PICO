import type { NextConfig } from "next";

/**
 * Farcaster's hosted manifest URL. Generated once via the developer dashboard
 * (https://farcaster.xyz/~/developers/mini-apps/manifest) — Farcaster keeps
 * the manifest content + accountAssociation signature in sync for us. Paste
 * the URL here; everything else flows from the dashboard.
 *
 * Override per-environment via FARCASTER_HOSTED_MANIFEST_URL if needed.
 */
const FARCASTER_HOSTED_MANIFEST_URL =
  process.env.FARCASTER_HOSTED_MANIFEST_URL ??
  "https://api.farcaster.xyz/miniapps/hosted-manifest/019e0c17-1803-9d42-ce54-be6672647eb1";

const nextConfig: NextConfig = {
  // Pin Turbopack's workspace root to this project so it doesn't walk up the
  // tree and pick up an unrelated lockfile in a parent directory.
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    return [
      {
        // Farcaster clients fetch this path to discover the Mini App. The
        // hosted manifest delivers the same JSON, but Farcaster maintains the
        // accountAssociation block + handles re-signing on FID/wallet changes.
        source: "/.well-known/farcaster.json",
        destination: FARCASTER_HOSTED_MANIFEST_URL,
        permanent: false, // 307 — Farcaster spec requires temporary
      },
    ];
  },
};

export default nextConfig;
