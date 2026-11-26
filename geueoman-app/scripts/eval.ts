/**
 * Golden-set evaluation (checklist R1). Runs every query in tests/golden/queries.json through the engine
 * with a fixed clock and estimated crowd (no network), prints a table and writes tests/golden/results.md.
 *
 *   pnpm eval            # print + write results.md
 *   pnpm eval --json     # also write tests/golden/results.json (for diffing runs)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { candidates as hotspots, getGraph, stations } from "../src/lib/data";
import { recommend, type Clock, type EngineContext, type Query, type Recommendation } from "../src/engine";

type Golden = {
  id: string;
  origins: string[];
  vibe: Query["vibe"];
  when: keyof typeof CLOCKS;
  age?: Query["age"];
  budget?: Query["budget"];
  note?: string;
};

/** Fixed meeting times so results never depend on when the eval runs. */
const CLOCKS = {
  weekday_day: { hour: 14, weekday: 3 },
  weekday_eve: { hour: 19, weekday: 3 },
  weekend_day: { hour: 14, weekday: 6 },
  sat_eve: { hour: 19, weekday: 6 },
  weekend_eve: { hour: 19, weekday: 0 },
} satisfies Record<string, Clock>;

const VIBE = { any: "아무거나", date: "데이트", drink: "술", cafe: "카페", food: "맛집", walk: "산책", culture: "전시", shop: "쇼핑", play: "놀거리", sport: "운동", exp: "체험" } as const;
const WHEN = { weekday_day: "평일 낮", weekday_eve: "평일 저녁", weekend_day: "주말 낮", sat_eve: "토 저녁", weekend_eve: "일 저녁" } as const;

const dir = join(__dirname, "..", "tests", "golden");
const goldens = JSON.parse(readFileSync(join(dir, "queries.json"), "utf8")) as Golden[];
const graph = getGraph();

export function kind(r: Recommendation): string {
  const h = r.hotspot;
  if (h.auto) return "자동";
  return h.destTier ? `${h.destTier}등급` : "직접";
}

function describe(g: Golden): string {
  const extra = [g.age ? `${g.age === "40+" ? "40대+" : g.age + "대"}` : "", g.budget && g.budget !== "any" ? `예산${g.budget}` : ""].filter(Boolean);
  return `${g.origins.join("+")} · ${VIBE[g.vibe]} · ${WHEN[g.when]}${extra.length ? " · " + extra.join(" · ") : ""}`;
}

const rows: { g: Golden; recs: Recommendation[]; homes: Recommendation[] }[] = [];
for (const g of goldens) {
  const clock = CLOCKS[g.when];
  const ctx: EngineContext = { graph, hotspots, stations, clock, target: clock, weeklyTop: [] };
  const q: Query = {
    origins: g.origins.map((station) => ({ kind: "station", station })),
    when: "custom",
    vibe: g.vibe,
    budget: g.budget ?? "any",
    ...(g.age ? { age: g.age } : {}),
  };
  try {
    const r = recommend(ctx, q);
    rows.push({ g, recs: r.recommendations, homes: r.originPicks });
  } catch (e) {
    console.error(`${g.id}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}

const cell = (r?: Recommendation) => (r ? `${r.hotspot.label} (${kind(r)}, ${Math.max(...r.travel.map((t) => t.minutes))}분)` : "—");
const lines = [
  "# 평가 세트 결과",
  "",
  "> `pnpm eval`이 만든다. 고정 시각·추정 혼잡(네트워크 없음). 괄호 = (장소 종류, 가장 먼 사람 분).",
  "> 👤 R2: 마지막 칸에 1~5점 (5 = 바로 가고 싶다, 1 = 어색하다). 점수는 이 파일이 아니라 `ratings.json`에 남겨 다음 실행 때 지워지지 않게 한다.",
  "",
  "| id | 조건 | 1위 | 2위 | 3위 | 1위 이유 | 각자 출발점 |",
  "|---|---|---|---|---|---|---|",
  ...rows.map(({ g, recs, homes }) => `| ${g.id} | ${describe(g)} | ${cell(recs[0])} | ${cell(recs[1])} | ${cell(recs[2])} | ${recs[0]?.reasons.join(" · ") ?? ""} | ${homes.map((h) => `${h.hotspot.label} (${h.originSpot!.originLabel})`).join(", ") || "—"} |`),
];

// Summary numbers that the R stage tracks automatically (the human rating is R2).
const all = rows.flatMap((r) => r.recs);
const autoTop = rows.filter((r) => r.recs[0]?.hotspot.auto).length;
const multiAuto = rows.filter((r) => r.recs.filter((x) => x.hotspot.auto).length > 1).length;
const tier1 = rows.filter((r) => r.recs.some((x) => x.hotspot.destTier === 1)).length;
const summary = [
  "",
  "## 요약",
  "",
  `- 쿼리 ${rows.length}개, 결과 ${all.length}곳`,
  `- 1위가 자동 생성 장소: ${autoTop}개`,
  `- 자동 생성이 2곳 이상인 결과: ${multiAuto}개`,
  `- 1등급 장소가 1곳 이상 포함: ${tier1}/${rows.length}`,
  `- 각자 출발점 카드가 있는 결과: ${rows.filter((r) => r.homes.length).length}/${rows.length}`,
];
lines.push(...summary);

writeFileSync(join(dir, "results.md"), lines.join("\n") + "\n");
if (process.argv.includes("--json")) {
  writeFileSync(
    join(dir, "results.json"),
    JSON.stringify(
      rows.map(({ g, recs }) => ({ id: g.id, picks: recs.map((r) => r.hotspot.id) })),
      null,
      1,
    ) + "\n",
  );
}
console.log(lines.join("\n"));
