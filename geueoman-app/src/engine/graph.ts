import { CONFIG, STATION_ALIAS } from "./config";
import type { Station } from "./types";

/** edges.json key for walking transfers between differently named stations ("A,B,minutes;…"). */
export const WALK_TRANSFER = "도보환승";

/** Node key = "station|line". */
export type Graph = {
  adj: Map<string, [string, number][]>;
  lines: Map<string, string[]>; // station → lines
};

export function buildGraph(edges: Record<string, string>, transferMin: number = CONFIG.transferMin): Graph {
  const adj = new Map<string, [string, number][]>();
  const lines = new Map<string, string[]>();
  const node = (k: string) => {
    let a = adj.get(k);
    if (!a) adj.set(k, (a = []));
    return a;
  };
  for (const [line, list] of Object.entries(edges)) {
    if (line === WALK_TRANSFER) continue;
    for (const item of list.split(";")) {
      const [a, b, t] = item.split(",");
      if (a === b) continue; // landing data has a few self-loops
      for (const st of [a, b]) {
        const ls = lines.get(st) ?? [];
        if (!ls.includes(line)) ls.push(line);
        lines.set(st, ls);
        node(`${st}|${line}`);
      }
      const m = Number(t);
      node(`${a}|${line}`).push([`${b}|${line}`, m]);
      node(`${b}|${line}`).push([`${a}|${line}`, m]);
    }
  }
  for (const [st, ls] of lines) {
    for (const x of ls) for (const y of ls) if (x !== y) node(`${st}|${x}`).push([`${st}|${y}`, transferMin]);
  }
  // Two stations with different names joined on foot (부산 동래: 동해선 ↔ 1·4호선): every line at one reaches every
  // line at the other in the walking minutes given (they already include the wait).
  for (const item of (edges[WALK_TRANSFER] ?? "").split(";").filter(Boolean)) {
    const [a, b, t] = item.split(",");
    const m = Number(t);
    for (const x of lines.get(a) ?? []) for (const y of lines.get(b) ?? []) {
      node(`${a}|${x}`).push([`${b}|${y}`, m]);
      node(`${b}|${y}`).push([`${a}|${x}`, m]);
    }
  }
  return { adj, lines };
}

export function resolveStationName(graph: Graph, input: string): string | null {
  const raw = input.trim();
  if (graph.lines.has(raw)) return raw; // "서울역" is the station's real name
  const s = raw.replace(/역$/, "");
  if (graph.lines.has(s)) return s;
  const alias = STATION_ALIAS[s];
  if (alias && graph.lines.has(alias)) return alias;
  return null;
}

/** Binary min-heap keyed by distance. */
class Heap {
  private a: [number, string][] = [];
  get size() {
    return this.a.length;
  }
  push(d: number, k: string) {
    const a = this.a;
    a.push([d, k]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): [number, string] {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Multi-source Dijkstra. sources: stations with an initial cost (e.g. walking time for GPS).
 * Returns station → minimum minutes over all its lines.
 */
export function dijkstra(graph: Graph, sources: { station: string; cost: number }[]): Map<string, number> {
  const dist = new Map<string, number>();
  const heap = new Heap();
  for (const s of sources) {
    for (const l of graph.lines.get(s.station) ?? []) {
      const k = `${s.station}|${l}`;
      if ((dist.get(k) ?? Infinity) > s.cost) {
        dist.set(k, s.cost);
        heap.push(s.cost, k);
      }
    }
  }
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (const [v, w] of graph.adj.get(u) ?? []) {
      const nd = d + w;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        heap.push(nd, v);
      }
    }
  }
  const byStation = new Map<string, number>();
  for (const [k, d] of dist) {
    const st = k.slice(0, k.indexOf("|"));
    if (d < (byStation.get(st) ?? Infinity)) byStation.set(st, d);
  }
  return byStation;
}

export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function walkMinutes(meters: number): number {
  return (meters / CONFIG.walkSpeed) * CONFIG.walkDetour;
}

/** k nearest stations to a point, with walking cost in minutes. */
export function nearestStations(stations: Station[], lat: number, lng: number, k: number = CONFIG.gpsCandidateStations) {
  return stations
    .map((s) => ({ station: s.name, district: s.district, meters: haversineM(lat, lng, s.lat, s.lng) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, k)
    .map((s) => ({ ...s, cost: walkMinutes(s.meters) }));
}

/**
 * First leg of the fastest path from `from` to `to`: the line you board, the next station on it,
 * and whether the trip needs a transfer. Null when unreachable or the same station.
 */
export function firstLeg(graph: Graph, from: string, to: string): { line: string; next: string; alight: string; transfers: number } | null {
  if (from === to) return null;
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const heap = new Heap();
  for (const l of graph.lines.get(from) ?? []) {
    dist.set(`${from}|${l}`, 0);
    heap.push(0, `${from}|${l}`);
  }
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (const [v, w] of graph.adj.get(u) ?? []) {
      const nd = d + w;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        prev.set(v, u);
        heap.push(nd, v);
      }
    }
  }
  let end: string | null = null;
  for (const l of graph.lines.get(to) ?? []) {
    const k = `${to}|${l}`;
    if (dist.has(k) && (end === null || dist.get(k)! < dist.get(end)!)) end = k;
  }
  if (!end) return null;
  const path: string[] = [];
  for (let cur: string | undefined = end; cur; cur = prev.get(cur)) path.unshift(cur);
  // Skip leading same-station transfers (the start node may sit on the "wrong" line).
  let i = 0;
  while (i + 1 < path.length && path[i].split("|")[0] === path[i + 1].split("|")[0]) i++;
  if (i + 1 >= path.length) return null;
  const [, line] = path[i].split("|");
  const [next] = path[i + 1].split("|");
  let transfers = 0;
  let alight = to;
  for (let j = i + 1; j < path.length; j++) {
    if (path[j].split("|")[0] === path[j - 1].split("|")[0]) {
      if (transfers === 0) alight = path[j].split("|")[0]; // where the first line is left
      transfers++;
    }
  }
  return { line, next, alight, transfers };
}
