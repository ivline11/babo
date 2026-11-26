import { CONFIG } from "./config";

/** Card minutes (checklist R8): graph minutes + station access and platform wait. 0 stays 0 (already there). */
/** The longest trip as people see it (rail + the walk into the 번화가), for texts next to the bars. */
export function shownWorst(travel: { minutes: number; bus?: boolean }[]): number {
  return Math.max(0, ...travel.map(shownLeg));
}

/** One person's minutes as shown: ODsay bus routes (V5-2) already include walking and waiting. */
export function shownLeg(t: { minutes: number; bus?: boolean }): number {
  return t.bus ? t.minutes : shownMinutes(t.minutes);
}

export function shownMinutes(m: number): number {
  return m > 0 ? m + CONFIG.accessMin : 0;
}
