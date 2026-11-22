/** Pure parsers for TourAPI detailIntro2 Korean text (tested). */
const WD: Record<string, number> = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };

/** "매주 화요일 ※ …" → [2]; "매주 월·화요일" → [1,2]; "연중무휴" → []. Unknown text → []. */
export function parseRestDays(text: string | undefined): number[] {
  if (!text || /연중\s*무휴/.test(text)) return [];
  const days = new Set<number>();
  for (const m of text.matchAll(/매주\s*([월화수목금토일](?:\s*[,·/]\s*[월화수목금토일])*)\s*요일/g)) {
    for (const ch of m[1].replace(/[\s,·/]/g, "")) days.add(WD[ch]);
  }
  return [...days].sort();
}

/** Latest closing hour mentioned ("09:00~17:00 … 09:00~18:30" → 18). Null when none. */
export function parseCloseHour(text: string | undefined): number | null {
  if (!text) return null;
  let best: number | null = null;
  for (const m of text.matchAll(/~\s*(\d{1,2}):(\d{2})/g)) {
    const h = Number(m[1]);
    if (h >= 12 && h <= 24 && (best === null || h > best)) best = h;
  }
  return best;
}
