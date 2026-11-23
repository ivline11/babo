import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { computeMetrics, type Row } from "@/lib/metrics";
import { db } from "@/lib/supabase";
import { usageToday } from "@/adapters/budget";

export const metadata: Metadata = { title: "지표", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function allowed(key: string | undefined) {
  if (!env.cronSecret || !key) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(env.cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const pct = (v: number | null) => (v == null ? "–" : `${(v * 100).toFixed(1)}%`);

export default async function Admin({ searchParams }: { searchParams: Promise<{ key?: string; days?: string }> }) {
  const sp = await searchParams;
  if (!allowed(sp.key)) notFound();
  const client = db();
  const days = Math.min(90, Math.max(1, Number(sp.days) || 30));
  if (!client) return <p className="p-6">Supabase가 연결되지 않았어요.</p>;
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data } = await client.from("analytics").select("anon_id,event,created_at").gte("created_at", since).limit(200000);
  const m = computeMetrics((data ?? []) as Row[]);
  const usage = await usageToday();

  const cards: [string, string, string][] = [
    ["방문자", String(m.users), "view 기준 기기 수"],
    ["활성화", pct(m.activation), "view → recommend (목표 50%)"],
    ["코스 열람", pct(m.recommendToPlan), "plan_open / recommend"],
    ["공유율", pct(m.shareRate), "share_create / recommend (가설 30%)"],
    ["공유당 열람", m.opensPerShare == null ? "–" : m.opensPerShare.toFixed(2), "share_open / share_create"],
    ["재추천", pct(m.ctaRate), "share_cta_click / share_open (가설 20%)"],
    ["D1", pct(m.d1.rate), `코호트 ${m.d1.cohort}`],
    ["D7", pct(m.d7.rate), `코호트 ${m.d7.cohort}`],
  ];
  return (
    <div className="px-5 py-6">
      <h1 className="text-xl font-extrabold">지표 · 최근 {days}일</h1>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {cards.map(([t, v, d]) => (
          <div key={t} className="rounded-2xl bg-card p-4">
            <p className="text-xs text-muted-foreground">{t}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{v}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{d}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-6 mb-2 text-sm font-bold">오늘 외부 API 호출 (상한 넘으면 추정값으로 전환)</h2>
      <ul className="space-y-1.5 text-sm">
        {usage.map((u) => {
          const pct = Math.round((u.count / u.cap) * 100);
          return (
            <li key={u.api} className="flex items-center gap-2">
              <span className="w-14 font-semibold">{u.api}</span>
              <span className="relative h-2 flex-1 rounded-full bg-muted">
                <span className={`absolute inset-y-0 left-0 rounded-full ${pct >= 80 ? "bg-destructive" : "bg-foreground"}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </span>
              <span className={`w-28 text-right tabular-nums ${pct >= 80 ? "font-bold text-destructive" : ""}`}>
                {u.count.toLocaleString()} / {u.cap.toLocaleString()}
              </span>
            </li>
          );
        })}
      </ul>
      <h2 className="mt-6 mb-2 text-sm font-bold">이벤트 수</h2>
      <table className="w-full text-sm">
        <tbody>
          {Object.entries(m.counts).map(([e, n]) => (
            <tr key={e} className="border-b border-border">
              <td className="py-1.5">{e}</td>
              <td className="py-1.5 text-right tabular-nums">{n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
