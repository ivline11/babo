import blurbsJson from "../../data/area-blurbs.json";
import type { Hotspot, Vibe } from "@/engine/types";

/** Hand-written lines for well-known areas (feedback M1-1.2). Everything else is built below. */
const written = blurbsJson as Record<string, string>;

/** Percentile from which a kind of place counts as "많은" (among subway-station areas, see vibeStrength). */
const MANY = 0.75;

/**
 * One short line on what an area is like, for the result cards. Only says what our data says: a hand-written line, else
 * the kind the area has most of (place counts), else the plain number of restaurants and cafés. Curated areas only use
 * kinds they are tagged with (the National Museum sits near shops, but nobody goes there to shop), and a park count
 * alone never makes a line. We have no opening hours per area, so never "늦게까지".
 */
export function areaBlurb(h: Hotspot): string | undefined {
  if (written[h.id]) return written[h.id];
  const tagged = (v: Vibe) => !!h.auto || h.vibes.includes(v);
  if (!h.auto && (h.vibes[0] === "walk" || h.vibes[0] === "culture")) return h.vibes[0] === "walk" ? "걷기 좋은 곳이에요" : "볼거리가 있는 곳이에요";
  const s = h.vibeStrength ?? {};
  const p = h.profile;
  if (p) {
    const kinds: [Vibe, boolean, string][] = [
      ["drink", p.bar >= 40, "술집이 많은 동네예요"],
      ["cafe", p.cafe >= 60, "카페가 많은 동네예요"],
      ["food", p.food >= 200, "밥집이 많은 동네예요"],
      ["culture", p.culture >= 12, "전시·공연장이 많은 동네예요"],
      ["shop", p.shop >= 4, "쇼핑할 곳이 많은 동네예요"],
    ];
    const best = kinds.filter(([v, enough]) => enough && tagged(v) && (s[v] ?? 0) >= MANY).sort((a, b) => (s[b[0]] ?? 0) - (s[a[0]] ?? 0))[0];
    if (best) return best[2];
  }
  return h.placeCount ? `밥집·카페 ${h.placeCount}곳이 있어요` : undefined;
}
