import edges from "../../data/subway/edges.json";
import popularList from "../../data/subway/popular-stations.json";
import { STATION_ALIAS } from "@/engine/config";
import { WALK_TRANSFER } from "@/engine/graph";

/** Official-style line colours (ported from the landing page). */
export const LINE_COLORS: Record<string, string> = {
  "1호선": "#0052A4", "2호선": "#00A84D", "3호선": "#EF7C1C", "4호선": "#00A5DE",
  "5호선": "#996CAC", "6호선": "#CD6129", "7호선": "#747F00", "8호선": "#E6186C",
  "9호선": "#BDB092", 수인분당선: "#F5A200", 경의중앙선: "#77C4A3", 공항철도: "#0090D2",
  신분당선: "#D4003B", 경춘선: "#0C8E72", 경강선: "#003DA5", "GTX-A": "#9C6E35",
  서해선: "#8FC31F", 신림선: "#6789CA", 우이신설선: "#B0CE18", 의정부경전철: "#FDA600",
  인천1호선: "#759CCE", 인천2호선: "#F5A200", 용인경전철: "#439CC0", 김포골드라인: "#A17300",
  // N3: 부산·대구·광주·대전 (operators' line colours)
  부산1호선: "#F06A00", 부산2호선: "#81BF48", 부산3호선: "#BB8C00", 부산4호선: "#217DCB",
  동해선: "#0054A6", 부산김해경전철: "#8652A1",
  대구1호선: "#D93F5C", 대구2호선: "#00AA80", 대구3호선: "#FFB100",
  광주1호선: "#009088", 대전1호선: "#007448",
};

/** Short badge text, as printed on station signs. */
export const LINE_SHORT: Record<string, string> = {
  "1호선": "1", "2호선": "2", "3호선": "3", "4호선": "4", "5호선": "5", "6호선": "6", "7호선": "7",
  "8호선": "8", "9호선": "9", 수인분당선: "수인분당", 경의중앙선: "경의중앙", 공항철도: "공항",
  신분당선: "신분당", 경춘선: "경춘", 경강선: "경강", "GTX-A": "GTX-A", 서해선: "서해", 신림선: "신림",
  우이신설선: "우이신설", 의정부경전철: "의정부", 인천1호선: "인천1", 인천2호선: "인천2", 용인경전철: "에버라인",
  김포골드라인: "김포골드",
  부산1호선: "부산1", 부산2호선: "부산2", 부산3호선: "부산3", 부산4호선: "부산4", 동해선: "동해", 부산김해경전철: "김해",
  대구1호선: "대구1", 대구2호선: "대구2", 대구3호선: "대구3", 광주1호선: "광주1", 대전1호선: "대전1",
};

const ORDER = Object.keys(LINE_COLORS);
const NEUTRAL = "#9AA0A9";

/** station → lines, built once from the same graph data the engine uses. */
export const STATION_LINES: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const [line, list] of Object.entries(edges as Record<string, string>)) {
    if (line === WALK_TRANSFER) continue; // walking links between stations, not a line
    for (const item of list.split(";")) {
      for (const st of item.split(",").slice(0, 2)) {
        const ls = m.get(st) ?? [];
        if (!ls.includes(line)) ls.push(line);
        m.set(st, ls);
      }
    }
  }
  for (const ls of m.values()) ls.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  return m;
})();

/** Stations of each line in route order (first appearance along the edge list, as on a line map). */
export const LINE_STATIONS: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const line of ORDER) {
    const list = (edges as Record<string, string>)[line];
    if (!list) continue;
    const seen: string[] = [];
    for (const item of list.split(";")) {
      for (const st of item.split(",").slice(0, 2)) if (!seen.includes(st)) seen.push(st);
    }
    m.set(line, seen);
  }
  return m;
})();

export function lineColor(line: string | undefined): string {
  return (line && LINE_COLORS[line]) || NEUTRAL;
}

/** Colour of a station = its first (lowest-numbered) line. "X 근처" labels resolve to X. */
export function stationColor(name: string | undefined): string {
  if (!name) return NEUTRAL;
  const st = resolveStation(name.replace(/ 근처$/, ""));
  return st ? lineColor(STATION_LINES.get(st)?.[0]) : NEUTRAL;
}

export function stationLines(name: string): string[] {
  return STATION_LINES.get(name) ?? [];
}

/* ---------- search ---------- */

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function chosung(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    out += c >= 0xac00 && c <= 0xd7a3 ? CHO[Math.floor((c - 0xac00) / 588)] : ch;
  }
  return out;
}
const isChosungQuery = (q: string) => /^[ㄱ-ㅎ]+$/.test(q);

export function normalize(q: string): string {
  return q.normalize("NFC").replace(/\s+/g, "").replace(/역$/, "");
}

