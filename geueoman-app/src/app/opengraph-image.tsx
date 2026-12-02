import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { OG_SIZE, ogFont } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "그어만 | 그래서 어디서 만남?";

/** Home link preview: name and tagline on the left, the real results screen on the right (bleeds off the bottom). */
export default async function Image() {
  const phone = await fs.readFile(path.join(process.cwd(), "assets/og/home-phone.jpg"));
  const phoneSrc = `data:image/jpeg;base64,${phone.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f6f5f8", fontFamily: "Pretendard", color: "#2a2732", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", paddingLeft: 80, width: 680, height: "100%" }}>
          <div style={{ fontSize: 112, display: "flex", alignItems: "center", gap: 26 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: 52, height: 52, borderRadius: 26, border: "10px solid #2a2732", background: "#fff", display: "flex" }} />
              <div style={{ width: 40, height: 12, background: "#2a2732", display: "flex" }} />
              <div style={{ width: 52, height: 52, borderRadius: 26, border: "10px solid #2a2732", background: "#ffd65c", display: "flex" }} />
            </div>
            그어만
          </div>
          <div style={{ fontSize: 50, marginTop: 14, display: "flex" }}>그래서 어디서 만남?</div>
          <div style={{ fontSize: 30, marginTop: 22, color: "#6b6676", display: "flex" }}>어디서 만날지, 가서 뭐 할지 한 번에</div>
        </div>
        <img src={phoneSrc} width={480} height={649} style={{ position: "absolute", right: 70, top: 56 }} alt="" />
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
