import { CONFIG, VIBE_REASON } from "./config";

const AGE_SUBJECT = { "10": "10대가", "20": "20대가", "30": "30대가", "40+": "40대 이상이" } as const;
import { TAB_BY_ID } from "./area";
import { CONTENT_COUNT_CHIPS, CONTENT_GROUP_OF_TAB } from "./content";
import { budgetLevel, contentKeys, diversify, samePlace, scoreAll, scoreRows, type EngineContext } from "./score";
import { shownMinutes, shownWorst } from "./minutes";
import type { Hotspot, Query, Recommendation, Scored, Tag } from "./types";

/** Facts behind a generated place: the counts that define the chosen vibe ("카페 160곳 · 술집 50곳"). */
export function areaFact(h: Hotspot, vibe: Query["vibe"]): string {
  const p = h.profile;
  if (!p) return "";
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

/**
 * V6-6: what the group asked for, counted around the 번화가 ("방탈출 12곳 · 노래방 31곳"). Picked chips first; for
 * 놀거리·운동·체험 the two most common kinds of the group. Empty when there is nothing to say.
 */
export function contentFact(h: Hotspot, q: Query): string {
  const keys = contentKeys(q);
  const c = h.contentCounts;
  if (!keys || !c) return "";
  const chips = keys[0].startsWith("group:")
    ? CONTENT_COUNT_CHIPS.filter((k) => CONTENT_GROUP_OF_TAB[k.split(".")[0]] === keys[0].slice(6))
        .filter((k) => (c[k] ?? 0) > 0)
        .sort((a, b) => (c[b] ?? 0) - (c[a] ?? 0))
        .slice(0, 2)
    : keys.filter((k) => (c[k] ?? 0) > 0).slice(0, 2);
  const label = (k: string) => {
    const [tab, sub] = k.split(".");
    return (TAB_BY_ID.get(tab as never)?.subs.find((s) => s.id === sub)?.label ?? sub).split("·")[0];
  };
  // 45 is Kakao's cap per search (scripts/build-content.ts): say "이상" instead of a made-up exact number.
  return chips.map((k) => `${label(k)} ${c[k]}곳${c[k] >= 45 ? " 이상" : ""}`).join(" · ");
}

/** Rule-based one-liners built only from computed numbers. */
export function reasons(r: Scored, q: Query, eventCount = 0): string[] {
  const out: string[] = [];
  if (r.closed) out.push("약속 시간엔 문을 닫아요");
  else if (r.timePenalty && r.hotspot.closeHour) out.push(`${r.hotspot.closeHour}시에 닫아요`);
  const n = r.travel.length;
  if (n > 1) {
    // Same numbers as the bars (they include the walk into the 번화가); `r.worst` is rail-only for fairness.
    out.push(r.range <= 10 ? `서로 ${r.range}분 차이` : `가장 먼 사람도 약 ${shownWorst(r.travel)}분`);
  } else {
    out.push(r.worst === 0 && !r.hotspot.walkIn ? "출발역 바로 앞" : `약 ${shownWorst(r.travel)}분 거리`);
  }
  // What they asked for, counted, comes right after the travel line (it is what tells the three cards apart).
  const content = contentFact(r.hotspot, q);
  if (content) out.push(content);
  if (eventCount > 0) out.push(`오늘 행사 ${eventCount}개`);
  if (q.age && r.liveAgeShare != null) {
    const b = CONFIG.ageBaseline[q.age];
    if (r.liveAgeShare >= b.mean + b.spread / 2) out.push(`지금 ${AGE_SUBJECT[q.age]} 많아요 (${Math.round(r.liveAgeShare)}%)`);
  }
  // Generated places state facts, never a judgement ("데이트하기 좋아요" on a station nobody would pick for a date).
  if (content) {
    /* the counts already say it */
  } else if (r.hotspot.auto) {
    const fact = areaFact(r.hotspot, q.vibe);
    if (fact) out.push(fact);
  } else if (q.vibe !== "any" && r.vibeMatch && VIBE_REASON[q.vibe]) out.push(VIBE_REASON[q.vibe]);
  if (r.crowd.source === "live" && r.crowd.level && r.crowd.level <= 2) out.push(r.crowd.level === 1 ? "지금 한산해요" : "지금 적당해요");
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
 * Without novelty data: plain diversified top 3. Either way (checklist R7): at most one generated place,
 * and at least one tier-1 destination when one passed the gate.
 */
function pickMix(ranked: Scored[]): Scored[] {
  return ensureTier1(novelMix(ranked), ranked);
}

function novelMix(ranked: Scored[]): Scored[] {
  if (!ranked.some((r) => r.novelty > 0)) return diversify(ranked, 3);
  // The safe pick is the best *usual* spot (novelty 0); the bonus must not turn it into a new one.
  const [safe] = diversify(ranked.filter((r) => r.novelty === 0), 1).concat(diversify(ranked, 1));
  if (!safe) return [];
  const others = ranked.filter((r) => r !== safe && !samePlace(r.hotspot, safe.hotspot));
  // The safe pick seeds the diversity check but is not guaranteed to come back first: drop it explicitly.
  const fresh = diversify([safe, ...others.filter((r) => r.novelty > 0)], 3)
    .filter((r) => r !== safe && !samePlace(r.hotspot, safe.hotspot))
    .slice(0, 2);
  const picks = [safe, ...fresh];
  if (picks.length < 3) {
    for (const r of diversify([...picks, ...others.filter((o) => !picks.includes(o))], 3)) if (!picks.some((p) => samePlace(p.hotspot, r.hotspot))) picks.push(r);
  }
  return picks.slice(0, 3);
}

function ensureTier1(picks: Scored[], ranked: Scored[]): Scored[] {
  if (picks.length < 3 || picks.some((p) => p.hotspot.destTier === 1)) return picks;
  const keep = picks.slice(0, 2);
  const fits = (r: Scored) => r.hotspot.destTier === 1 && !r.closed && !keep.some((k) => samePlace(k.hotspot, r.hotspot));
  // Replacing a "새로운 곳" pick: keep the novelty mix by preferring a 1등급 place that is new too.
  const t1 = (picks[2].novelty > 0 ? ranked.find((r) => fits(r) && r.novelty > 0) : undefined) ?? ranked.find(fits);
  if (!t1) return picks;
  return [...keep, t1].sort((a, b) => a.score - b.score);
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
      rank: i + 1,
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

export function recommend(ctx: EngineContext, q: Query, eventCounts?: Record<string, number>): Finalized & { originPicks: Recommendation[]; more: Recommendation[] } {
  const ranked = scoreAll(ctx, q);
  const recommendations = finalize(ranked, q, eventCounts);
  const homes = originPicks(ctx, q, recommendations, eventCounts);
  return { ranked, recommendations, originPicks: homes, more: morePicks(ranked, q, [...recommendations, ...homes], eventCounts) };
}

/**
 * Next candidates for "다른 데 보기" (swap one card without reloading): diversified from what is left after the
 * shown cards, same station never twice, still at most one generated place overall.
 */
export function morePicks(ranked: Scored[], q: Query, shown: Recommendation[], eventCounts: Record<string, number> = {}, n = CONFIG.morePicks): Recommendation[] {
  const ids = new Set(shown.map((r) => r.hotspot.id));
  const stations = new Set(shown.map((r) => r.hotspot.stations[0]));
  const autoShown = shown.some((r) => r.hotspot.auto);
  const rest = ranked.filter((r) => !ids.has(r.hotspot.id) && !stations.has(r.hotspot.stations[0]) && !r.closed && !(autoShown && r.hotspot.auto));
  return diversify(rest, n).map((r, i) => {
    const ec = eventCounts[r.hotspot.id] ?? 0;
    return { hotspot: r.hotspot, rank: 4 + i, score: Math.round(r.score * 10) / 10, travel: r.travel, crowd: r.crowd, reasons: reasons(r, q, ec), tags: tags(r, ec) };
  });
}

/**
 * "각자 출발점" cards: when someone's own station is already a destination (tier 1/2, open, fits the vibe and
 * budget), offer meeting there — one person travels, the other doesn't. Outside the fairness gate on purpose;
 * the travel bars show who pays. Never a generated place, never a duplicate of the main picks.
 */
export function originPicks(ctx: EngineContext, q: Query, shown: Recommendation[], eventCounts: Record<string, number> = {}): Recommendation[] {
  if (q.origins.length < 2) return [];
  const { origins, rows } = scoreRows(ctx, q);
  const lvl = budgetLevel(q.budget);
  const taken = new Set(shown.map((r) => r.hotspot.id));
  const takenStations = new Set(shown.map((r) => r.hotspot.stations[0]));
  const out: { row: Scored; origin: number }[] = [];
  origins.forEach((o, i) => {
    const home = o.sources[0]?.station;
    const best = rows
      .filter(
        (r) =>
          r.hotspot.destTier === 1 &&
          r.hotspot.stations.includes(home) &&
          !taken.has(r.hotspot.id) &&
          !takenStations.has(r.hotspot.stations[0]) &&
          !out.some((x) => x.row === r) &&
          !r.closed &&
          r.vibeMatch &&
          (lvl === null || Math.abs(r.hotspot.priceLevel - lvl) <= 1) &&
          r.worst <= CONFIG.maxTravelMin,
      )
      .sort((a, b) => b.dest - b.penalty - (a.dest - a.penalty) || a.hotspot.id.localeCompare(b.hotspot.id))[0];
    if (best) out.push({ row: best, origin: i });
  });
  return out
    .sort((a, b) => a.row.worst - b.row.worst || a.origin - b.origin)
    .slice(0, CONFIG.maxOriginPicks)
    .map(({ row, origin }, k) => {
      const label = origins[origin].label;
      const ec = eventCounts[row.hotspot.id] ?? 0;
      const others = row.travel.filter((_, j) => j !== origin);
      const far = others.reduce((a, b) => (b.minutes > a.minutes ? b : a));
      return {
        hotspot: row.hotspot,
        rank: shown.length + k + 1,
        score: Math.round(row.score * 10) / 10,
        travel: row.travel,
        crowd: row.crowd,
        reasons: [row.travel[origin].minutes <= (row.hotspot.walkIn ?? 0) ? (row.hotspot.walkIn ? `${label}에서 걸어서 ${row.hotspot.walkIn}분` : `${label}에서 바로`) : `${label}에서 약 ${shownMinutes(row.travel[origin].minutes)}분`, others.length === 1 ? `${far.originLabel}에서 약 ${shownMinutes(far.minutes)}분` : `가장 먼 사람도 약 ${shownMinutes(far.minutes)}분`],
        tags: tags(row, ec),
        originSpot: { originLabel: label },
      };
    });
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
