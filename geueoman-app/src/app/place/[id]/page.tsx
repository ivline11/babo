import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VIBE_LABEL } from "@/engine/config";
import { resolveTarget, tabForVibe, type Recommendation } from "@/engine";
import { areaById, districtOf, kstClock, stationByName } from "@/lib/data";
import { HOLIDAYS } from "@/lib/holidays";
import { formToParams, formToQuery, paramsToForm } from "@/lib/form";
import { encodeQuery } from "@/lib/schemas";
import { scoreForHotspots, toStoredQuery } from "@/services/recommend";
import { withLastTrains } from "@/services/lastTrains";
import { hotspotPoint } from "@/services/plan";
import { AreaView } from "@/components/AreaView";
import { REGION_LABEL, regionOfStation } from "@/lib/lines";
import { ageForEngine } from "@/lib/form";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = areaById(decodeURIComponent((await params).id));
  if (!h) return {};
  const title = `${h.label}에서 뭐 하지`;
  const description = `${h.district} ${h.stations[0]}역 근처 식사·카페·술·놀거리·문화를 지도에서 한눈에. ${h.vibes.map((v) => VIBE_LABEL[v]).join(", ")}`;
  return { title, description, openGraph: { title, description }, alternates: { canonical: `/place/${h.id}` } };
}

/**
 * Area screen (checklist v2 B): opened from a result card, 각자 출발점, the dart, the meet map or search.
 * With origin params it also shows everyone's travel time and the routes; without them it is the plain area guide.
 */
export default async function PlacePage({ params, searchParams }: Props) {
  const h = areaById(decodeURIComponent((await params).id));
  if (!h) notFound();
  const sp = await searchParams;
  const usp = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const form = paramsToForm(usp);
  const clock = kstClock();
  const target = resolveTarget(form.when, form.at, clock, HOLIDAYS);

  let travel: Recommendation["travel"] | undefined;
  let lastTrains: Recommendation["lastTrains"];
  let queryId: string | undefined;
  // A 번화가 far from any station (V4 hub): no subway time or routes, just how far the nearest station is.
  const hubDist = h.id.startsWith("hub-") ? (districtOf(h.id)?.fromStationM ?? 0) : 0;
  const offRail = hubDist > 1500;
  const stationNote0 = offRail ? (hubDist <= 10_000 ? `가까운 역 ${h.stations[0]} · ${(hubDist / 1000).toFixed(1)}km` : "지하철로는 멀어요") : undefined;
  // 지역: departures from another subway network can't get here by train (서울 ↔ 부산 is KTX) — no bars, a short note.
  const areaRegion = regionOfStation(h.stations[0]);
  const otherRegion = form.origins.some((o) => regionOfStation(o) && regionOfStation(o) !== areaRegion);
  const stationNote = otherRegion && areaRegion ? `${REGION_LABEL[areaRegion]} 밖 출발지는 이동시간을 보여줄 수 없어요` : stationNote0;
  if (form.origins.length && !offRail && !otherRegion) {
    try {
      const q = formToQuery(form);
      const [row] = scoreForHotspots(q, [h.id]);
      if (row) {
        travel = row.travel;
        const [rec] = withLastTrains([{ hotspot: h, rank: 1, score: 0, travel: row.travel, crowd: row.crowd, reasons: [], tags: [] }], q, target);
        lastTrains = rec.lastTrains;
      }
      queryId = encodeQuery(toStoredQuery(q));
    } catch {
      /* unknown station etc. → plain area guide */
    }
  }

  const initialTab = tabForVibe(form.vibe);
  // Station = 🚉 marker and "역에서" distances; the map opens on the area's 번화가 (V3-1) when known.
  const st = stationByName.get(h.stations[0]);
  const areaPoint = await hotspotPoint(h);
  const center = st && !(h.id.startsWith("hub-") && (districtOf(h.id)?.fromStationM ?? 0) > 10_000) ? { lat: st.lat, lng: st.lng } : areaPoint;
  const district = districtOf(h.id);
  const view = district ? { lat: district.lat, lng: district.lng } : (areaPoint ?? center);

  return (
    <AreaView
      hotspot={{ id: h.id, label: h.label, district: h.district, station: h.stations[0], stationNote }}
      center={center}
      view={view}
      initialTab={initialTab}
      travel={travel}
      lastTrains={lastTrains}
      queryId={queryId}
      backHref={form.origins.length ? `/r?${formToParams(form)}` : "/"}
      startHref={`/?${new URLSearchParams({ m: "area", area: h.id, al: h.label, ...(form.origins.length ? { o: form.origins.join(",") } : {}) })}`}
      vibe={form.vibe}
      budget={form.budget}
      age={ageForEngine(form.age)}
      companion={form.companion}
      picks={form.picks ?? []}
      when={form.when}
      at={form.at}
      date={target.date}
      origins={form.origins}
    />
  );
}
