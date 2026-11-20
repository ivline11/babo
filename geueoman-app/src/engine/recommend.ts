import { CONFIG, VIBE_REASON } from "./config";
import { diversify, scoreAll, type EngineContext } from "./score";
import type { Query, Recommendation, Scored, Tag } from "./types";

/** Rule-based one-liners built only from computed numbers. */
export function reasons(r: Scored, q: Query, eventCount = 0): string[] {
  const out: string[] = [];
  const n = r.travel.length;
  if (n > 1) {
    const diff = Math.max(...r.travel.map((t) => t.minutes)) - Math.min(...r.travel.map((t) => t.minutes));
    out.push(diff <= 10 ? `이동 시간 차이 ${diff}분` : `가장 먼 사람도 ${r.worst}분`);
  } else {
    out.push(`${r.worst}분 거리`);
  }
  if (r.crowd.source === "live" && r.crowd.level && r.crowd.level <= 2) out.push(`지금 ${r.crowd.label}`);
  if (eventCount > 0) out.push(`오늘 행사 ${eventCount}개`);
  if (q.vibe !== "any" && r.vibeMatch) out.push(VIBE_REASON[q.vibe]);
  return out.slice(0, 2);
}

function tags(r: Scored, eventCount: number): Tag[] {
  const t: Tag[] = [];
  if (eventCount > 0) t.push("오늘 행사");
  if (r.crowd.source === "live" && r.crowd.level !== null && r.crowd.level <= 2) t.push("덜 붐빔");
  if (r.novelty > 0) t.push("새로운 곳");
  return t.slice(0, 2);
}

export type Finalized = { recommendations: Recommendation[]; ranked: Scored[] };

/** Full pipeline on an already-scored list (so services can rescore after crowd injection). */
export function finalize(ranked: Scored[], q: Query, eventCounts: Record<string, number> = {}): Recommendation[] {
  const picks = diversify(ranked, 3);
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

/** Dart: weighted random among top N (weight ∝ 1/rank²), reproducible with seed. */
export function dart(ranked: Scored[], seed: number): Scored {
  const pool = ranked.slice(0, CONFIG.dartTopN);
  const w = pool.map((_, i) => 1 / (i + 1) ** 2);
  const total = w.reduce((a, b) => a + b, 0);
  let x = rng(seed)() * total;
  for (let i = 0; i < pool.length; i++) {
    x -= w[i];
    if (x <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}
