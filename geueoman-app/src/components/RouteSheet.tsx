"use client";
import { HScroll } from "./HScroll";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Footprints,
  GripVertical,
  MapPinned,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { MAX_LISTS, type RouteList } from "@/lib/routeStore";
import { needsBooking, type RouteLeg, type RouteStop } from "@/engine/area";
import type { Recommendation } from "@/engine/types";
import { PlaceIcon } from "./PlaceIcon";
import { stopIconRef, stopLabel } from "./routeIcons";

/**
 * "내 동선" sheet (checklist v2 F): the group's own list. Drag to reorder, walking minutes between stops,
 * "이 근처 더 보기" around any stop, one-tap suggested order. No clock times or stay lengths: the group decides
 * those. Last trains are shown when someone has to catch one.
 */
export function RouteSheet({
  lists,
  currentId,
  listOps,
  legs,
  lastTrains,
  busy,
  onReorder,
  onRemove,
  onClear,
  onSuggestOrder,
  onNearby,
  onPin,
  onPlanAround,
  onShare,
  onClose,
}: {
  /** Several named routes per area ("1안", "비 오면" …). */
  lists: RouteList[];
  currentId: string;
  listOps: {
    switchTo: (id: string) => void;
    add: () => void;
    rename: (id: string, name: string) => void;
    remove: (id: string) => void;
  };
  legs: RouteLeg[];
  lastTrains?: Recommendation["lastTrains"];
  busy: boolean;
  onReorder: (stops: RouteStop[]) => void;
  onRemove: (s: RouteStop) => void;
  onClear: () => void;
  onSuggestOrder: () => void;
  onNearby: (s: RouteStop) => void;
  /** 📌 toggle: this stop is a must-go anchor. */
  onPin: (s: RouteStop) => void;
  /** Jump to "고른 곳으로 짠 동선". */
  onPlanAround: () => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const sensors = useSensors(
    // Mouse and touch apart (a PointerSensor also fires on touch and fought with scrolling on phones): a mouse drags
    // after 6 px, a finger after holding the handle 180 ms, so a quick swipe still scrolls the sheet.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = legs.findIndex((l) => l.id === e.active.id);
    const to = legs.findIndex((l) => l.id === e.over!.id);
    onReorder(arrayMove(legs, from, to));
  };
  const totalWalk = legs.reduce((a, l, i) => a + (i > 0 ? l.walkMin : 0), 0);
  const trains = [...(lastTrains ?? [])].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="내 동선">
      <button
        type="button"
        aria-label="닫기"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-background px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:max-w-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">내 동선</h2>
            <p className="text-sm text-muted-foreground">
              {legs.length
                ? `${legs.length}곳 · 도보 ${totalWalk}분 · 꾹 눌러 순서 변경`
                : "아직 비어 있어요"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid size-10 place-items-center rounded-full bg-muted"
          >
            <X className="size-5" />
          </button>
        </div>

        <HScroll
          className="mt-3 flex items-center gap-1.5 pb-1"
          role="tablist"
          aria-label="내 목록"
        >
          {lists.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={l.id === currentId}
              onClick={() => l.id !== currentId && listOps.switchTo(l.id)}
              className={`flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-bold ${l.id === currentId ? "bg-pick text-pick-foreground" : "bg-muted"}`}
            >
              {l.name}
              <span className="font-normal opacity-70">{l.stops.length}</span>
            </button>
          ))}
          {lists.length < MAX_LISTS && (
            <button
              type="button"
              onClick={listOps.add}
              aria-label="새 목록"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-border"
            >
              <Plus className="size-4" />
            </button>
          )}
          <span className="flex-1" />
          <button
            type="button"
            aria-label="목록 이름 바꾸기"
            onClick={() => {
              const cur = lists.find((l) => l.id === currentId);
              const name = window.prompt("목록 이름", cur?.name ?? "")?.trim();
              if (name) listOps.rename(currentId, name);
            }}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
          >
            <Pencil className="size-4" />
          </button>
          {lists.length > 1 && (
            <button
              type="button"
              aria-label="이 목록 지우기"
              onClick={() => listOps.remove(currentId)}
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
            >
              <Trash2 className="size-4" />
            </button>
          )}
        </HScroll>

        {legs.length > 0 && (
          <button
            type="button"
            onClick={onPlanAround}
            className="mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-signal text-[14px] font-bold text-foreground"
          >
            <Sparkles className="size-4" /> 이 곳 기준으로 추천받기
          </button>
        )}
        {legs.length > 1 && (
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={onSuggestOrder}
              className="flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-semibold"
            >
              <Sparkles className="size-4" /> 순서 자동 정리
            </button>
            <button
              type="button"
              onClick={onClear}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground"
            >
              <Trash2 className="size-4" /> 비우기
            </button>
          </div>
        )}

        {!legs.length && (
          <p className="mt-6 rounded-2xl bg-muted p-5 text-center text-[14px]">
            목록에서 ＋ 눌러 담기
          </p>
        )}

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={legs.map((l) => l.id)} strategy={verticalListSortingStrategy}>
            <ol className="mt-4 space-y-1">
              {legs.map((l, i) => (
                <SortableStop
                  key={l.id}
                  leg={l}
                  index={i}
                  onRemove={onRemove}
                  onNearby={onNearby}
                  onPin={onPin}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>

        {trains.length > 0 && (
          <div className="mt-4 rounded-2xl bg-card p-4">
            <p className="text-sm font-bold">🌙 막차</p>
            <ul className="mt-1 space-y-0.5 text-sm">
              {trains.map((t) => (
                <li key={t.originLabel}>
                  <b>{t.originLabel}</b> 쪽 {t.approx ? "약 " : ""}
                  {t.time.replace(/^(2[4-9])/, (h) =>
                    String(Number(h) - 24).padStart(2, "0"),
                  )} · {t.line}
                  {t.approx ? "" : ` ${t.dest}행`}
                  {t.transfers > 0 && <span className="text-muted-foreground"> · 환승 있음</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          disabled={!legs.length || busy}
          onClick={onShare}
          className="mt-4 h-14 w-full rounded-2xl bg-primary text-[16px] font-bold text-primary-foreground disabled:bg-pick-border disabled:text-white"
        >
          {busy ? "만드는 중…" : "공유하기"}
        </button>
      </div>
    </div>
  );
}

function SortableStop({
  leg,
  index,
  onRemove,
  onNearby,
  onPin,
}: {
  leg: RouteLeg;
  index: number;
  onRemove: (s: RouteStop) => void;
  onNearby: (s: RouteStop) => void;
  onPin: (s: RouteStop) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: leg.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10" : ""}
    >
      {leg.walkMin > 0 && (
        <p className="flex items-center gap-1 py-1 pl-14 text-sm text-muted-foreground">
          <Footprints className="size-3.5" /> {index === 0 ? "역에서 " : ""}도보 {leg.walkMin}분
        </p>
      )}
      <div
        className={`flex items-center gap-2.5 rounded-2xl bg-card p-2.5 ${isDragging ? "shadow-xl ring-2 ring-foreground" : ""}`}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`${leg.name} 순서 바꾸기`}
          className="grid h-10 w-7 shrink-0 touch-none cursor-grab place-items-center text-muted-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-5" />
        </button>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-lg">
          <PlaceIcon icon={stopIconRef(leg)} size={26} />
        </span>
        <a href={leg.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
          <span className="block truncate font-bold">
            <span className="mr-1 text-muted-foreground tabular-nums">{index + 1}</span>
            {leg.name}
          </span>
          <span className="block text-sm text-muted-foreground">
            {stopLabel(leg)}
            {needsBooking(leg) && <span className="ml-1.5 rounded bg-signal px-1 text-[11px] font-bold text-foreground">예약 필요</span>}
          </span>
        </a>
        <button
          type="button"
          onClick={() => onPin(leg)}
          aria-pressed={!!leg.pinned}
          aria-label={leg.pinned ? `${leg.name} 고정 풀기` : `${leg.name} 꼭 갈 곳으로 고정`}
          className={`grid size-9 shrink-0 place-items-center rounded-full ${leg.pinned ? "bg-signal" : "opacity-40 active:bg-muted"}`}
        >
          📌
        </button>
        <button
          type="button"
          onClick={() => onNearby(leg)}
          aria-label={`${leg.name} 근처 더 보기`}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
        >
          <MapPinned className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onRemove(leg)}
          aria-label={`${leg.name} 빼기`}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
        >
          <X className="size-4" />
        </button>
      </div>
    </li>
  );
}
