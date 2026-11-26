import type { AgeGroup, CrowdLevel, SlotKind, VibeQuery } from "./types";

export const CONFIG = {
  /** V6-6: an area "has" the picked content when its percentile among areas is at least this. */
  contentMatch: 0.4,
  /** Transfer at the same station name between lines: 4 min walk + 3 min wait. */
  transferMin: 7,
  /** GPS origin: walking speed (m/min) and detour factor. */
  walkSpeed: 80,
  walkDetour: 1.3,
  gpsCandidateStations: 3,
  /** Hard cap: nobody travels longer than this unless fewer than 3 places remain. */
  maxTravelMin: 90,
  /** "각자 출발점" cards shown under the main 3 (people > 2 → the ones with the shortest worst trip). */
  maxOriginPicks: 2,
  /** Spare candidates sent with the result for "다른 데 보기". */
  morePicks: 6,
  /**
   * Ranking (checklist R4). Fairness is a gate, the destination decides the order.
   * Gate: worst ≤ best worst + slack and (max − min) ≤ range; widened once, then dropped, when fewer than 3 pass.
   */
  gate: { slack: 15, range: 25, wideSlack: 20, wideRange: 35, minPool: 5 },
  /** Inside the gate travel only nudges: points per minute above the best worst, and per minute of max − min. */
  travel: { worst: 0.2, range: 0.15 },
  /** Destination score (points, higher = better). */
  dest: {
    tier: { 1: 12, 2: 5, 3: 0 } as Record<1 | 2 | 3, number>,
    /** × log2(placeCount / sizeBase), capped at sizeCap. */
    size: 2,
    sizeCap: 3,
    /** × vibe strength 0..1 for the chosen vibe. */
    vibe: 8,
    /** 아무거나: × share of the six everyday vibes the area is strong in (≥ 0.5). */
    variety: 6,
    age: 9,
    budgetMatch: 6,
    budgetStep: 2,
    /** Per event active on the meeting day near the place, capped. */
    event: 2,
    eventMax: 4,
    /** Only 붐빔 costs points; 보통/약간 붐빔 are neutral (a lively area is fine for a meetup). */
    busy: 8,
  },
  /** Picks: at most this many generated places in the final 3; at least one tier-1 place when one passes the gate. */
  maxAutoPicks: 1,
  /** Typical Seoul hotspot population share by age (%) and spread, to read live ratios as "high/low". */
  ageBaseline: { "10": { mean: 7, spread: 4 }, "20": { mean: 22, spread: 8 }, "30": { mean: 18, spread: 5 }, "40+": { mean: 48, spread: 12 } },
  /** Teens: places whose character is drinking are filtered out; late evening counts from this hour. */
  teenLateHour: 22,
  /** Rain or snow forecast (stage 26): outdoor-only places (parks, riversides, mountains) lose this many minutes. */
  rainOutdoor: 8,
  noveltyBonus: 3,
  /** Area size reference: 80 restaurants + cafes within 500 m = 0 size points. */
  sizeBase: 80,
  /** Card minutes add station access + platform wait (checklist R8): shown as "약 N분". */
  accessMin: 4,
  noveltyTopN: 10,
  /** Novelty (and the 새로운 곳 tag) only when this week has at least this many shares to rank. */
  noveltyMinShares: 30,
  crowdFetchTopN: 10,
  /** timeFit penalties (minutes). Day-only places after closing, in their last hour, and on rest days. */
  time: { defaultCloseHour: 18, afterClose: 20, lastHour: 6, restDay: 40 },
  diversify: { pool: 15, sameDistrict: 6, similarVibes: 4 },
  dartTopN: 10,
  /** Meet Map k-anonymity threshold. */
  meetMapMinCount: 3,
  /** Plan: walking speed between stops and search radius. */
  planRadiusM: 700,
  planSpares: 2,
  /** V5-1: starting from a point (home, work, GPS) → up to this many stations within a walk (the closest always counts). */
  near: { stations: 3, maxMeters: 1500, searchMaxMeters: 3000 },
  /**
   * V5-2: bus-inclusive ODsay routes for the final picks only (daily ODsay quota). A leg is checked when the area
   * sits away from its station or the rail trip is long; the bus time replaces it only when clearly faster.
   */
  bus: { minWalkIn: 6, minLeg: 30, minGain: 4, maxCalls: 12 },
  /**
   * V5-3: 번화가 away from the subway as candidates when their nearest station is within maxStationM. Up to walkMaxM
   * it is a walk; beyond that the shorter of the walk and a bus estimate (busWait + meters / busMetersPerMin).
   */
  hubs: { maxStationM: 2500, walkMaxM: 1000, busWait: 7, busMetersPerMin: 220, sameAsM: 700 },
} as const;

export const CROWD_LABEL: Record<CrowdLevel, string> = { 1: "여유", 2: "보통", 3: "약간 붐빔", 4: "붐빔" };
export const CROWD_FROM_LABEL: Record<string, CrowdLevel> = { 여유: 1, 보통: 2, "약간 붐빔": 3, 붐빔: 4 };

