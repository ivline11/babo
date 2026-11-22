/**
 * Price level (1..5) and age lean of a station area from its restaurant mix (상권정보, stage 20).
 * Typical per-person spend per sub-category is a rough, documented estimate (KRW, dinner, 2026) —
 * the result is a relative area price, shown to users only through the budget filter.
 */
export const TYPICAL_WON: Record<string, number> = {
  "김밥/만두/분식": 7000, "국수/칼국수": 9000, "토스트/샌드위치/샐러드": 9000, 버거: 10000, "빵/도넛": 7000,
  카페: 7000, "아이스크림/빙수": 7000, "떡/한과": 6000, 구내식당: 7000, "냉면/밀면": 11000,
  "백반/한정식": 11000, "국/탕/찌개류": 11000, 중국집: 10000, "일식 카레/돈가스/덮밥": 12000, "일식 면 요리": 12000,
  "마라탕/훠궈": 14000, "베트남식 전문": 13000, "기타 동남아식 전문": 15000, "전/부침개": 15000, "그 외 기타 간이 음식점": 10000,
  치킨: 18000, 피자: 17000, 경양식: 17000, "족발/보쌈": 22000, "돼지고기 구이/찜": 20000,
  "닭/오리고기 구이/찜": 20000, "곱창 전골/구이": 25000, "기타 한식 음식점": 13000, "생맥주 전문": 20000, "요리 주점": 25000,
  "기타 서양식 음식점": 28000, "파스타/스테이크": 32000, 뷔페: 35000, "해산물 구이/찜": 35000, "일식 회/초밥": 38000,
  횟집: 42000, "소고기 구이/찜": 48000, "일반 유흥 주점": 28000, "무도 유흥 주점": 30000, // not group meet-up spots; kept modest so bar streets don't read as luxury
};
const DEFAULT_WON = 13000;

/** Categories that lean young (students, 20s) vs. older (30s+, business dining). */
const YOUNG = ["김밥/만두/분식", "치킨", "버거", "마라탕/훠궈", "토스트/샌드위치/샐러드", "아이스크림/빙수", "피자", "생맥주 전문", "요리 주점", "빵/도넛", "카페"];
const OLDER = ["백반/한정식", "횟집", "소고기 구이/찜", "일반 유흥 주점", "국/탕/찌개류", "해산물 구이/찜", "냉면/밀면", "족발/보쌈", "일식 회/초밥", "곱창 전골/구이"];

export type Mix = Record<string, number>;

/** Weighted average typical spend (won) over the area's restaurants. */
export function priceIndex(mix: Mix): number | null {
  let n = 0;
  let sum = 0;
  for (const [cat, c] of Object.entries(mix)) {
    if (cat === "구내식당") continue;
    n += c;
    sum += c * (TYPICAL_WON[cat] ?? DEFAULT_WON);
  }
  return n >= 20 ? sum / n : null; // too few restaurants → unknown
}

/** Relative bands: level by rank among all station areas (bottom 20 % → 1 … top 10 % → 5). */
export const PRICE_PERCENTILES = [0.2, 0.45, 0.7, 0.9];
export function priceThresholds(indices: number[]): number[] {
  const s = [...indices].sort((a, b) => a - b);
  return PRICE_PERCENTILES.map((p) => s[Math.min(s.length - 1, Math.floor(s.length * p))]);
}
export function priceLevelFromIndex(won: number, thresholds: number[]): 1 | 2 | 3 | 4 | 5 {
  const i = thresholds.findIndex((t) => won < t);
  return (i === -1 ? 5 : i + 1) as 1 | 2 | 3 | 4 | 5;
}

/** Hand-curated 1..3 → 5-scale, blended with the computed level (curated knowledge weighs equally). */
export function blendCurated(curated3: 1 | 2 | 3, computed: number | null): 1 | 2 | 3 | 4 | 5 {
  const c5 = curated3 === 1 ? 1.5 : curated3 === 2 ? 3 : 4.5;
  const v = computed == null ? c5 : (c5 + computed) / 2;
  return Math.max(1, Math.min(5, Math.round(v))) as 1 | 2 | 3 | 4 | 5;
}

/** Share of young-leaning minus older-leaning restaurants, in [-1, 1]. */
export function youthLean(mix: Mix): number {
  let y = 0;
  let o = 0;
  let n = 0;
  for (const [cat, c] of Object.entries(mix)) {
    n += c;
    if (YOUNG.includes(cat)) y += c;
    if (OLDER.includes(cat)) o += c;
  }
  return n ? (y - o) / n : 0;
}

/** Lean → age bias 0..1 per group (neutral 0.5). */
export function ageBiasFromLean(lean: number): Record<"10" | "20" | "30" | "40+", number> {
  const z = Math.max(-1, Math.min(1, lean * 3)); // lean is usually within ±0.3
  const r = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
  return { "10": r(0.5 + 0.45 * z), "20": r(0.5 + 0.4 * z), "30": r(0.5 - 0.2 * z), "40+": r(0.5 - 0.4 * z) };
}
