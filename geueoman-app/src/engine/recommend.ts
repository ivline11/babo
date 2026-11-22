import { CONFIG, VIBE_REASON } from "./config";

const AGE_LABEL = { "10": "10대", "20": "20대", "30": "30대", "40+": "40대 이상" } as const;
import { diversify, scoreAll, type EngineContext } from "./score";
import type { Query, Recommendation, Scored, Tag } from "./types";

/** Rule-based one-liners built only from computed numbers. */
export function reasons(r: Scored, q: Query, eventCount = 0): string[] {
  const out: string[] = [];
  if (r.closed) out.push("약속 시간엔 문을 닫아요");
  else if (r.timePenalty && r.hotspot.closeHour) out.push(`${r.hotspot.closeHour}시에 닫아요`);
  const n = r.travel.length;
  if (n > 1) {
    const diff = Math.max(...r.travel.map((t) => t.minutes)) - Math.min(...r.travel.map((t) => t.minutes));
    out.push(diff <= 10 ? `이동 시간 차이 ${diff}분` : `가장 먼 사람도 ${r.worst}분`);
  } else {
    out.push(`${r.worst}분 거리`);
  }
  if (q.age && r.liveAgeShare != null) {
    const b = CONFIG.ageBaseline[q.age];
    if (r.liveAgeShare >= b.mean + b.spread / 2) out.push(`지금 ${AGE_LABEL[q.age]} 비율 높은 곳 (${Math.round(r.liveAgeShare)}%)`);
  }
  if (r.crowd.source === "live" && r.crowd.level && r.crowd.level <= 2) out.push(`지금 ${r.crowd.label}`);
  if (eventCount > 0) out.push(`오늘 행사 ${eventCount}개`);
  if (q.vibe !== "any" && r.vibeMatch) out.push(VIBE_REASON[q.vibe]);
  return out.slice(0, 2);
}

function tags(r: Scored, eventCount: number): Tag[] {
  const t: Tag[] = [];
  if (eventCount > 0) t.push("오늘 행사");
  if (r.crowd.source === "live" && r.crowd.level === 1) t.push("덜 붐빔"); // only live 여유, not 보통
  if (r.novelty > 0) t.push("새로운 곳");
  return t.slice(0, 2);
}

/**
 * Final 3. With novelty data: 1 safe pick (best score) + 2 new places (outside this week's top), diversified.
 * Without novelty data: plain diversified top 3.
 */
function pickMix(ranked: Scored[]): Scored[] {
  if (!ranked.some((r) => r.novelty > 0)) return diversify(ranked, 3);
  const [safe] = diversify(ranked, 1);
  if (!safe) return [];
  const others = ranked.filter((r) => r !== safe && r.hotspot.stations[0] !== safe.hotspot.stations[0]);
  const fresh = diversify([safe, ...others.filter((r) => r.novelty > 0)], 3).slice(1);
  const picks = [safe, ...fresh];
  if (picks.length < 3) {
    for (const r of diversify([...picks, ...others.filter((o) => !picks.includes(o))], 3)) if (!picks.includes(r)) picks.push(r);
  }
  return picks.slice(0, 3);
}

export type Finalized = { recommendations: Recommendation[]; ranked: Scored[] };

/** Full pipeline on an already-scored list (so services can rescore after crowd injection). */
export function finalize(ranked: Scored[], q: Query, eventCounts: Record<string, number> = {}): Recommendation[] {
  const picks = pickMix(ranked);
  const byId = new Map(ranked.map((r) => [r.hotspot.id, r]));
  return picks.map((r, i) => {
    const ec = eventCounts[r.hotspot.id] ?? 0;
    const rec: Recommendation = {
      hotspot: r.hotspot,
      rank: (i + 1) as 1 | 2 | 3,
      score: Math.round(r.score * 10) / 10,
      travel: r.travel,
      crowd: r.crowd,
      reasons: reasons(r, q, ec),
      tags: tags(r, ec),
    };
    if (i === 0 && r.crowd.level === 4) {
      const alts = r.hotspot.alternatives
        .map((id) => byId.get(id))
        .filter((a): a is Scored => !!a && a.crowd.level !== null)
        .sort((a, b) => a.crowd.level! - b.crowd.level! || a.score - b.score);
      if (alts[0] && alts[0].crowd.level! < 4) {
        rec.alternative = { hotspotId: alts[0].hotspot.id, label: alts[0].hotspot.label, crowdLevel: alts[0].crowd.level! };
      }
    }
    return rec;
  });
}

export function recommend(ctx: EngineContext, q: Query, eventCounts?: Record<string, number>): Finalized {
  const ranked = scoreAll(ctx, q);
  return { ranked, recommendations: finalize(ranked, q, eventCounts) };
}

/** Hotspot ids whose live crowd is worth fetching (top N after the first pass). */
export function crowdCandidates(ranked: Scored[]): string[] {
  return ranked
    .filter((r) => r.hotspot.seoulCitydataName)
    .slice(0, CONFIG.crowdFetchTopN)
    .map((r) => r.hotspot.id);
}

/** mulberry32 seeded PRNG. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dart index among n ranked options (weight ∝ 1/rank², top N only), reproducible with seed. */
export function dartIndex(n: number, seed: number): number {
  const m = Math.min(n, CONFIG.dartTopN);
  const w = Array.from({ length: m }, (_, i) => 1 / (i + 1) ** 2);
  let x = rng(seed)() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < m; i++) {
    x -= w[i];
    if (x <= 0) return i;
  }
  return m - 1;
}

/** Dart: weighted random among top N scored rows. */
export function dart(ranked: Scored[], seed: number): Scored {
  return ranked[dartIndex(ranked.length, seed)];
}
