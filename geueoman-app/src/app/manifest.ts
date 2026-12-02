import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "그어만 | 그래서 어디서 만남?",
    short_name: "그어만",
    description: "어디서 만날지, 가서 뭐 할지 한 번에",
    start_url: "/?from=pwa",
    display: "standalone",
    background_color: "#f6f5f8",
    theme_color: "#f6f5f8",
    lang: "ko",
    icons: [
      { src: "/icon-192", sizes: "192x192", type: "image/png" },
      { src: "/icon-512", sizes: "512x512", type: "image/png" },
      { src: "/icon-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
