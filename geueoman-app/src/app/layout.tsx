import type { Metadata, Viewport } from "next";
import "./globals.css";

const FONT_CSS = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
const FONT_LOADER = `(function(){var l=document.createElement("link");l.rel="stylesheet";l.crossOrigin="anonymous";l.href="${FONT_CSS}";document.head.appendChild(l)})()`;
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "그어만 — 우리 어디서 만나?", template: "%s · 그어만" },
  description: "출발역만 넣으면 만날 장소와 코스를 정해줘요.",
  openGraph: { title: "그어만 — 우리 어디서 만나?", description: "출발역만 넣으면 만날 장소와 코스를 정해줘요.", locale: "ko_KR", type: "website" },
  appleWebApp: { capable: true, title: "그어만", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f1f2f4",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        {/* Load the web font without blocking first paint; system Korean font shows until it arrives. */}
        <script dangerouslySetInnerHTML={{ __html: FONT_LOADER }} />
        <noscript>
          <link rel="stylesheet" href={FONT_CSS} />
        </noscript>
      </head>
      <body className="min-h-dvh antialiased">
        <div className="mx-auto min-h-dvh w-full max-w-md bg-background">{children}</div>
      </body>
    </html>
  );
}
