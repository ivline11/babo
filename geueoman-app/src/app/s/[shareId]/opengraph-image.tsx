import { ImageResponse } from "next/og";
import { getShare } from "@/services/share";
import { stationColor } from "@/lib/lines";
import { OG_SIZE, ogFont } from "@/lib/og";
import { shownMinutes } from "@/engine/minutes";
import { RouteCard } from "@/lib/ogRouteCard";
import { originLabel } from "@/lib/origin";
export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "우리 여기서 볼까?";

export default async function Image({ params }: { params: Promise<{ shareId: string }> }) {
  const s = await getShare((await params).shareId);
  const fonts = [{ name: "Pretendard", data: await ogFont(), weight: 700 as const, style: "normal" as const }];
  if (s && s.items.length === 1 && s.items[0].stops.length > 0 && !s.viaDart) return new ImageResponse(<RouteCard item={s.items[0]} />, { ...OG_SIZE, fonts });
  const items = s?.items.slice(0, 3) ?? [];
  const max = Math.max(60, ...items.flatMap((i) => i.travel.map((t) => t.minutes)));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f6f5f8", padding: "56px 64px", fontFamily: "Pretendard", color: "#2a2732" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 56, fontWeight: 800 }}>우리 여기서 볼까?</div>
          <div style={{ fontSize: 34, fontWeight: 800, display: "flex" }}>
  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 18, height: 18, borderRadius: 9, border: "4px solid #2a2732", background: "#fff", display: "flex" }} />
            <div style={{ width: 20, height: 5, background: "#2a2732", marginLeft: -12, marginRight: -12, display: "flex" }} />
            <div style={{ width: 18, height: 18, borderRadius: 9, border: "4px solid #2a2732", background: "#ffd65c", display: "flex" }} />
            <span style={{ marginLeft: 6 }}>그어만</span>
          </div>
          </div>
        </div>
        <div style={{ fontSize: 28, color: "#6b6676", marginTop: 8, display: "flex" }}>{s ? (s.query.s.length ? `${s.query.s.map(originLabel).join(" · ")} 출발` : `${s.items[0]?.label ?? ""}에서 이렇게 놀자`) : ""}</div>
        <div style={{ display: "flex", gap: 24, marginTop: 40, flex: 1 }}>
          {items.map((it, i) => (
            <div key={it.hotspotId} style={{ flex: 1, display: "flex", flexDirection: "column", background: "#fff", borderRadius: 28, padding: 28, border: "2px solid #e2dfe8" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 52, height: 52, borderRadius: 16, background: "#2a2732", color: "#fff", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>
                <div style={{ fontSize: 38, fontWeight: 800, display: "flex" }}>{it.label}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 26 }}>
                {it.travel.slice(0, 4).map((t, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 22 }}>
                    <div style={{ width: 84, color: "#6b6676", display: "flex" }}>{t.originLabel.slice(0, 5)}</div>
                    <div style={{ flex: 1, height: 14, background: "#e8eaee", borderRadius: 7, display: "flex" }}>
                      <div style={{ width: `${Math.max(8, (t.minutes / max) * 100)}%`, background: stationColor(t.originLabel), borderRadius: 7 }} />
                    </div>
                    <div style={{ width: 64, textAlign: "right", display: "flex", justifyContent: "flex-end" }}>{shownMinutes(t.minutes)}분</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: "auto", fontSize: 22, color: "#6b6676", display: "flex" }}>{`${it.district} · ${it.station}역`}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
}
