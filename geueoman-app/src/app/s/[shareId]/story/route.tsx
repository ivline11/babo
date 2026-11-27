import { ImageResponse } from "next/og";
import { getShare } from "@/services/share";
import { stationColor } from "@/lib/lines";
import { ogFont } from "@/lib/og";
import { shownMinutes } from "@/engine/minutes";
import { originLabel } from "@/lib/origin";

export const runtime = "nodejs";

/** 9:16 story image (1080×1920) for Instagram stories. `?dl=1` forces download. */
export async function GET(req: Request, { params }: { params: Promise<{ shareId: string }> }) {
  const s = await getShare((await params).shareId);
  if (!s) return new Response("Not found", { status: 404 });
  const items = s.items.slice(0, 3);
  const max = Math.max(60, ...items.flatMap((i) => i.travel.map((t) => t.minutes)));
  const img = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f6f5f8", padding: "140px 90px", fontFamily: "Pretendard", color: "#2a2732" }}>
        <div style={{ fontSize: 40, color: "#2a2732", display: "flex" }}>{s.viaDart ? "🎯 다트로 뽑았어요" : "그어만 추천"}</div>
        <div style={{ fontSize: 96, marginTop: 16, lineHeight: 1.1, display: "flex" }}>우리 여기서 볼까?</div>
        <div style={{ fontSize: 40, marginTop: 24, color: "#6b6676", display: "flex" }}>{s.query.s.length ? `${s.query.s.map(originLabel).join(" · ")} 출발` : `${s.items[0]?.label ?? ""}에서 이렇게 놀자`}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 36, marginTop: 80 }}>
          {items.map((it, i) => (
            <div key={it.hotspotId} style={{ display: "flex", flexDirection: "column", background: "#fff", borderRadius: 44, padding: 48, border: "3px solid #e2dfe8" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                <div style={{ width: 84, height: 84, borderRadius: 24, background: "#2a2732", color: "#fff", fontSize: 48, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <div style={{ fontSize: 64, display: "flex" }}>{it.label}</div>
                  <div style={{ fontSize: 32, color: "#6b6676", display: "flex" }}>{`${it.district} · ${it.station}역`}</div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 36 }}>
                {it.travel.slice(0, 4).map((t, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34 }}>
                    <div style={{ width: 150, color: "#6b6676", display: "flex" }}>{t.originLabel.slice(0, 6)}</div>
                    <div style={{ flex: 1, height: 22, background: "#e8eaee", borderRadius: 11, display: "flex" }}>
                      <div style={{ width: `${Math.max(8, (t.minutes / max) * 100)}%`, background: stationColor(t.originLabel), borderRadius: 11 }} />
                    </div>
                    <div style={{ width: 110, display: "flex", justifyContent: "flex-end" }}>{shownMinutes(t.minutes)}분</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: "auto", fontSize: 44, display: "flex", justifyContent: "center" }}>
<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 18, height: 18, borderRadius: 9, border: "4px solid #2a2732", background: "#fff", display: "flex" }} />
            <div style={{ width: 20, height: 5, background: "#2a2732", marginLeft: -12, marginRight: -12, display: "flex" }} />
            <div style={{ width: 18, height: 18, borderRadius: 9, border: "4px solid #2a2732", background: "#ffd65c", display: "flex" }} />
            <span style={{ marginLeft: 6 }}>그어만</span>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: [{ name: "Pretendard", data: await ogFont(), weight: 700, style: "normal" }] },
  );
  if (new URL(req.url).searchParams.get("dl")) img.headers.set("Content-Disposition", 'attachment; filename="geueoman-story.png"');
  return img;
}
