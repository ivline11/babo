import type { MetadataRoute } from "next";
import { hotspots } from "@/lib/data";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${site}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${site}/map`, changeFrequency: "daily", priority: 0.7 },
    ...hotspots.map((h) => ({ url: `${site}/place/${encodeURIComponent(h.id)}`, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
