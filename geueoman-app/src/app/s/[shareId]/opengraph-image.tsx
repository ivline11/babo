import { ImageResponse } from "next/og";
import { getShare } from "@/services/share";
import { originColor, OG_SIZE, ogFont } from "@/lib/og";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "우리 여기서 만나요?";

export default async function Image({ params }: { params: Promise<{ shareId: string }> }) {
  const s = await getShare((await params).shareId);
  const items = s?.items.slice(0, 3) ?? [];
  const max = Math.max(60, ...items.flatMap((i) => i.travel.map((t) => t.minutes)));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#faf7f2", padding: "56px 64px", fontFamily: "Pretendard", color: "#1b1a19" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 56, fontWeight: 800 }}>우리 여기서 만나요?</div>
          <div style={{ fontSize: 34, fontWeight: 800, display: "flex" }}>
            그어만<span style={{ color: "#ff5a36" }}>.</span>
          </div>
        </div>
        <div style={{ fontSize: 28, color: "#6f6a64", marginTop: 8, display: "flex" }}>{s ? `${s.query.s.join(" · ")} 출발` : ""}</div>
        <div style={{ display: "flex", gap: 24, marginTop: 40, flex: 1 }}>
          {items.map((it, i) => (
            <div key={it.hotspotId} style={{ flex: 1, display: "flex", flexDirection: "column", background: "#fff", borderRadius: 28, padding: 28, border: "2px solid #e7e0d7" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 52, height: 52, borderRadius: 16, background: "#1b1a19", color: "#fff", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>
                <div style={{ fontSize: 38, fontWeight: 800, display: "flex" }}>{it.label}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 26 }}>
                {it.travel.slice(0, 4).map((t, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22 }}>
                    <div style={{ width: 84, color: "#6f6a64", display: "flex" }}>{t.originLabel.slice(0, 5)}</div>
                    <div style={{ flex: 1, height: 14, background: "#f1ece5", borderRadius: 7, display: "flex" }}>
                      <div style={{ width: `${Math.max(8, (t.minutes / max) * 100)}%`, background: originColor(j), borderRadius: 7 }} />
                    </div>
                    <div style={{ width: 64, textAlign: "right", display: "flex", justifyContent: "flex-end" }}>{t.minutes}분</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: "auto", fontSize: 22, color: "#6f6a64", display: "flex" }}>{`${it.district} · ${it.station}역`}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
