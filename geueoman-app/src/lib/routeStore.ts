"use client";
/**
 * The group's routes for an area, on this device only (localStorage): several named lists ("1안", "비 오면" …),
 * one of them current. Old single-route data ({ stops }) is read as one list.
 */
import type { RouteStop } from "@/engine/area";
import { read, write } from "./client";

export type RouteList = { id: string; name: string; stops: RouteStop[] };
export type RouteBook = { lists: RouteList[]; current: string };

export const MAX_LISTS = 5;
const key = (areaId: string) => `gm_route:${areaId}`;
const newId = () => Math.random().toString(36).slice(2, 8);

export function loadBook(areaId: string): RouteBook {
  const raw = read<RouteBook | { stops: RouteStop[] } | null>(key(areaId), null);
  if (raw && "lists" in raw && raw.lists.length) return raw;
  const first: RouteList = { id: newId(), name: "1안", stops: raw && "stops" in raw ? raw.stops : [] };
  return { lists: [first], current: first.id };
}

export function saveBook(areaId: string, book: RouteBook) {
  write(key(areaId), book);
}

/** Next free default name: 1안, 2안 … */
export function nextName(book: RouteBook): string {
  for (let i = 1; ; i++) if (!book.lists.some((l) => l.name === `${i}안`)) return `${i}안`;
}

export function addList(book: RouteBook, name?: string, stops: RouteStop[] = []): RouteBook {
  const l: RouteList = { id: newId(), name: name ?? nextName(book), stops };
  // Over the limit, the oldest empty list makes room; otherwise the oldest list goes.
  let lists = [...book.lists, l];
  if (lists.length > MAX_LISTS) {
    const drop = lists.find((x) => !x.stops.length && x.id !== l.id) ?? lists[0];
    lists = lists.filter((x) => x !== drop);
  }
  return { lists, current: l.id };
}

/** A route received through a share link becomes a new list on this device ("가져오기"). */
export function importRoute(areaId: string, name: string, stops: RouteStop[]) {
  saveBook(areaId, addList(loadBook(areaId), name, stops));
}
