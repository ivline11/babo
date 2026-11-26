import { describe, expect, it, vi } from "vitest";
import type { Scored } from "@/engine";

const route = vi.fn();
vi.mock("@/adapters/odsay", () => ({ transitRoute: (...a: unknown[]) => route(...a) }));
const { withBusTimes } = await import("@/services/busTimes");
const { hotspots } = await import("@/lib/data");

const area = hotspots.find((h) => (h.walkIn ?? 0) >= 6)!;
const row = (minutes: number[]): Scored =>
  ({
    hotspot: area,
    travel: minutes.map((m, i) => ({ originLabel: `o${i}`, station: area.stations[0], minutes: m, source: "graph", from: "신촌", fromWalk: 0 })),
    worst: Math.max(...minutes),
    range: 0,
  }) as unknown as Scored;

describe("bus times for the picks (V5-2)", () => {
  it("replaces a leg only when a bus route is clearly faster", async () => {
    route.mockResolvedValueOnce({ totalMin: 20, transfers: 0, legs: [{ mode: "bus", minutes: 15 }] }); // 40 shown → 20
    route.mockResolvedValueOnce({ totalMin: 40, transfers: 0, legs: [{ mode: "bus", minutes: 30 }] }); // 34 shown → no gain
    const [r] = await withBusTimes([row([36, 30])], [area.id]);
    expect(r.travel[0]).toMatchObject({ minutes: 20, bus: true, source: "odsay" });
    expect(r.travel[1].bus).toBeUndefined();
    expect(r.travel[1].minutes).toBe(30);
  });

  it("ignores subway-only routes, places that were not picked and ODsay failures", async () => {
    route.mockReset();
    route.mockResolvedValue({ totalMin: 10, transfers: 0, legs: [{ mode: "subway", minutes: 10 }] });
    const [a] = await withBusTimes([row([40])], [area.id]);
    expect(a.travel[0].bus).toBeUndefined();
    route.mockResolvedValue(null);
    const [b] = await withBusTimes([row([40])], [area.id]);
    expect(b.travel[0].minutes).toBe(40);
    route.mockReset();
    const [c] = await withBusTimes([row([40])], ["someone-else"]);
    expect(route).not.toHaveBeenCalled();
    expect(c.travel[0].minutes).toBe(40);
  });
});
