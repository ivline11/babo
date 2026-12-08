/** Public site URL. Tolerates a value without scheme ("babo-six.vercel.app") or a trailing slash. */
export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (!raw) return "http://localhost:3000";
  const withScheme = /^https?:\/\//.test(raw) ? raw : `${raw.startsWith("localhost") ? "http" : "https"}://${raw}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return "http://localhost:3000";
  }
}

/** The service's own Instagram account, e.g. "https://www.instagram.com/name". Empty = no Instagram button in the header. */
export const INSTAGRAM_URL: string = "https://www.instagram.com/geueoman";
