"use client";
import { rememberSpot } from "@/lib/here";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Map, Plus, Heart, LocateFixed } from "lucide-react";
import { StationInput } from "./StationInput";
import { StationNode } from "./Line";
import { canonicalOrigin, originStation } from "@/lib/origin";
import { REGION_LABEL, regionOfStation, regionsOf, type MetroRegion } from "@/lib/lines";
import { RegionPicker } from "./RegionPicker";
import { josa } from "@/engine/score";
import { INSTAGRAM_URL } from "@/lib/site";
import { formToParams, lastOrigins, paramsToForm, track, type FormState } from "@/lib/client";
import { cn } from "@/lib/utils";
import { IconTip, useFirstVisitTips } from "./IconTip";
import { SettingsLine } from "./MainOptions";
import { AreaPicker, type PickedArea } from "./AreaPicker";

export function MainForm({ search }: { search: string }) {
  const router = useRouter();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const [f, setF] = useState<FormState>(() => {
    const init = paramsToForm(params);
    const extra = params.get("add") === "1" || init.origins.length === 1 ? [""] : [];
    return {
      ...init,
      origins: init.origins.length ? [...init.origins, ...extra].slice(0, 8) : ["", ""],
    };
  });
  const [gpsBusy, setGpsBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tips = useFirstVisitTips();
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  const [invalid, setInvalid] = useState<number[]>([]);
  // Two ways in (checklist v2 D): find where to meet, or "만날 동네 정했어" → straight to that area's screen.
  const [mode, setMode] = useState<"find" | "area">(params.get("m") === "area" ? "area" : "find");
  const [area, setArea] = useState<PickedArea | null>(() => {
    const id = params.get("area");
    return id ? { id, label: params.get("al") ?? id } : null;
  });
  const [friends, setFriends] = useState(() => params.get("m") === "area" && !!params.get("o"));

  useEffect(() => track("view", { from: params.get("from") ?? "direct" }), [params]);
  // Prefill last time's stations when the URL brings none (after mount: localStorage isn't available on the server).
  useEffect(() => {
    if (params.get("o")) return;
    const saved = lastOrigins.get();
    if (saved.length)
      setF((s) =>
        s.origins.some((o) => o.trim())
          ? s
          : { ...s, origins: saved.length === 1 ? [...saved, ""] : saved },
      );
  }, [params]);

  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));
  const setOrigin = (i: number, v: string) =>
    set({ origins: f.origins.map((o, j) => (j === i ? v : o)) });
  const filled = f.origins.map((o) => o.trim()).filter(Boolean);

  async function gps() {
    if (!navigator.geolocation) return setMsg("이 기기에서는 위치를 쓸 수 없어요");
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        track("gps_allow");
        try {
          const r = await fetch("/api/nearest", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          });
          const d = await r.json();
          if (!r.ok) setMsg(d.error);
          else {
            // The fix stays in this tab only, for real routes from here (N2); the field keeps the station token.
            rememberSpot(d.token ?? d.station, pos.coords.latitude, pos.coords.longitude, "내 위치");
            // The first empty departure (else the first one); in "만날 곳 정했어" the departures open too.
            const at = Math.max(0, f.origins.findIndex((o) => !o.trim()));
            if (mode === "area") setFriends(true);
            setOrigin(at, d.token ?? d.station);
            setMsg(null);
            setToast("현재 위치를 출발지로 넣었어요");
          }
        } catch {
          setMsg("위치를 확인할 수 없어요");
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        track("gps_deny");
        setGpsBusy(false);
        setMsg("위치 권한이 꺼져 있어요. 역 이름을 입력해 주세요");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }

  // 지역 (수도권 · 부산 · 대구 · 광주 · 대전): separate subway networks, like a subway map's city tabs. Each field only
  // offers the region the other departures are in; mixing them never reaches the search.
  const used = mode === "find" || friends ? f.origins : [];
  const departureRegions = regionsOf(used);
  const mixed0 = departureRegions.length > 1;
  // The meetup's 지역 ("수도권 ▾"): follows the departures once there are some, else what the person picked.
  const [region, setRegion] = useState<MetroRegion>(() => regionsOf(f.origins)[0] ?? "capital");
  // Picked by hand → it stays, whatever is typed ("시청" alone would read as Seoul's); otherwise it follows the
  // departures (GPS, an address, a link).
  const [manualRegion, setManualRegion] = useState(false);
  const filledRegion = departureRegions[0];
  useEffect(() => {
    if (!manualRegion && filledRegion && departureRegions.length === 1) setRegion(filledRegion);
  }, [filledRegion, departureRegions.length, manualRegion]);
  // A departure outside the hand-picked 지역 counts as mixed too.
  const regions = manualRegion && departureRegions.length && !departureRegions.includes(region) ? [region, ...departureRegions] : departureRegions;
  const mixed = mixed0 || regions.length > 1;
  const [undo, setUndo] = useState<string[] | null>(null);
  const changeRegion = (r: MetroRegion) => {
    setRegion(r);
    setManualRegion(true);
    // Departures from another network can't meet by train: clear them, with a way back.
    if (f.origins.some((o) => o.trim() && regionOfStation(o) !== r)) {
      setUndo(f.origins);
      set({ origins: ["", ""] });
      setInvalid([]);
    } else setUndo(null);
  };
  const regionFor = (i: number) => regionsOf(used.filter((_, j) => j !== i))[0] ?? region;
  const mixedMsg = mixed
    ? (() => {
        const names = regions.map((r) => REGION_LABEL[r]).join("·");
        return `${names}${josa(names, "은", "는")} 같이 찾을 수 없어요`;
      })()
    : null;

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (mode === "area") return openArea();
    if (!filled.length) return setMsg("출발역을 입력해 주세요");
    if (mixed) return setInvalid(used.map((o, i) => (o.trim() && regionOfStation(o) !== regions[0] ? i : -1)).filter((i) => i >= 0));
    const bad = f.origins
      .map((o, i) => (o.trim() && !canonicalOrigin(o) ? i : -1))
      .filter((i) => i >= 0);
    setInvalid(bad);
    if (bad.length) return;
    const origins = filled.map((o) => canonicalOrigin(o)!);
    lastOrigins.set(origins);
    track("find_click", { n: origins.length, vibe: f.vibe });
    router.push(`/r?${formToParams({ ...f, origins })}`);
  }

  function openArea() {
    if (!area) return setMsg("만날 동네를 골라 주세요");
    const list = friends ? f.origins : [];
    const bad = list.map((o, i) => (o.trim() && !canonicalOrigin(o) ? i : -1)).filter((i) => i >= 0);
    setInvalid(bad);
    if (bad.length) return;
    const origins = list
      .map((o) => o.trim())
      .filter(Boolean)
      .map((o) => canonicalOrigin(o)!);
    if (origins.length) lastOrigins.set(origins);
    const qs = new URLSearchParams(formToParams({ ...f, origins }));
    if (!origins.length) qs.delete("o");
    track("area_browse", { area: area.id, n: origins.length });
    router.push(`/place/${encodeURIComponent(area.id)}${qs.size ? `?${qs}` : ""}`);
  }

  return (
    <form onSubmit={submit} className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 pt-5 pb-2">
        <h1 className="flex items-center gap-2 text-[20px] font-bold tracking-tight">
          <RouteMark />
          그어만
        </h1>
        <div className="flex items-center gap-1">
          {INSTAGRAM_URL && (
            <IconTip label="그어만 인스타그램" show={tips} above>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="그어만 인스타그램 (새 창)"
                className="grid size-11 place-items-center rounded-full hover:bg-muted active:bg-muted"
              >
                <InstagramMark />
              </a>
            </IconTip>
          )}
          {/* GPS start lives up here (owner 2026-11-26): it fills the first departure, or the first empty one. */}
          <IconTip label="현재 위치로 출발" show={tips} align="end">
            <button
              type="button"
              onClick={gps}
              disabled={gpsBusy}
              aria-label="현재 위치로 출발"
              className={cn("grid size-11 place-items-center rounded-full hover:bg-muted active:bg-muted", gpsBusy && "animate-pulse")}
            >
              <LocateFixed className="size-5" />
            </button>
          </IconTip>
          <IconTip label="찜 목록" show={tips}>
            <Link href="/saved" aria-label="찜 목록" className="grid size-11 place-items-center rounded-full hover:bg-muted active:bg-muted">
              <Heart className="size-5" />
            </Link>
          </IconTip>
          <IconTip label="만남 지도" show={tips}>
            <Link href="/map" aria-label="만남 지도" className="grid size-11 place-items-center rounded-full hover:bg-muted active:bg-muted">
              <Map className="size-5" />
            </Link>
          </IconTip>
        </div>
      </header>

      <main className="flex-1 space-y-8 px-5 pt-5 pb-36">
        <div
          className="grid grid-cols-2 rounded-2xl bg-muted p-1"
          role="tablist"
          aria-label="어떻게 찾을까"
        >
          {(
            [
              ["find", "어디서 만날까"],
              ["area", "만날 곳 정했어"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setMsg(null);
              }}
              className={cn(
                "h-11 rounded-xl text-[14px] font-bold",
                mode === m ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "find" ? (
          <section aria-labelledby="origins-h">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 id="origins-h" className="text-[12px] font-semibold text-muted-foreground">
                출발
              </h2>
              <RegionPicker value={region} onChange={changeRegion} />
            </div>
            {undo && (
              <p className="mb-2 flex items-center justify-between rounded-xl bg-card px-3.5 py-2 text-[13px]">
                {REGION_LABEL[region]}
                {josa(REGION_LABEL[region], "으로", "로")} 바꾸면서 출발지를 비웠어요
                <button
                  type="button"
                  onClick={() => {
                    set({ origins: undo });
                    setRegion(regionsOf(undo)[0] ?? region);
                    setManualRegion(false);
                    setUndo(null);
                  }}
                  className="font-bold text-pick-foreground"
                >
                  되돌리기
                </button>
              </p>
            )}
            {/* Route-map stack: each origin is a station node on one vertical track. */}
            <div className="relative">
              <span
                aria-hidden
                className="absolute top-[26px] bottom-[22px] left-[10px] w-[3px] rounded-full bg-foreground/15"
              />
              <ol className="space-y-2">
                {f.origins.map((o, i) => (
                  <li key={i} className="relative flex items-start gap-3">
                    <span className="relative z-10 flex h-[52px] w-[23px] shrink-0 items-center justify-center">
                      <StationNode station={originStation(o)} size={i === 0 ? 23 : 19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <StationInput
                        index={i}
                        value={o}
                        invalid={invalid.includes(i)}
                        region={regionFor(i)}
                        onChange={(v) => {
                          setOrigin(i, v);
                          if (invalid.includes(i)) setInvalid(invalid.filter((x) => x !== i));
                        }}
                        onRemove={
                          f.origins.length > 1 && i > 0
                            ? () => set({ origins: f.origins.filter((_, j) => j !== i) })
                            : undefined
                        }
                        autoFocus={params.get("add") === "1" && i === f.origins.length - 1}
                      />
                    </div>
                  </li>
                ))}
              </ol>
              {f.origins.length < 8 && (
                <button
                  type="button"
                  onClick={() => set({ origins: [...f.origins, ""] })}
                  className="relative z-10 mt-2 flex h-11 items-center gap-3 rounded-xl pr-3 text-[14px] font-semibold text-muted-foreground active:bg-muted"
                >
                  <span className="grid size-[23px] place-items-center rounded-full border-[2.5px] border-dashed border-foreground/30 bg-background">
                    <Plus className="size-3" strokeWidth={3} />
                  </span>
                  추가
                </button>
              )}
            </div>
          </section>
        ) : (
          <>
            <section aria-labelledby="area-h">
              <h2 id="area-h" className="mb-2.5 text-[12px] font-semibold text-muted-foreground">
                만날 동네
              </h2>
              <AreaPicker value={area} onChange={setArea} autoFocus={!area} region={region} />
            </section>
            {friends ? (
              <section aria-labelledby="origins-h">
                <h2
                  id="origins-h"
                  className="mb-2.5 text-[12px] font-semibold text-muted-foreground"
                >
                  각자 출발역{" "}
                  <span className="font-normal">(이동시간·막차 표시)</span>
                </h2>
                {/* Route-map stack: each origin is a station node on one vertical track. */}
                <div className="relative">
                  <span
                    aria-hidden
                    className="absolute top-[26px] bottom-[22px] left-[10px] w-[3px] rounded-full bg-foreground/15"
                  />
                  <ol className="space-y-2">
                    {f.origins.map((o, i) => (
                      <li key={i} className="relative flex items-start gap-3">
                        <span className="relative z-10 flex h-[52px] w-[23px] shrink-0 items-center justify-center">
                          <StationNode station={originStation(o)} size={i === 0 ? 23 : 19} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <StationInput
                            index={i}
                            value={o}
                            invalid={invalid.includes(i)}
                        region={regionFor(i)}
                            onChange={(v) => {
                              setOrigin(i, v);
                              if (invalid.includes(i)) setInvalid(invalid.filter((x) => x !== i));
                            }}
                            onRemove={
                              f.origins.length > 1 && i > 0
                                ? () => set({ origins: f.origins.filter((_, j) => j !== i) })
                                : undefined
                            }
                            autoFocus={params.get("add") === "1" && i === f.origins.length - 1}
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                  {f.origins.length < 8 && (
                    <button
                      type="button"
                      onClick={() => set({ origins: [...f.origins, ""] })}
                      className="relative z-10 mt-2 flex h-11 items-center gap-3 rounded-xl pr-3 text-[14px] font-semibold text-muted-foreground active:bg-muted"
                    >
                      <span className="grid size-[23px] place-items-center rounded-full border-[2.5px] border-dashed border-foreground/30 bg-background">
                        <Plus className="size-3" strokeWidth={3} />
                      </span>
                      추가
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <button
                type="button"
                onClick={() => setFriends(true)}
                className="flex h-11 items-center gap-2 text-[14px] font-semibold text-muted-foreground"
              >
                <Plus className="size-4" /> 출발역 추가{" "}
                <span className="font-normal">(선택)</span>
              </button>
            )}
          </>
        )}

        <SettingsLine f={f} set={set} />

        {mixedMsg && (
          <p role="status" className="flex items-start gap-2 rounded-xl bg-card px-4 py-3 text-sm">
            <span aria-hidden>🚇</span>
            {mixedMsg}
          </p>
        )}
        {msg && (
          <p
            role="alert"
            className="rounded-xl bg-muted px-4 py-3 text-sm"
            onClick={() => setMsg(null)}
          >
            {msg}
          </p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md bg-gradient-to-t from-background via-background to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="submit"
          className="h-14 w-full rounded-2xl bg-primary text-[16px] font-bold text-primary-foreground active:scale-[.99] disabled:bg-pick-border disabled:text-white disabled:active:scale-100"
          disabled={mixed || (mode === "find" ? !filled.length : !area)}
        >
          {mixed ? "같은 지역을 골라주세요" : mode === "find" ? "만날 곳 찾기" : area ? `${area.label} 둘러보기` : "동네 보기"}
        </button>
        <p className="-mb-2 text-center text-[11px] text-muted-foreground">
          <Link href="/privacy" className="inline-block px-3 py-2 underline-offset-2 hover:underline">
            개인정보 안내
          </Link>
        </p>
      </footer>
      {toast && (
        <div role="status" className="animate-pop-in fixed inset-x-0 bottom-32 z-30 mx-auto w-fit rounded-full bg-foreground px-4 py-2.5 text-sm font-semibold text-background">
          {toast}
        </div>
      )}
    </form>
  );
}

/** Instagram's camera in our own line style: ink outline, the lens is our butter-yellow station node. */
function InstagramMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" fill="var(--signal)" />
      <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Brand mark: two stations joined by a line. */
function RouteMark() {
  return (
    <svg width="30" height="16" viewBox="0 0 30 16" aria-hidden>
      <line
        x1="7"
        y1="8"
        x2="23"
        y2="8"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="7" cy="8" r="5" fill="var(--card)" stroke="currentColor" strokeWidth="3" />
      <circle cx="23" cy="8" r="5" fill="var(--signal)" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}
