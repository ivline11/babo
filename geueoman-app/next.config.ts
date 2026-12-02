import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Separate build folder for tests/verification so they never clobber a running `pnpm dev` (.next).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  outputFileTracingRoot: __dirname,
  // OG images read the bundled font from disk.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/**", "./assets/og/**", "./data/last-trains.json"] },
};

export default nextConfig;
