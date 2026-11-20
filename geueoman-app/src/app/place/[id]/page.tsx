import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, TrainFront } from "lucide-react";
import { VIBE_LABEL } from "@/engine/config";
import { getGraph, hotspotById, hotspots } from "@/lib/data";
import { placeHue } from "@/lib/hue";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return hotspots.map((h) => ({ id: h.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = hotspotById.get(decodeURIComponent((await params).id));
  if (!h) return {};
  const title = `${h.label}에서 만나기`;
  const description = `${h.district} ${h.stations[0]}역 · ${h.vibes.map((v) => VIBE_LABEL[v]).join(", ")}. 친구들 출발역을 넣으면 ${h.label}까지 각자 몇 분인지 바로 보여줘요.`;
  return { title, description, openGraph: { title, description }, alternates: { canonical: `/place/${h.id}` } };
}

/** Area landing page for search traffic. Shows only curated facts (district, lines, vibe tags) — no invented ratings. */
export default async function PlacePage({ params }: Props) {
  const h = hotspotById.get(decodeURIComponent((await params).id));
  if (!h) notFound();
  const lines = h.stations.flatMap((s) => getGraph().lines.get(s) ?? []);
  const alts = h.alternatives.map((id) => hotspotById.get(id)).filter((a) => !!a);
  return (
    <div className="min-h-dvh px-5 pb-32">
      <header className="-mx-3 flex items-center gap-2 py-3">
        <Link href="/" aria-label="홈" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
      </header>
      <div className="flex items-center gap-3">
        <span className="size-12 rounded-2xl" style={{ background: `hsl(${placeHue(h.id)} 85% 58%)` }} />
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight">{h.label}</h1>
          <p className="text-sm text-muted-foreground">{h.district}</p>
        </div>
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-[15px]">
        <TrainFront className="size-4" /> {h.stations[0]}역 · {[...new Set(lines)].join(", ")}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {h.vibes.map((v) => (
          <span key={v} className="rounded-full bg-card px-3 py-1 text-sm">{VIBE_LABEL[v]}</span>
        ))}
      </div>
      <p className="mt-6 text-[15px] leading-relaxed text-foreground/80">
        친구들 출발역을 넣으면 {h.label}까지 각자 몇 분 걸리는지, 지금 붐비는지, 근처에서 뭘 하면 좋을지 한 번에 보여줘요.
      </p>
      {alts.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-bold">근처 다른 곳</h2>
          <ul className="flex flex-wrap gap-1.5">
            {alts.map((a) => (
              <li key={a.id}>
                <Link href={`/place/${a.id}`} className="inline-block rounded-full border border-border bg-card px-3 py-1.5 text-sm">{a.label}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Link href={`/?o=${encodeURIComponent(h.stations[0])}&add=1&from=place`} className="grid h-14 place-items-center rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground">
          여기 기준으로 추천받기
        </Link>
      </div>
    </div>
  );
}
