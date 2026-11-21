import "server-only";
import { ImageResponse } from "next/og";
import { ogFont } from "./og";

/** App icon: coral square with "그" and a line through it (그어 = draw a line). */
export async function brandIcon(size: number, padding = 0) {
  const inner = size - padding * 2;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#17191d" }}>
        <div style={{ width: inner, height: inner, display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
          <div style={{ fontSize: inner * 0.62, color: "#fff", fontFamily: "Pretendard", display: "flex", marginTop: -inner * 0.04 }}>그</div>
          <div style={{ position: "absolute", left: inner * 0.14, right: inner * 0.14, bottom: inner * 0.2, height: Math.max(2, inner * 0.07), background: "#ffcc00", borderRadius: inner * 0.04 }} />
        </div>
      </div>
    ),
    { width: size, height: size, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
