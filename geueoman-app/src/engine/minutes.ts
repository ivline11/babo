import { CONFIG } from "./config";

/** Card minutes (checklist R8): graph minutes + station access and platform wait. 0 stays 0 (already there). */
export function shownMinutes(m: number): number {
  return m > 0 ? m + CONFIG.accessMin : 0;
}
