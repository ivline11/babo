/**
 * Pure rules that turn a station-area profile (place counts within 500 m) into candidate tags.
 * Since checklist R5 the thresholds are percentiles of all destination stations, not fixed counts,
 * so a tag means "this area is in the top X % for that thing".
 */
export type Profile = { food: number; cafe: number; sight: number; culture: number; bar: number; park: number; shop: number };
export type Vibe = "food" | "cafe" | "drink" | "date" | "walk" | "culture" | "shop";

export const MIN_DESTINATION = 80; // food + cafe within 500 m

export function isDestination(p: Profile): boolean {
  return p.food + p.cafe >= MIN_DESTINATION;
}

type Key = keyof Profile;
const KEYS: Key[] = ["food", "cafe", "sight", "culture", "bar", "park", "shop"];

/** Percentile rank (0..1, share of destination stations with a value ≤ x) per profile key. */
export type Ranker = (key: Key, x: number) => number;

export function makeRanker(profiles: Profile[]): Ranker {
  const dest = profiles.filter(isDestination);
  const sorted = Object.fromEntries(KEYS.map((k) => [k, dest.map((p) => p[k]).sort((a, b) => a - b)])) as Record<Key, number[]>;
  return (key, x) => {
    const xs = sorted[key];
    if (!xs.length) return 0;
    let lo = 0;
    let hi = xs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo / xs.length;
  };
}

/** Tag cut-offs as percentile ranks (top 40 % food/cafe, top 20 % bars, …). */
export const TAG_CUT = {
  food: 0.6,
  cafe: 0.6,
  drink: 0.8,
  park: 0.85,
  sight: 0.9,
  culture: 0.85,
  shop: 0.9,
  dateCafe: 0.7,
} as const;

/** 0..1 strength of each vibe for an area (percentile of the count that defines it). */
export function vibeStrength(p: Profile, rank: Ranker): Record<Vibe, number> {
  const walk = Math.max(rank("park", p.park), rank("sight", p.sight));
  const culture = rank("culture", p.culture);
  const cafe = rank("cafe", p.cafe);
  return {
    food: rank("food", p.food),
    cafe,
    drink: rank("bar", p.bar),
    walk,
    culture,
    shop: rank("shop", p.shop),
    date: (cafe + Math.max(walk, culture)) / 2,
  };
}

export function deriveTags(p: Profile, rank: Ranker): { vibes: Vibe[]; baseCrowd: 1 | 2 | 3 | 4 } {
  const C = TAG_CUT;
  const v = new Set<Vibe>();
  if (rank("food", p.food) >= C.food) v.add("food");
  if (rank("cafe", p.cafe) >= C.cafe) v.add("cafe");
  if (rank("bar", p.bar) >= C.drink) v.add("drink");
  if (rank("park", p.park) >= C.park || rank("sight", p.sight) >= C.sight) v.add("walk");
  if (rank("culture", p.culture) >= C.culture) v.add("culture");
  if (p.shop > 0 && rank("shop", p.shop) >= C.shop) v.add("shop");
  // Date needs a reason beyond restaurants: plenty of cafes AND something to walk to or see.
  if (rank("cafe", p.cafe) >= C.dateCafe && (v.has("walk") || v.has("culture"))) v.add("date");
  if (!v.size) v.add(p.food >= p.cafe * 3 ? "food" : "cafe");
  const busy = p.food + p.cafe;
  const baseCrowd = busy < 150 ? 1 : busy < 350 ? 2 : busy < 700 ? 3 : 4;
  return { vibes: [...v], baseCrowd };
}

/** Factual one-liner for generated places: the counts behind the chosen vibe ("카페 160곳 · 술집 50곳"). */
export function profileFact(p: Profile, vibe: Vibe | "any"): string {
  const parts: [string, number][] =
    vibe === "cafe"
      ? [["카페", p.cafe]]
      : vibe === "drink"
        ? [["술집", p.bar], ["음식점", p.food]]
        : vibe === "food"
          ? [["음식점", p.food]]
          : vibe === "walk"
            ? [["공원", p.park], ["관광지", p.sight]]
            : vibe === "culture"
              ? [["문화시설", p.culture], ["카페", p.cafe]]
              : vibe === "shop"
                ? [["쇼핑", p.shop], ["카페", p.cafe]]
                : [["음식점", p.food], ["카페", p.cafe]];
  return parts
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k} ${n}곳`)
    .join(" · ");
}

export function regionOf(address: string): "seoul" | "gyeonggi" | "incheon" | "other" {
  const sido = address.split(" ")[0];
  return sido === "서울" ? "seoul" : sido === "경기" ? "gyeonggi" : sido === "인천" ? "incheon" : "other";
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(s));
}
