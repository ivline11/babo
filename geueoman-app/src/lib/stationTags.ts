/**
 * Pure rules that turn a station-area profile (place counts within 500 m) into candidate tags.
 * Thresholds come from the distribution of all 640 stations (median food+cafe ≈ 200, bottom quartile < 80).
 */
export type Profile = { food: number; cafe: number; sight: number; culture: number; bar: number; park: number; shop: number };
export type Vibe = "food" | "cafe" | "drink" | "date" | "walk" | "culture" | "shop";

export const MIN_DESTINATION = 80; // food + cafe within 500 m

export function isDestination(p: Profile): boolean {
  return p.food + p.cafe >= MIN_DESTINATION;
}

export function deriveTags(p: Profile): { vibes: Vibe[]; baseCrowd: 1 | 2 | 3 | 4 } {
  const v = new Set<Vibe>();
  if (p.food >= 150) v.add("food");
  if (p.cafe >= 40) v.add("cafe");
  if (p.bar >= 30) v.add("drink");
  if (p.park >= 8 || p.sight >= 4) v.add("walk");
  if (p.culture >= 8) v.add("culture");
  if (p.shop >= 5) v.add("shop");
  if (p.cafe >= 60 && (v.has("walk") || v.has("culture") || p.food >= 300)) v.add("date");
  if (!v.size) v.add(p.food >= p.cafe ? "food" : "cafe");
  const busy = p.food + p.cafe;
  const baseCrowd = busy < 150 ? 1 : busy < 350 ? 2 : busy < 700 ? 3 : 4;
  return { vibes: [...v], baseCrowd };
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
