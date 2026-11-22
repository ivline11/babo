/**
 * Public holidays (incl. substitute holidays) from 한국천문연구원 특일 정보 → data/holidays.json.
 * Small, yearly data: collected by script, never called at runtime. Re-run each December.
 * Run: pnpm data:holidays
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try { process.loadEnvFile?.(path.join(root, ".env.local")); } catch { /* no .env.local */ }
const KEY = process.env.DATA_GO_KR_KEY || process.env.TOUR_API_KEY;
if (!KEY) {
  console.error("DATA_GO_KR_KEY missing (.env.local)");
  process.exit(1);
}

type Item = { locdate: number; dateName: string; isHoliday: string };

async function year(y: number): Promise<{ date: string; name: string }[]> {
  const u = `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?solYear=${y}&numOfRows=100&_type=json&ServiceKey=${KEY}`;
  const r = await fetch(u);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  const raw = d.response?.body?.items?.item;
  const items: Item[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return items
    .filter((i) => i.isHoliday === "Y")
    .map((i) => {
      const s = String(i.locdate);
      return { date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`, name: i.dateName };
    });
}

async function main() {
  const now = new Date().getFullYear();
  const all = [...(await year(now)), ...(await year(now + 1))].sort((a, b) => a.date.localeCompare(b.date));
  fs.writeFileSync(path.join(root, "data/holidays.json"), JSON.stringify(all, null, 1) + "\n");
  console.log(`holidays=${all.length} (${now}–${now + 1})`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
