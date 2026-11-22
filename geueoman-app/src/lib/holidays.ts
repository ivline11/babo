import holidaysJson from "../../data/holidays.json";

/** Public holidays (YYYY-MM-DD) from 한국천문연구원 특일 정보, refreshed yearly by `pnpm data:holidays`. */
export const HOLIDAYS: ReadonlySet<string> = new Set((holidaysJson as { date: string }[]).map((h) => h.date));
export const holidayName = (date: string) => (holidaysJson as { date: string; name: string }[]).find((h) => h.date === date)?.name;
