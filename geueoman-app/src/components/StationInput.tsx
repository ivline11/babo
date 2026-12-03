"use client";
import { rememberSpot, spotFor } from "@/lib/here";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LocateFixed, MapPin, X } from "lucide-react";
import { LINE_COLORS, LINE_SHORT, LINE_STATIONS, lineColor, REGION_LABEL, regionOfLine, regionOfStation, resolveStation, searchStations, type MetroRegion } from "@/lib/lines";
import { cn } from "@/lib/utils";
import { LineBadges, StationNode } from "./Line";
import { isNearToken, parseOrigin } from "@/lib/origin";

type Found = { name: string; address: string; token: string; label: string; walkMin: number; spot?: { lat: number; lng: number } };
type Row =
  | { kind: "station"; name: string; match: [number, number] | null }
  | { kind: "line"; line: string }
  /** V5-1: look the typed text up as a place or address (apartment, office, school). */
  | { kind: "find"; q: string }
  | { kind: "place"; item: Found };

/**
 * Station combobox, searched locally over the 640-station index.
 * - Empty field: browse by line (호선 → that line's stations in route order).
 * - Typing: prefix, contains, alias (홍대 → 홍대입구) and 초성 (ㅅㅊ → 신촌); the list stays open even on an exact name.
 * - Keyboard ↑ ↓ Enter Esc; IME-safe; touch-safe (selection on pointerdown keeps focus).
 * - V5-1: "장소·주소로 찾기" turns home/work into the closest stations + walking minutes ("신촌+6/이대+11").
 *   Only that token is kept; the place name stays on screen in this component and is never sent anywhere else.
 */
