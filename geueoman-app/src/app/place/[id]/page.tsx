import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VIBE_LABEL } from "@/engine/config";
import { resolveTarget, tabForVibe, type Recommendation } from "@/engine";
import { areaById, kstClock } from "@/lib/data";
import { HOLIDAYS } from "@/lib/holidays";
import { formToParams, formToQuery, paramsToForm } from "@/lib/form";
import { encodeQuery } from "@/lib/schemas";
import { scoreForHotspots, toStoredQuery } from "@/services/recommend";
import { withLastTrains } from "@/services/lastTrains";
import { hotspotPoint } from "@/services/plan";
import { AreaView } from "@/components/AreaView";
import { areaService } from "@/services/area";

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
  if (form.origins.length) {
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

  // Route timeline starts at the meeting time; "지금" rounds up to the next half hour.
  const startMin = form.when === "now" ? Math.ceil((clock.hour * 60 + clock.minute) / 30) * 30 : target.hour * 60 + target.minute;
  const initialTab = tabForVibe(form.vibe);
  // First tab's list comes with the page (faster first paint); capped so a slow Kakao never holds the page.
  const [center, initialData] = await Promise.all([
    hotspotPoint(h),
    Promise.race([areaService(h, initialTab).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]),
  ]);

  return (
    <AreaView
      hotspot={{ id: h.id, label: h.label, district: h.district, station: h.stations[0] }}
      center={center}
      initialTab={initialTab}
      initialData={initialData && initialData.places.length ? initialData : undefined}
      travel={travel}
      lastTrains={lastTrains}
      queryId={queryId}
      startMin={startMin}
      backHref={form.origins.length ? `/r?${formToParams(form)}` : "/"}
      startHref={`/?${new URLSearchParams({ m: "area", area: h.id, al: h.label, ...(form.origins.length ? { o: form.origins.join(",") } : {}) })}`}
      vibe={form.vibe}
      budget={form.budget}
      age={form.age}
      date={target.date}
      origins={form.origins}
    />
  );
}
