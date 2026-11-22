/** WGS84 → KMA forecast grid (Lambert conformal conic, 5 km), the formula published with the 단기예보 API. */
export function toKmaGrid(lat: number, lng: number): { nx: number; ny: number } {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
  const D = Math.PI / 180;
  const re = RE / GRID;
  const slat1 = SLAT1 * D, slat2 = SLAT2 * D, olon = OLON * D, olat = OLAT * D;
  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);
  let ra = Math.tan(Math.PI * 0.25 + lat * D * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let theta = lng * D - olon;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;
  return { nx: Math.floor(ra * Math.sin(theta) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5) };
}

/** Latest issued base (02,05,…,23 KST, available ~10 min after) for a KST Date-like clock. */
export function kmaBase(kst: { date: string; hour: number; minute: number }): { base_date: string; base_time: string } {
  const slots = [2, 5, 8, 11, 14, 17, 20, 23];
  const nowMin = kst.hour * 60 + kst.minute;
  const ok = slots.filter((h) => h * 60 + 10 <= nowMin);
  if (ok.length) return { base_date: kst.date.replaceAll("-", ""), base_time: `${String(ok[ok.length - 1]).padStart(2, "0")}00` };
  const d = new Date(`${kst.date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return { base_date: d.toISOString().slice(0, 10).replaceAll("-", ""), base_time: "2300" };
}
