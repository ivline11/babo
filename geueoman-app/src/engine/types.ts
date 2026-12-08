export type Vibe = "food" | "cafe" | "drink" | "date" | "walk" | "culture" | "shop";
/** What people can pick on the main screen: station vibes + contents without station data yet (V6). */
export const VIBE_QUERIES = ["any", "date", "drink", "cafe", "food", "walk", "culture", "shop", "play", "sport", "exp"] as const;
export type VibeQuery = (typeof VIBE_QUERIES)[number];
export type AgeGroup = "10" | "20" | "30" | "40+";
/** 누구랑 (2026-11-27): who is meeting, apart from what they want to do. 데이트 = "couple". */
export const COMPANIONS = ["friends", "couple", "work", "family"] as const;
export type Companion = (typeof COMPANIONS)[number];
export type When = "now" | "weekday_day" | "weekday_eve" | "weekend_day" | "weekend_eve" | "custom";
/** Per-person budget: 1 ≤2만, 2 2~5만, 3 5~10만, 4 10~20만, 5 20만+. */
export type Budget = "any" | 1 | 2 | 3 | 4 | 5;
export type Region = "seoul" | "gyeonggi" | "incheon" | "other";
export type CrowdLevel = 1 | 2 | 3 | 4;

export type Hotspot = {
  id: string;
  name: string;
  label: string;
  stations: string[];
  lat: number | null; // null until scripts/build-stations.ts has run
  lng: number | null;
  region: Region;
  district: string;
  seoulCitydataName?: string;
  vibes: Vibe[];
  /** 1..5, same scale as the per-person budget bands (relative area price, stage 20). */
  priceLevel: 1 | 2 | 3 | 4 | 5;
  ageBias: Record<AgeGroup, number>;
  baseCrowd: CrowdLevel;
  alternatives: string[];
  curated?: boolean;
  /** Destination tier (checklist R3): 1 = a well-known meetup destination, 2 = other curated, 3 = generated. */
  destTier?: 1 | 2 | 3;
  /** Generated from station-area counts (scripts/build-auto-hotspots.ts). */
  auto?: boolean;
  /** Restaurants + cafes: around the area's 번화가 centre when known (V3), else within 500 m of the station. */
  placeCount?: number;
  /** Walking minutes from the station to the 번화가 centre (V3-6), added to everyone's travel time. */
  walkIn?: number;
  /** Strip (one 번화가 shared by several areas, V3-5): never two from the same strip in one result. */
  stripId?: string;
  /** Raw counts within 500 m of the main station (counts only, no Kakao records). */
  profile?: AreaProfile;
  /** 0..1 per vibe: percentile of the count that defines it among destination stations (checklist R5). */
  vibeStrength?: Partial<Record<Vibe, number>>;
  /** V6-6: how many of each counted chip within 1 km of the 번화가 ("indoor.escape": 12), data/content-counts.json. */
  contentCounts?: Record<string, number>;
  /** V6-6: 0..1 percentile among areas, per chip and per group ("group:play"). */
  contentRank?: Record<string, number>;
  /** "day" = mostly closes in the evening (palaces, museums, markets, mountains). Curated. */
  hours?: "day";
  /** From TourAPI detailIntro2 (data/hotspot-hours.json). */
  closeHour?: number | null;
  restDays?: number[];
};

export type AreaProfile = { food: number; cafe: number; sight: number; culture: number; bar: number; park: number; shop: number };

export type Station = { name: string; lines: string[]; lat: number; lng: number; district: string };

export type Origin =
  | { kind: "station"; station: string }
  | { kind: "gps"; lat: number; lng: number }
  /** V5-1: home/work/GPS resolved to the closest stations and the walk to each (no coordinates kept). */
  | { kind: "near"; stops: { station: string; walk: number }[] };

export type Query = {
  origins: Origin[];
  /** Detail chips from the main screen ("indoor.escape"); counted ones rank areas by how much of them there is (V6-6). */
  picks?: string[];
  when: When;
  /** KST "YYYY-MM-DDTHH:mm" when `when` is "custom". */
  at?: string;
  vibe: VibeQuery;
  /** 누구랑: couple leans to date spots, family away from drinking streets, work to big food/drink areas. */
  companion?: Companion;
  budget: Budget;
  age?: AgeGroup;
  exclude?: string[];
  seed?: number;
};

