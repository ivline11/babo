/**
 * Opening hours for day-only places (palaces, museums, markets …) from TourAPI detailIntro2.
 * Writes data/hotspot-hours.json: { [hotspotId]: { restDays, closeHour, restText, useText, contentId } }.
 * Collected by script, never at runtime. Run: pnpm data:hours
 */
import fs from "node:fs";
import path from "node:path";
import { parseCloseHour, parseRestDays } from "../src/lib/hoursParse";

const root = path.resolve(__dirname, "..");
try { process.loadEnvFile?.(path.join(root, ".env.local")); } catch { /* no .env.local */ }
const KEY = process.env.DATA_GO_KR_KEY || process.env.TOUR_API_KEY;
if (!KEY) {
  console.error("DATA_GO_KR_KEY missing (.env.local)");
  process.exit(1);
}
const BASE = "https://apis.data.go.kr/B551011/KorService2";

/** hotspot id → TourAPI search keyword. Places without a TourAPI entry keep the default day hours. */
const KEYWORDS: Record<string, string> = {
  "국립중앙박물관-용산가족공원": "국립중앙박물관",
  경복궁: "경복궁",
  "창덕궁-종묘": "창덕궁",
  "서울-암사동-유적": "서울 암사동 유적",
  청와대: "청와대",
  서울대공원: "서울대공원",
  "서울식물원-마곡나루역": "서울식물원",
  남대문시장: "남대문시장",
};

async function get(p: string, q: Record<string, string>) {
  const u = new URL(`${BASE}/${p}`);
  Object.entries({ MobileOS: "ETC", MobileApp: "geueoman", _type: "json", ...q }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(`${u}&serviceKey=${KEY}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  const it = d.response?.body?.items?.item;
  return Array.isArray(it) ? it : it ? [it] : [];
}

async function main() {
  const out: Record<string, unknown> = {};
  for (const [id, keyword] of Object.entries(KEYWORDS)) {
    const found = (await get("searchKeyword2", { keyword, numOfRows: "10", pageNo: "1" })).find(
      (i: { contenttypeid: string; title: string; lDongRegnCd?: string }) => ["12", "14", "38"].includes(i.contenttypeid) && i.title.replace(/\s/g, "").startsWith(keyword.replace(/\s/g, "")),
    );
    if (!found) {
      console.warn(`no TourAPI entry: ${id} (${keyword})`);
      continue;
    }
    const [intro] = await get("detailIntro2", { contentId: found.contentid, contentTypeId: found.contenttypeid });
    const restText: string = intro?.restdate || intro?.restdateculture || intro?.restdateshopping || "";
    const useText: string = intro?.usetime || intro?.usetimeculture || intro?.opentime || "";
    out[id] = { restDays: parseRestDays(restText), closeHour: parseCloseHour(useText), restText, useText, contentId: found.contentid };
    console.log(id, "→", found.title, JSON.stringify((out[id] as { restDays: number[] }).restDays), (out[id] as { closeHour: number | null }).closeHour);
  }
  fs.writeFileSync(path.join(root, "data/hotspot-hours.json"), JSON.stringify(out, null, 1) + "\n");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
