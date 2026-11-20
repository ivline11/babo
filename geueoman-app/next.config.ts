import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // OG images read the bundled font from disk.
  outputFileTracingIncludes: { "/s/[shareId]/opengraph-image": ["./assets/fonts/**"], "/opengraph-image": ["./assets/fonts/**"] },
};

export default nextConfig;
