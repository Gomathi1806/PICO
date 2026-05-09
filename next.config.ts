import type { NextConfig } from "next";

/**
 * Optional: redirect /.well-known/farcaster.json to a Farcaster hosted
 * manifest URL. Set FARCASTER_HOSTED_MANIFEST_URL on Vercel to enable.
 * When unset, the local route handler at app/.well-known/farcaster.json/
 * serves the manifest directly (default for now — Farcaster's hosted
 * manifest service was returning "not found" for our UUID).
 */
const FARCASTER_HOSTED_MANIFEST_URL =
  process.env.FARCASTER_HOSTED_MANIFEST_URL?.trim();

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    if (!FARCASTER_HOSTED_MANIFEST_URL) return [];
    return [
      {
        source: "/.well-known/farcaster.json",
        destination: FARCASTER_HOSTED_MANIFEST_URL,
        permanent: false, // 307
      },
    ];
  },
};

export default nextConfig;