/** Injected clock (engine never reads Date). */
export type Clock = { hour: number; weekday: number; holiday?: boolean }; // weekday 0 = Sunday

export type CrowdInfo = {
  level: CrowdLevel | null;
  label: string;
  source: "live" | "estimate" | "none";
  updatedAt?: string;
  /** Live share of people by age group, percent (Seoul city data only). */
  ageRates?: Record<AgeGroup, number>;
};

export type TravelLeg = {
  originLabel: string;
  station: string;
  minutes: number;
  source: "graph" | "odsay" | "estimate";
  /** No train needed: only the walk from their own station to the 번화가 (V3-6). */
  walkOnly?: boolean;
  /** Station this person boards at (the closest one for "근처" origins), and the walk to it. Used for bus checks. */
  from?: string;
  fromWalk?: number;
  /** V5-2: the minutes come from an ODsay route with a bus in it (top picks only); shown as-is, no access minutes added. */
  bus?: boolean;
  /** N2: door-to-door minutes from where this person really is (ODsay, any mode); shown as-is, labelled "실제". */
  door?: boolean;
};

export type Tag = "오늘 행사" | "덜 붐빔" | "새로운 곳";

export type SponsoredSlot = { id: string; label: "광고"; hotspotId: string };

export type Recommendation = {
  hotspot: Hotspot;
  /** 1..3 for the main picks; 4+ for "각자 출발점" cards (display order only). */
  rank: number;
  score: number;
  travel: TravelLeg[];
  crowd: CrowdInfo;
  reasons: string[];
  /** One line on what the area is like (src/lib/blurbs.ts). */
  blurb?: string;
  tags: Tag[];
  sponsored?: SponsoredSlot;
  /** "각자 출발점" card: a destination right at this person's station (one person travels to the other). */
  originSpot?: { originLabel: string };
  alternative?: { hotspotId: string; label: string; crowdLevel: number };
  /** Evening/drink meetups: last train home per person (stage 19). */
  lastTrains?: { originLabel: string; time: string; line: string; dest: string; transfers: number; approx: boolean }[];
};

/** Internal scored row (all candidates). */
export type Scored = {
  hotspot: Hotspot;
  travel: TravelLeg[];
  worst: number;
  /** max − min minutes between people. */
  range: number;
  spread: number;
  mean: number;
  /** Destination score (points, higher = better). */
  dest: number;
  /** @deprecated alias of `dest`, kept for older callers. */
  fit: number;
  novelty: number;
  crowd: CrowdInfo;
  /** Time-of-day, rain and teen penalties (points). */
  penalty: number;
  score: number;
  vibeMatch: boolean;
  timePenalty?: number;
  /** Closed at the meeting time (rest day or after closing). */
  closed?: boolean;
  /** Live share (%) of the chosen age group, when Seoul live data exists. */
  liveAgeShare?: number;
};

export type ResolvedOrigin = { label: string; sources: { station: string; cost: number }[]; source: "graph" | "estimate" };

/* ---------- content plan ---------- */

export type SlotKind =
  | { type: "category"; code: "FD6" | "CE7" | "AT4" | "CT1"; label: string; keyword?: string }
  | { type: "keyword"; keyword: string; label: string };

export type PlacePoint = {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  url: string;
  accuracyRank: number; // order in the Kakao accuracy result (0 = best)
};

export type EventItem = {
  id: string;
  source: string;
  title: string;
  startsOn: string;
  endsOn: string;
  lat: number;
  lng: number;
  placeName: string;
  url: string;
  category: string;
  summary?: string;
};

export type PlanStop = {
  slot: number;
  label: string;
  place: PlacePoint | null;
  event?: EventItem;
  walkMin: number;
  spares: PlacePoint[];
};

export type Plan = { stops: PlanStop[]; totalWalkMin: number; events: EventItem[]; source: "kakao" | "none" };
