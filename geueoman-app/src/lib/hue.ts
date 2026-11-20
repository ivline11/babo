const HUE = [12, 228, 152, 42, 262, 330];
/** Deterministic illustration colour per place (no photos: we have no licensed images). */
export function placeHue(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUE[h % HUE.length];
}

const DOT = ["#ff5a36", "#2f4bff", "#12b76a", "#f5b100", "#7a5af8", "#ec4899", "#0ea5e9", "#84cc16"];
/** Colour per origin (same order everywhere: inputs, bars, OG image). */
export const originColor = (i: number) => DOT[i % DOT.length];
