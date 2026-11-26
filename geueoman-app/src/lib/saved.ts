"use client";
/**
 * 찜 (checklist N1): places someone liked while browsing, kept on this device only (no login, nothing on our server —
 * Kakao's terms don't let us store their place records). Up to MAX_SAVED, newest first. Every screen reads the same
 * list through `useSaved`, and a change in one tab of the browser shows in the others.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { AreaTabId } from "@/engine/area";

export type SavedPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  url: string;
  tab: AreaTabId;
  sub: string | null;
  category: string;
  /** The area screen it was saved from: the 찜 tab there shows it, the 모든 찜 page groups by it. */
  areaId: string;
  areaLabel: string;
  savedAt: number;
};

const KEY = "gm_saved";
const EVENT = "gm-saved";
export const MAX_SAVED = 200;

let snapshot: SavedPlace[] | null = null;
const EMPTY: SavedPlace[] = [];

function load(): SavedPlace[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as SavedPlace[]) : [];
  } catch {
    return [];
  }
}

function getSnapshot(): SavedPlace[] {
  snapshot ??= load();
  return snapshot;
}

function subscribe(cb: () => void): () => void {
  const onChange = (e: Event) => {
    if (e instanceof StorageEvent && e.key !== KEY) return;
    snapshot = null;
    cb();
  };
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function save(list: SavedPlace[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
  } catch {
    /* private mode: the 찜 lasts until the page closes */
  }
  snapshot = list.slice(0, MAX_SAVED);
  window.dispatchEvent(new Event(EVENT));
}

/** The saved list and a toggle. `toggle` returns true when the place is now saved. */
export function useSaved() {
  const list = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  const has = useCallback((id: string) => list.some((p) => p.id === id), [list]);
  const toggle = useCallback((p: Omit<SavedPlace, "savedAt">): boolean => {
    const cur = getSnapshot();
    if (cur.some((x) => x.id === p.id)) {
      save(cur.filter((x) => x.id !== p.id));
      return false;
    }
    save([{ ...p, savedAt: Date.now() }, ...cur]);
    return true;
  }, []);
  const remove = useCallback((id: string) => save(getSnapshot().filter((x) => x.id !== id)), []);
  return { list, has, toggle, remove };
}
