import { ImageResponse } from "next/og";
import { OG_SIZE, ogFont } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "그어만 — 우리 어디서 만나?";

export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#faf7f2", padding: 80, fontFamily: "Pretendard", color: "#1b1a19" }}>
        <div style={{ fontSize: 120, display: "flex" }}>
          그어만<span style={{ color: "#ff5a36" }}>.</span>
        </div>
        <div style={{ fontSize: 52, marginTop: 12, display: "flex" }}>우리 어디서 만나?</div>
        <div style={{ fontSize: 32, marginTop: 24, color: "#6f6a64", display: "flex" }}>출발역만 넣으면 만날 장소와 코스를 정해줘요</div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
