import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin Turbopack's workspace root to this project so it doesn't walk up the
  // tree and pick up an unrelated lockfile in a parent directory.
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
