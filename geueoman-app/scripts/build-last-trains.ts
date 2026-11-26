/**
 * Stage 19 — last trains per station, line, day type and direction (서울 열린데이터: 지하철역 열차 시간표).
 * Needs SEOUL_OPENAPI_KEY. Covers the whole metro network (Korail, 인천, 신분당, 경전철 …).
 * Output data/last-trains.json:
 *   { [graphStation]: { [line]: { [week "1" 평일 | "2" 토 | "3" 휴일]: { [terminal]: "24:51" } } } }
 * i.e. the last departure toward EACH terminal (the very last train often turns back early, so the
 * app picks the latest train whose terminal is at or beyond where the person gets off).
 * Times after midnight are written as 24:xx / 25:xx. Resumable (skips stations already in the file).
 * Run: pnpm data:last-trains
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
try { process.loadEnvFile?.(path.join(root, ".env.local")); } catch { /* no .env.local */ }
const KEY = process.env.SEOUL_OPENAPI_KEY;
if (!KEY) {
  console.error("SEOUL_OPENAPI_KEY missing (.env.local)");
  process.exit(1);
}

/** Seoul API line names → our graph line keys. */
const LINE_MAP: Record<string, string> = {
  "01호선": "1호선", "02호선": "2호선", "03호선": "3호선", "04호선": "4호선", "05호선": "5호선", "06호선": "6호선",
  "07호선": "7호선", "08호선": "8호선", "09호선": "9호선", 수인분당선: "수인분당선", 경의선: "경의중앙선", 중앙선: "경의중앙선",
  경의중앙선: "경의중앙선", 경춘선: "경춘선", 공항철도: "공항철도", 신분당선: "신분당선", 경강선: "경강선", 인천선: "인천1호선",
  인천1호선: "인천1호선", 인천2호선: "인천2호선", 용인경전철: "용인경전철", 김포도시철도: "김포골드라인", 의정부경전철: "의정부경전철",
  우이신설경전철: "우이신설선", 우이신설선: "우이신설선", 신림선: "신림선", 서해선: "서해선", "GTX-A": "GTX-A",
};

/** Graph names that the timetable API knows under a newer name. */
const RENAMED: Record<string, string> = { 당고개: "불암산", 뚝섬유원지: "자양" };

const read = <T>(p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;
const edges = read<Record<string, string>>("data/subway/edges.json");
const stationLines = new Map<string, Set<string>>();
for (const [line, list] of Object.entries(edges).filter(([l]) => l !== "도보환승"))
  for (const it of list.split(";")) for (const st of it.split(",").slice(0, 2)) (stationLines.get(st) ?? stationLines.set(st, new Set()).get(st)!).add(line);

const outPath = path.join(root, "data/last-trains.json");
const out: Record<string, Record<string, Record<string, Record<string, string>>>> = fs.existsSync(outPath) ? read("data/last-trains.json") : {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(service: string, args: string): Promise<Record<string, string>[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`http://openapi.seoul.go.kr:8088/${KEY}/json/${service}/1/600/${args}`);
    if (!r.ok) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    const text = await r.text();
    let d: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      d = JSON.parse(text);
    } catch {
      await sleep(2000 * (attempt + 1)); // transient XML error page from the API → back off and retry
      continue;
    }
    const body = d[service];
    if (!body) {
      const code = d.RESULT?.CODE ?? "";
      if (code === "INFO-200") return []; // no data
      throw new Error(`${service}: ${JSON.stringify(d).slice(0, 120)}`);
    }
    return body.row ?? [];
  }
  throw new Error(`${service}: HTTP error`);
}

/** "00:12:30" → "24:12" (service day ends ~01:00). */
function serviceTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return `${String(h < 3 ? h + 24 : h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

async function main() {
  // Re-try stations that came back empty (name mismatches are fixed below); keep the ones with data.
  const names = [...stationLines.keys()].filter((n) => !out[n] || !Object.keys(out[n]).length);
  console.log(`stations=${stationLines.size} todo=${names.length}`);
  let done = 0;
  for (const name of names) {
    // Try the graph name as is ("서울역"), then without "역"/branch suffix, then renamed stations.
    const candidates = [...new Set([RENAMED[name], name.replace(/\(.*\)$/, ""), name.replace(/\(.*\)$/, "").replace(/역$/, "")].filter(Boolean))] as string[];
    try {
      let apiName = candidates[0];
      let codes: Record<string, string>[] = [];
      for (const c of candidates) {
        codes = (await api("SearchInfoBySubwayNameService", encodeURIComponent(c))).filter((r) => r.STATION_NM === c);
        if (codes.length) {
          apiName = c;
          break;
        }
      }
      const res: Record<string, Record<string, Record<string, string>>> = {};
      for (const c of codes) {
        const line = LINE_MAP[c.LINE_NUM];
        if (!line || !stationLines.get(name)!.has(line)) continue;
        for (const week of ["1", "2", "3"]) {
          for (const dir of ["1", "2"]) {
            const rows = await api("SearchSTNTimeTableByIDService", `${c.STATION_CD}/${week}/${dir}/`);
            await sleep(60);
            // Korail rows often leave LEFTTIME as "00:00:00" and only give ARRIVETIME: use whichever is real.
            const dep = (r: Record<string, string>) => (r.LEFTTIME && r.LEFTTIME !== "00:00:00" ? r.LEFTTIME : r.ARRIVETIME);
            const departing = rows.filter((r) => dep(r) && dep(r) !== "00:00:00" && r.SUBWAYENAME !== apiName);
            if (!departing.length) continue;
            const byDest = ((res[line] ??= {})[week] ??= {});
            for (const r of departing) {
              const t = serviceTime(dep(r));
              if (!byDest[r.SUBWAYENAME] || t > byDest[r.SUBWAYENAME]) byDest[r.SUBWAYENAME] = t;
            }
          }
        }
      }
      out[name] = res;
    } catch (e) {
      console.warn(`stop at ${name}: ${(e as Error).message}`);
      break;
    }
    if (++done % 25 === 0) {
      fs.writeFileSync(outPath, JSON.stringify(out));
      console.log(`  ${done}/${names.length}`);
    }
  }
  fs.writeFileSync(outPath, JSON.stringify(out) + "\n");
  const covered = Object.values(out).filter((v) => Object.keys(v).length).length;
  console.log(`stations with last-train data: ${covered}/${stationLines.size}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
