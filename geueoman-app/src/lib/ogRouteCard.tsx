/** Share card for a shared route (OG image), kept apart from the page so it can be rendered on its own. */
import { AREA_TABS } from "@/engine/area";
import { TAB_COLOR } from "@/lib/placeIcons";
import type { ShareStop } from "@/services/share";

const INK = "#2a2732";
const MUTED = "#6b6676";
const stopColor = (label: string) => {
  const t = AREA_TABS.find((x) => x.label === label);
  return t ? TAB_COLOR[t.id] : INK;
};
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 34, fontWeight: 800 }}>
      <div style={{ width: 18, height: 18, borderRadius: 9, border: `4px solid ${INK}`, background: "#fff", display: "flex" }} />
      <div style={{ width: 20, height: 5, background: INK, marginLeft: -12, marginRight: -12, display: "flex" }} />
      <div style={{ width: 18, height: 18, borderRadius: 9, border: `4px solid ${INK}`, background: "#ffd65c", display: "flex" }} />
      <span style={{ marginLeft: 6 }}>그어만</span>
    </div>
  );
}

/**
 * A shared route (owner 2026-11-26: the preview was empty, only text): the stops as a line map — numbered nodes in
 * the tab colour on one track, the kind and the place name under each.
 */
export function RouteCard({ item: it }: { item: { label: string; district: string; station: string; stops: ShareStop[] } }) {
  const stops = it.stops.slice(0, 5);
  const walk = it.stops.reduce((a, x, i) => a + (i > 0 ? (x.walkMin ?? 0) : 0), 0);
  const nameLen = stops.length >= 5 ? 6 : stops.length === 4 ? 8 : 10;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f6f5f8", padding: "56px 64px", fontFamily: "Pretendard", color: INK }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 30, color: MUTED, display: "flex" }}>{`${it.district} · ${it.station}역`}</div>
        <Brand />
      </div>
      <div style={{ fontSize: 64, fontWeight: 800, marginTop: 14, display: "flex" }}>{`${clip(it.label, 14)}에서 이렇게 놀자`}</div>
      <div style={{ fontSize: 30, color: MUTED, marginTop: 6, display: "flex" }}>
        {`${it.stops.length}곳${walk > 0 ? ` · 걸어서 총 ${walk}분` : ""}`}
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", marginTop: 20, background: "#fff", borderRadius: 32, padding: 0, position: "relative" }}>
        {/* From the first node's centre to the last one's: each stop column is 1/n wide. */}
        <div style={{ position: "absolute", left: `${50 / stops.length}%`, right: `${50 / stops.length}%`, top: 118, height: 8, borderRadius: 4, background: "#e2dfe8", display: "flex" }} />
        {stops.map((st, i) => (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                border: `9px solid ${stopColor(st.label)}`,
                background: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 32,
                fontWeight: 800,
              }}
            >
              {i + 1}
            </div>
            <div style={{ fontSize: 26, color: MUTED, marginTop: 16, display: "flex" }}>{st.label}</div>
            <div style={{ fontSize: 32, fontWeight: 800, marginTop: 4, display: "flex", textAlign: "center" }}>{clip(st.name, nameLen)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