export function StationInput({
  index,
  value,
  onChange,
  onRemove,
  onGps,
  gpsBusy,
  autoFocus,
  invalid,
  region,
}: {
  index: number;
  value: string;
  onChange: (v: string) => void;
  onRemove?: () => void;
  onGps?: () => void;
  gpsBusy?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  /**
   * 지역 of the other departures (수도권 · 부산 · 대구 · 광주 · 대전): only that network's stations, lines and places are
   * offered, since separate subway networks can't meet by train. null = anything.
   */
  region?: MetroRegion | null;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [composing, setComposing] = useState(false);
  const [browseLine, setBrowseLine] = useState<string | null>(null);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [found, setFound] = useState<{ q: string; items: Found[] | null; error?: string } | null>(null);
  const [placeName, setPlaceName] = useState<string | null>(null);
  // After a reload the name comes back from this tab's storage (src/lib/here.ts); GPS starts are "내 위치".
  useEffect(() => {
    if (!placeName && isNearToken(value)) {
      const s = spotFor(value);
      if (s) setPlaceName(s.name ?? "내 위치");
    }
  }, [value, placeName]);
  const near = isNearToken(value) ? parseOrigin(value) : null;
  // In a picked 지역, a name that also exists elsewhere means this region's station ("시청" in 부산 → "시청(부산)").
  const resolved = near
    ? null
    : (() => {
        const r = resolveStation(value);
        if (!region || !r || regionOfStation(r) === region) return r;
        return resolveStation(`${value.trim().replace(/역$/, "")}(${REGION_LABEL[region]})`) ?? r;
      })();
  const typing = value.trim().length > 0 && !near;
  const inRegion = (name: string) => !region || regionOfStation(name) === region;
  const rows: Row[] = useMemo(() => {
    if (found && found.q === value.trim() && found.items)
      return found.items.filter((item) => inRegion(item.token)).map((item) => ({ kind: "place" as const, item }));
    if (typing) {
      const hits = searchStations(value, 60)
        .filter((h) => inRegion(h.name))
        .map((h) => ({ kind: "station" as const, name: h.name, match: h.match }));
      const q = value.trim();
      const find = q.length >= 2 ? [{ kind: "find" as const, q }] : [];
      // Nothing matches as a station → the place search comes first.
      return hits.length ? [...hits.slice(0, 12), ...find] : find;
    }
    if (browseLine) return (LINE_STATIONS.get(browseLine) ?? []).map((name) => ({ kind: "station" as const, name, match: null }));
    return Object.keys(LINE_COLORS)
      .filter((l) => LINE_STATIONS.has(l) && (!region || regionOfLine(l) === region))
      .map((line) => ({ kind: "line" as const, line }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, typing, browseLine, found, region]);
  /** Empty field, no line opened yet: lines grouped by 지역 (only the region of the other departures when set). */
  const lineView = !typing && !browseLine && !(found && found.q === value.trim() && found.items);
  const lineGroups = (["capital", "busan", "daegu", "gwangju", "daejeon"] as MetroRegion[])
    .filter((r) => !region || r === region)
    .map((r) => ({ region: r, lines: Object.keys(LINE_COLORS).filter((l) => LINE_STATIONS.has(l) && regionOfLine(l) === r) }))
    .filter((g) => g.lines.length);
  const show = open && (lineView ? lineGroups.length > 0 : rows.length > 0);

  useEffect(() => setActive(0), [value, browseLine]);
  useEffect(() => {
    if (!typing) return;
    setBrowseLine(null);
  }, [typing]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  // The list closes on a tap outside it, not on blur (owner 2026-12-03): on a phone, "완료" only hides the keyboard
  // so the line list underneath can be seen; that must not close the list.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setBrowseLine(null);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  /** On touch screens, put the keyboard away so the station list it covered can be seen. */
  const hideKeyboard = () => {
    if (window.matchMedia("(pointer: coarse)").matches) inputRef.current?.blur();
  };

  const lookup = async (q: string) => {
    setFound({ q, items: null });
    try {
      const res = await fetch(`/api/start?q=${encodeURIComponent(q)}`);
      const d = (await res.json()) as { items?: Found[]; error?: string };
      if (!res.ok) return setFound({ q, items: null, error: d.error ?? "찾을 수 없어요" });
      setFound({ q, items: d.items ?? [], ...(d.items?.length ? {} : { error: "근처에 지하철역이 있는 곳을 못 찾았어요" }) });
      setOpen(true);
    } catch {
      setFound({ q, items: null, error: "지금은 찾을 수 없어요. 역 이름을 입력해 주세요" });
    }
  };

  const choose = (r: Row) => {
    if (r.kind === "find") return void lookup(r.q);
    if (r.kind === "place") {
      if (r.item.spot) rememberSpot(r.item.token, r.item.spot.lat, r.item.spot.lng, r.item.name);
      onChange(r.item.token);
      setPlaceName(r.item.name);
      setFound(null);
      setOpen(false);
      return;
    }
    if (r.kind === "line") {
      setBrowseLine(r.line);
      listRef.current?.scrollTo({ top: 0 });
      hideKeyboard();
      return;
    }
    onChange(r.name);
    setPlaceName(null);
    setOpen(false);
    setBrowseLine(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (composing || e.nativeEvent.isComposing) return; // let the Korean IME finish the syllable
    if (e.key === "ArrowDown" && rows.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % rows.length);
    } else if (e.key === "ArrowUp" && rows.length) {
      e.preventDefault();
      setActive((a) => (a - 1 + rows.length) % rows.length);
    } else if (e.key === "Enter" && show && (typing || (browseLine && !window.matchMedia("(pointer: coarse)").matches))) {
      e.preventDefault(); // pick instead of submitting the form
      choose(rows[active]);
    } else if (e.key === "Enter") {
      // Nothing typed: the phone's "완료" only puts the keyboard away (it used to pick 1호선).
      e.preventDefault();
      inputRef.current?.blur();
    } else if (e.key === "Escape") {
      if (browseLine) setBrowseLine(null);
      else setOpen(false);
    } else if (e.key === "Backspace" && !typing && browseLine) {
      setBrowseLine(null);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-[52px] flex-1 items-center gap-2 rounded-xl border bg-card pr-2 pl-3.5 transition-colors focus-within:border-foreground",
            invalid ? "border-destructive" : "border-border",
          )}
        >
          {near ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setPlaceName(null);
                setOpen(true);
              }}
              aria-label={`출발지 ${index + 1}: ${near[0].station} 근처, 걸어서 ${near[0].walk}분. 눌러서 바꾸기`}
              className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left"
            >
              <MapPin className="size-4 shrink-0 text-muted-foreground" />
              {/* The place stays readable; the station it walks to sits underneath in small type. */}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-tight font-semibold">{placeName ?? `${near[0].station} 근처`}</span>
                <span className="mt-0.5 flex items-center gap-1 text-[11px] leading-tight text-muted-foreground">
                  <span className="truncate">
                    {near[0].station}역 걸어서 {near[0].walk}분
                  </span>
                  <LineBadges station={near[0].station} size="xs" max={2} />
                </span>
              </span>
            </button>
          ) : (
          <input
            ref={inputRef}
            value={value}
            autoFocus={autoFocus}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={show}
            aria-controls={show ? listId : undefined}
            aria-activedescendant={show ? `${listId}-${active}` : undefined}
            aria-invalid={invalid || undefined}
            aria-label={`출발지 ${index + 1} (역·장소·주소)`}
            placeholder={index === 0 ? "신촌" : index === 1 ? "잠실" : "출발역"}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            onChange={(e) => {
              onChange(e.target.value);
              setFound(null);
              setOpen(true);
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={(e) => {
              // Focus moved to another field (Tab, the next departure) → close. Keyboard put away ("완료") or a tap
              // inside the list → keep it; a tap outside closes it (effect above).
              const next = e.relatedTarget as Node | null;
              if (next && !wrapRef.current?.contains(next)) {
                setOpen(false);
                setBrowseLine(null);
              }
              // Normalise aliases on blur: "홍대" → "홍대입구", "잠실역" → "잠실".
              if (resolved && resolved !== value) onChange(resolved);
            }}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground/50 focus-visible:outline-none"
          />
          )}
          {resolved && !near && <LineBadges station={resolved} />}
          {onRemove && (
            <button type="button" onClick={onRemove} aria-label="출발역 삭제" className="grid size-8 place-items-center rounded-full text-muted-foreground active:bg-muted">
              <X className="size-4" />
            </button>
          )}
        </div>
        {onGps && (
          <button
            type="button"
            onClick={onGps}
            aria-label="내 위치로 찾기"
            className={cn("grid size-[52px] shrink-0 place-items-center rounded-xl border border-border bg-card active:bg-muted", gpsBusy && "animate-pulse")}
          >
            <LocateFixed className="size-5" />
          </button>
        )}
      </div>

      {show && (
        <div className="absolute inset-x-0 top-[58px] z-30 overflow-hidden rounded-xl border border-border bg-card shadow-[0_12px_32px_-12px_rgba(23,25,29,.35)]">
          {!typing && (
            <div className="flex h-10 items-center gap-1.5 border-b border-border px-2 text-[12px] font-semibold text-muted-foreground">
              {browseLine ? (
                <button
                  type="button"
                  // Select on click, not pointerdown: a touch that starts a scroll must not pick a row (owner 2026-12-02).
                  // mousedown is cancelled so the input keeps focus (touch fires it too) and blur can't close the list first.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setBrowseLine(null); }}
                  className="flex items-center gap-1 rounded-md px-1.5 py-1 active:bg-muted"
                >
                  <ChevronLeft className="size-4" /> 호선 목록
                  <span className="ml-1 rounded-full px-1.5 text-[11px] font-bold text-white" style={{ background: lineColor(browseLine) }}>
                    {browseLine}
                  </span>
                </button>
              ) : (
                <span className="px-1.5">지하철역으로 고르기</span>
              )}
            </div>
          )}
          {region && (
            <p className="border-b border-border bg-muted/60 px-3.5 py-2 text-[12px] text-muted-foreground">
              {REGION_LABEL[region]} 역만 보여요
            </p>
          )}
          {lineView ? (
            // 지역 → its lines as chips that wrap to the screen width (수도권: 1호선 2호선 …, 부산, 대구, 광주, 대전).
            <div ref={listRef as unknown as React.Ref<HTMLDivElement>} className="max-h-[min(24rem,58dvh)] space-y-3 overflow-y-auto overscroll-contain p-3">
              {lineGroups.map((g) => (
                <section key={g.region} aria-label={REGION_LABEL[g.region]}>
                  <h4 className="mb-1.5 text-[12px] font-semibold text-muted-foreground">{REGION_LABEL[g.region]}</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {g.lines.map((line) => (
                      <button
                        key={line}
                        type="button"
                        // Select on click, not pointerdown: a touch that starts a scroll must not pick a row (owner 2026-12-02).
                        // mousedown is cancelled so the input keeps focus (touch fires it too) and blur can't close the list first.
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setBrowseLine(line); hideKeyboard(); }}
                        className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-background pr-3 pl-1.5 text-[13px] font-semibold active:bg-muted"
                      >
                        <span
                          className="inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11px] font-bold text-white"
                          style={{ background: lineColor(line) }}
                        >
                          {LINE_SHORT[line] ?? line}
                        </span>
                        {line.replace(/^(부산|대구|광주|대전)(?=\d)/, "")}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
          <ul ref={listRef} id={listId} role="listbox" className="max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain py-1">
            {rows.map((r, i) => (
              <li
                key={r.kind === "line" ? `L:${r.line}` : r.kind === "station" ? r.name : r.kind === "find" ? `F:${r.q}` : `P:${i}:${r.item.name}`}
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === active}
                // Select on click, not pointerdown: a touch that starts a scroll must not pick a row (owner 2026-12-02).
                // mousedown is cancelled so the input keeps focus (touch fires it too) and blur can't close the list first.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { choose(r); }}
                onPointerEnter={() => setActive(i)}
                className={cn("flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5", i === active && "bg-muted")}
              >
                {r.kind === "find" ? (
                  <>
                    <MapPin className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 text-[14px]">
                      <b className="font-semibold">‘{r.q}’</b> 장소·주소로 찾기
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </>
                ) : r.kind === "place" ? (
                  <>
                    <MapPin className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{r.item.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{r.item.address}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground">
                      {r.item.label.replace(/ 근처$/, "")}역
                      <br />
                      걸어서 {r.item.walkMin}분
                    </span>
                  </>
                ) : r.kind === "line" ? (
                  <>
                    <span
                      className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-[12px] font-bold text-white"
                      style={{ background: lineColor(r.line) }}
                    >
                      {LINE_SHORT[r.line] ?? r.line}
                    </span>
                    <span className="flex-1 text-[15px]">{r.line}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{LINE_STATIONS.get(r.line)?.length}개 역</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </>
                ) : (
                  <>
                    {browseLine ? <RouteDot color={lineColor(browseLine)} first={i === 0} last={i === rows.length - 1} /> : <StationNode station={r.name} size={14} />}
                    <span className="flex-1 text-[15px]">
                      <Highlight text={r.name} match={r.match} />
                    </span>
                    <LineBadges station={r.name} size="xs" />
                  </>
                )}
              </li>
            ))}
          </ul>
          )}
        </div>
      )}
      {found && (found.items === null || found.error) && (
        <p className="mt-1 pl-1 text-xs font-medium text-muted-foreground" role="status">
          {found.items === null && !found.error ? "찾는 중…" : found.error}
        </p>
      )}
      {invalid && <p className="mt-1 pl-1 text-xs font-medium text-destructive">역이나 장소를 목록에서 골라 주세요</p>}
    </div>
  );
}

/** Station dot on a continuous line, so a browsed line reads like a line map. */
function RouteDot({ color, first, last }: { color: string; first: boolean; last: boolean }) {
  return (
    <span aria-hidden className="relative -my-2.5 flex w-3.5 shrink-0 justify-center self-stretch">
      <span className="absolute w-[3px]" style={{ background: color, top: first ? "50%" : 0, bottom: last ? "50%" : 0 }} />
      <span className="relative my-auto size-3 rounded-full border-[3px] bg-card" style={{ borderColor: color }} />
    </span>
  );
}

function Highlight({ text, match }: { text: string; match: [number, number] | null }) {
  if (!match) return <>{text}</>;
  const [a, b] = match;
  return (
    <>
      {text.slice(0, a)}
      <b className="font-bold">{text.slice(a, b)}</b>
      {text.slice(b)}
    </>
  );
}