/** Exact name or alias → graph key, else null. */
export function resolveStation(input: string): string | null {
  const raw = input.normalize("NFC").replace(/\s+/g, "");
  if (STATION_LINES.has(raw)) return raw; // names that end in 역 themselves (서울역)
  const q = normalize(input);
  if (!q) return null;
  if (STATION_LINES.has(q)) return q;
  const alias = STATION_ALIAS[q];
  return alias && STATION_LINES.has(alias) ? alias : null;
}

const NAMES = [...STATION_LINES.keys()];
const POPULAR = new Set(popularList as string[]);
const NAME_KEYS = NAMES.map((n) => ({ n, plain: n.replace(/[()·]/g, ""), cho: chosung(n.replace(/[()·]/g, "")) }));

export type StationHit = { name: string; lines: string[]; match: [number, number] | null };

/**
 * Local autocomplete: exact/alias, then prefix, then contains, then 초성 (e.g. ㅅㅊ → 신촌).
 * Transfer stations and shorter names rank first within each group.
 */
export function searchStations(input: string, limit = 30): StationHit[] {
  const q = normalize(input);
  if (!q) return [];
  // Lower is better: meet-up stations first, then transfer stations, then shorter names.
  const score = (n: string) => (POPULAR.has(n) ? -10 : 0) - (STATION_LINES.get(n)?.length ?? 0) * 2 + n.length * 0.1;
  const seen = new Set<string>();
  const out: StationHit[] = [];
  const push = (name: string, match: [number, number] | null) => {
    if (seen.has(name) || out.length >= limit) return;
    seen.add(name);
    out.push({ name, lines: stationLines(name), match });
  };
  const exact = resolveStation(q);
  if (exact) push(exact, exact === q ? [0, q.length] : null);
  const groups: [string, [number, number] | null][][] = [[], [], []];
  for (const { n, plain, cho } of NAME_KEYS) {
    const i = n.indexOf(q);
    if (i === 0) groups[0].push([n, [0, q.length]]);
    else if (i > 0) groups[1].push([n, [i, i + q.length]]);
    else if (isChosungQuery(q) && cho.startsWith(q)) groups[2].push([n, null]);
    else if (plain.includes(q)) groups[1].push([n, null]);
  }
  for (const g of groups) {
    g.sort((a, b) => score(a[0]) - score(b[0]));
    for (const [n, m] of g) push(n, m);
  }
  return out;
}

/** Map an ODsay lane name ("수도권 2호선", "신분당선", "인천 1호선") to our line key, if any. */
export function lineFromTransitName(name: string | undefined): string | null {
  if (!name) return null;
  const compact = name.replace(/\s+/g, "");
  if (/^인천1/.test(compact)) return "인천1호선"; // check before stripping the region prefix
  if (/^인천2/.test(compact)) return "인천2호선";
  // ODsay names the other cities' lines "부산 1호선", "대구 2호선", "부산-김해경전철", "동해선".
  const city = compact.match(/^(부산|대구|광주|대전)(\d)호선/);
  if (city) return `${city[1]}${city[2]}호선`;
  if (/김해/.test(compact)) return "부산김해경전철";
  const n = name.replace(/^(수도권|서울|경기)\s*/, "").replace(/\s+/g, "");
  if (LINE_COLORS[n]) return n;
  return Object.keys(LINE_COLORS).find((k) => n.startsWith(k.replace(/선$/, ""))) ?? null;
}

/* ---------- 지역 (subway networks that never meet by train, like the city tabs of a subway map) ---------- */

export type MetroRegion = "capital" | "busan" | "daegu" | "gwangju" | "daejeon";
export const REGION_LABEL: Record<MetroRegion, string> = { capital: "수도권", busan: "부산", daegu: "대구", gwangju: "광주", daejeon: "대전" };

/** 부산 lines include 동해선 (to 울산) and 부산김해경전철; everything else is the capital-area network. */
export function regionOfLine(line: string): MetroRegion {
  if (/^부산|^동해선$/.test(line)) return "busan";
  if (/^대구/.test(line)) return "daegu";
  if (/^광주/.test(line)) return "gwangju";
  if (/^대전/.test(line)) return "daejeon";
  return "capital";
}

/** Region of a station name or origin token ("신촌", "오목교+5/목동+15"); null when unknown. */
export function regionOfStation(input: string | null | undefined): MetroRegion | null {
  if (!input) return null;
  const first = input.split("/")[0].replace(/\+\d+$/, "").trim();
  const st = resolveStation(first);
  const line = st ? STATION_LINES.get(st)?.[0] : undefined;
  return line ? regionOfLine(line) : null;
}

/** Distinct regions of filled origins, in the order they first appear. */
export function regionsOf(origins: string[]): MetroRegion[] {
  const out: MetroRegion[] = [];
  for (const o of origins) {
    const r = regionOfStation(o);
    if (r && !out.includes(r)) out.push(r);
  }
  return out;
}
