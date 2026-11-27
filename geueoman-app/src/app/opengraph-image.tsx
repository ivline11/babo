import { ImageResponse } from "next/og";
import { OG_SIZE, ogFont } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "그어만 | 그래서 어디서 만남?";

export default async function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#f6f5f8", padding: 80, fontFamily: "Pretendard", color: "#2a2732" }}>
        <div style={{ fontSize: 120, display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ width: 56, height: 56, borderRadius: 28, border: "10px solid #2a2732", background: "#fff", display: "flex" }} />
            <div style={{ width: 44, height: 12, background: "#2a2732", display: "flex" }} />
            <div style={{ width: 56, height: 56, borderRadius: 28, border: "10px solid #2a2732", background: "#ffd65c", display: "flex" }} />
          </div>
          그어만
        </div>
        <div style={{ fontSize: 52, marginTop: 12, display: "flex" }}>그래서 어디서 만남?</div>
        <div style={{ fontSize: 32, marginTop: 24, color: "#6b6676", display: "flex" }}>출발역만 넣으면 만날 곳이랑 코스까지 나와요</div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