export const VIBE_LABEL: Record<VibeQuery, string> = {
  any: "아무거나",
  date: "데이트",
  drink: "술",
  cafe: "카페",
  food: "맛집",
  walk: "산책",
  culture: "문화",
  shop: "쇼핑",
  play: "놀거리",
  sport: "운동",
  exp: "체험",
};

export const VIBE_REASON: Record<VibeQuery, string> = {
  any: "",
  date: "데이트하기 좋아요",
  drink: "한잔하기 좋아요",
  cafe: "카페가 많아요",
  food: "맛집이 많아요",
  walk: "걷기 좋아요",
  culture: "볼거리가 있어요",
  shop: "쇼핑하기 좋아요",
  play: "",
  sport: "",
  exp: "",
};

/** Station name aliases users type → graph keys. */
export const STATION_ALIAS: Record<string, string> = {
  이수: "총신대입구",
  불암산: "당고개",
  동대문역사공원: "동대문역사문화공원",
  홍대: "홍대입구",
  건대: "건대입구",
  서울대: "서울대입구",
  고터: "고속터미널",
  용인중앙시장: "운동장·송담대", // renamed (Everline)
};

const C = (code: "FD6" | "CE7" | "AT4" | "CT1", label: string, keyword?: string): SlotKind => ({ type: "category", code, label, keyword });
const K = (keyword: string, label: string): SlotKind => ({ type: "keyword", keyword, label });

/** §7.3 slots by vibe. Slot 3 of any/date/culture may be replaced by a today's event. */
export const PLAN_SLOTS: Record<VibeQuery, SlotKind[]> = {
  any: [C("FD6", "식사"), C("CE7", "카페"), C("AT4", "구경")],
  date: [C("FD6", "식사"), C("CE7", "카페"), C("CT1", "구경")],
  drink: [C("FD6", "식사"), K("술집", "1차"), K("바", "2차")],
  cafe: [C("CE7", "카페"), C("AT4", "구경"), C("CE7", "디저트", "디저트")],
  food: [C("FD6", "식사"), C("CE7", "카페")],
  walk: [K("공원", "산책"), C("CE7", "카페"), C("FD6", "식사")],
  culture: [C("CT1", "전시"), C("CE7", "카페"), C("FD6", "식사")],
  shop: [K("편집숍", "쇼핑"), C("CE7", "카페"), C("FD6", "식사")],
  play: [C("FD6", "식사"), K("방탈출", "놀거리"), C("CE7", "카페")],
  sport: [C("FD6", "식사"), K("볼링장", "놀거리"), C("CE7", "카페")],
  exp: [C("FD6", "식사"), K("공방", "놀거리"), C("CE7", "카페")],
};
export const EVENT_CAN_REPLACE: VibeQuery[] = ["any", "date", "culture", "shop"];

/**
 * Age-specific plan slots (checklist stage 20). Overrides PLAN_SLOTS for that vibe; missing entries fall back.
 * Teens never get bar slots ("drink" maps to the teen "any" plan).
 */
export const PLAN_SLOTS_BY_AGE: Partial<Record<AgeGroup, Partial<Record<VibeQuery, SlotKind[]>>>> = {
  "10": {
    any: [C("FD6", "식사"), C("CE7", "카페"), K("보드게임카페", "놀거리")],
    date: [C("FD6", "식사"), C("CE7", "디저트", "디저트"), K("포토부스", "사진")],
    drink: [C("FD6", "식사"), K("코인노래방", "노래방"), C("CE7", "카페")],
  },
  "20": {
    any: [C("FD6", "식사"), K("감성카페", "카페"), C("AT4", "구경")],
    date: [C("FD6", "식사"), K("감성카페", "카페"), C("CT1", "전시")],
    drink: [C("FD6", "식사"), K("이자카야", "1차"), K("포차", "2차")],
  },
  "30": {
    any: [C("FD6", "식사"), C("CE7", "카페"), C("CT1", "전시")],
    drink: [C("FD6", "식사"), K("와인바", "1차"), K("칵테일바", "2차")],
  },
  "40+": {
    any: [K("한정식", "식사"), K("전통찻집", "찻집"), C("AT4", "구경")],
    food: [K("한정식", "식사"), K("전통찻집", "찻집")],
    drink: [K("한정식", "식사"), K("전통주점", "1차"), K("와인바", "2차")],
  },
};

/** Chains get a small penalty in plan slots (prefer local places). */
export const CHAIN_WORDS = ["스타벅스", "투썸", "이디야", "메가MGC", "메가커피", "빽다방", "컴포즈", "맥도날드", "버거킹", "롯데리아", "파리바게뜨", "할리스", "엔제리너스", "커피빈", "폴바셋", "KFC", "맘스터치", "서브웨이"];
