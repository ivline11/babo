import { TAB_BY_ID, type RouteStop } from "@/engine/area";
import { placeIconRef } from "@/lib/placeIcons";

export const stopIconRef = (r: Pick<RouteStop, "tab" | "sub" | "event">) => placeIconRef(r.tab, r.sub, !!r.event);
export const stopLabel = (r: Pick<RouteStop, "tab" | "event">) => (r.event ? "행사" : TAB_BY_ID.get(r.tab)!.label);
