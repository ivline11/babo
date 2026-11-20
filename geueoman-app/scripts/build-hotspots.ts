/**
 * One-time curation: data/hotspots.draft.json (landing AREAS) + Seoul city-data places
 * → data/hotspots.json. After this, edit data/hotspots.json directly (it is the reviewed source).
 * Coordinates are filled from data/subway/stations.json when it exists (scripts/build-stations.ts).
 * Run once only: pnpm tsx scripts/build-hotspots.ts — it OVERWRITES data/hotspots.json. For coordinates use scripts/fill-hotspot-coords.ts.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const draft = JSON.parse(fs.readFileSync(path.join(root, "data/hotspots.draft.json"), "utf8")) as {
  name: string; label: string; st: string; base: number; p: number; v: string; ag: number; alt: string[]; metro?: boolean;
}[];
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/subway/edges.json"), "utf8")) as Record<string, string>;
const stationsPath = path.join(root, "data/subway/stations.json");
const coords: Record<string, { lat: number; lng: number }> = fs.existsSync(stationsPath)
  ? Object.fromEntries(
      (JSON.parse(fs.readFileSync(stationsPath, "utf8")) as { name: string; lat: number; lng: number }[]).map((s) => [s.name, s]),
    )
  : {};

const graphStations = new Set<string>();
for (const l of Object.values(edges)) for (const it of l.split(";")) { const [a, b] = it.split(","); graphStations.add(a); graphStations.add(b); }

// Districts for the landing's Seoul areas (구 level).
const SEOUL_DISTRICT: Record<string, string> = {
  "홍대 관광특구": "마포구", 연남동: "마포구", 합정역: "마포구", 망원한강공원: "마포구", "신촌·이대역": "서대문구",
  성수카페거리: "성동구", 뚝섬역: "성동구", 서울숲공원: "성동구", 건대입구역: "광진구", 강남역: "강남구", 교대역: "서초구",
  역삼역: "강남구", 가로수길: "강남구", 압구정로데오거리: "강남구", 고속터미널역: "서초구", 사당역: "동작구",
  "잠실롯데타워·석촌호수": "송파구", 잠실새내역: "송파구", "이태원 관광특구": "용산구", 용산역: "용산구",
  "국립중앙박물관·용산가족공원": "용산구", 혜화역: "종로구", 익선동: "종로구", 북촌한옥마을: "종로구", "명동 관광특구": "중구",
  "종로·청계 관광특구": "종로구", "DDP(동대문디자인플라자)": "중구", 왕십리역: "성동구", 여의도: "영등포구",
  여의도한강공원: "영등포구", "영등포 타임스퀘어": "영등포구", 신림역: "관악구",
};

// Metro-area hotspot → [region, 시].
const METRO: Record<string, ["gyeonggi" | "incheon" | "other", string]> = {
  수원역: ["gyeonggi", "수원시"], 인계동: ["gyeonggi", "수원시"], 영통: ["gyeonggi", "수원시"], 망포: ["gyeonggi", "수원시"],
  성균관대: ["gyeonggi", "수원시"], 광교: ["gyeonggi", "수원시"], 동탄: ["gyeonggi", "화성시"], 병점: ["gyeonggi", "화성시"],
  오산: ["gyeonggi", "오산시"], 평택: ["gyeonggi", "평택시"], 평택지제: ["gyeonggi", "평택시"], 천안: ["other", "천안시"],
  두정: ["other", "천안시"], 아산: ["other", "아산시"], 온양온천: ["other", "아산시"], 판교: ["gyeonggi", "성남시"],
  정자: ["gyeonggi", "성남시"], 서현: ["gyeonggi", "성남시"], 수내: ["gyeonggi", "성남시"], 미금: ["gyeonggi", "성남시"],
  죽전: ["gyeonggi", "용인시"], 기흥: ["gyeonggi", "용인시"], 야탑: ["gyeonggi", "성남시"], 모란: ["gyeonggi", "성남시"],
  안양: ["gyeonggi", "안양시"], 범계: ["gyeonggi", "안양시"], 평촌: ["gyeonggi", "안양시"], 인덕원: ["gyeonggi", "안양시"],
  금정: ["gyeonggi", "군포시"], 산본: ["gyeonggi", "군포시"], 광명사거리: ["gyeonggi", "광명시"], 철산: ["gyeonggi", "광명시"],
  "안산 중앙": ["gyeonggi", "안산시"], "한양대 에리카": ["gyeonggi", "안산시"], 시흥대야: ["gyeonggi", "시흥시"],
  월곶: ["gyeonggi", "시흥시"], 소래포구: ["incheon", "남동구"], 부천: ["gyeonggi", "부천시"], 상동: ["gyeonggi", "부천시"],
  부평: ["incheon", "부평구"], 구월동: ["incheon", "남동구"], 주안: ["incheon", "미추홀구"], 인천: ["incheon", "중구(인천)"],
  동인천: ["incheon", "중구(인천)"], 계양: ["incheon", "계양구"], 송도: ["incheon", "연수구"], 인천대입구: ["incheon", "연수구"],
  청라: ["incheon", "서구(인천)"], 검단: ["incheon", "서구(인천)"], "김포 구래": ["gyeonggi", "김포시"], 의정부: ["gyeonggi", "의정부시"],
  회룡: ["gyeonggi", "의정부시"], "일산 라페스타": ["gyeonggi", "고양시"], 주엽: ["gyeonggi", "고양시"], 마두: ["gyeonggi", "고양시"],
  백석: ["gyeonggi", "고양시"], 화정: ["gyeonggi", "고양시"], 행신: ["gyeonggi", "고양시"], 대곡: ["gyeonggi", "고양시"],
  운정: ["gyeonggi", "파주시"], 금촌: ["gyeonggi", "파주시"], 구리: ["gyeonggi", "구리시"], 다산: ["gyeonggi", "남양주시"],
  별내: ["gyeonggi", "남양주시"], 미사: ["gyeonggi", "하남시"], 하남풍산: ["gyeonggi", "하남시"], 경기광주: ["gyeonggi", "광주시"],
  이천: ["gyeonggi", "이천시"], 춘천: ["other", "춘천시"], 남춘천: ["other", "춘천시"], 가평: ["gyeonggi", "가평군"],
  양평: ["gyeonggi", "양평군"],
};

/**
 * Extra Seoul city-data places (not in the landing list).
 * name = expected AREA_NM in the Seoul API — VERIFY against a real response (pnpm check:apis) and fix mismatches.
 * [name, label, station, district, vibes, price, baseCrowd, ageGroup(1 all / 2 young / 3 older)]
 */
type Extra = [string, string, string, string, string, 1 | 2 | 3, 1 | 2 | 3 | 4, 1 | 2 | 3];
const EXTRA: Extra[] = [
  ["강남 MICE 관광특구", "코엑스·삼성", "삼성", "강남구", "shop food culture", 2, 3, 1],
  ["동대문 관광특구", "동대문", "동대문", "중구", "shop food", 1, 3, 1],
  ["잠실 관광특구", "잠실", "잠실", "송파구", "shop food walk culture", 2, 4, 1],
  ["경복궁", "경복궁", "경복궁", "종로구", "culture walk date", 1, 3, 1],
  ["광화문·덕수궁", "광화문·덕수궁", "시청", "중구", "culture walk date", 2, 3, 1],
  ["보신각", "보신각", "종각", "종로구", "walk food", 2, 2, 1],
  ["서울 암사동 유적", "암사동 유적", "암사", "강동구", "culture walk", 1, 1, 1],
  ["창덕궁·종묘", "창덕궁·종묘", "종로3가", "종로구", "culture walk date", 1, 2, 1],
  ["가산디지털단지역", "가산디지털단지", "가산디지털단지", "금천구", "food shop", 1, 3, 1],
  ["고덕역", "고덕", "고덕", "강동구", "food", 1, 2, 1],
  ["구로디지털단지역", "구로디지털단지", "구로디지털단지", "구로구", "food drink", 1, 3, 1],
  ["구로역", "구로", "구로", "구로구", "food", 1, 2, 1],
  ["군자역", "군자", "군자", "광진구", "food drink", 1, 2, 2],
  ["대림역", "대림", "대림", "영등포구", "food drink", 1, 2, 1],
  ["동대문역", "동대문역", "동대문", "종로구", "food shop", 1, 3, 1],
  ["미아사거리역", "미아사거리", "미아사거리", "강북구", "food shop drink", 1, 2, 1],
  ["발산역", "발산", "발산", "강서구", "food drink", 1, 2, 1],
  ["삼각지역", "삼각지·용리단길", "삼각지", "용산구", "food drink cafe date", 2, 3, 2],
  ["서울대입구역", "서울대입구·샤로수길", "서울대입구", "관악구", "food drink cafe", 1, 3, 2],
  ["서울식물원·마곡나루역", "서울식물원·마곡", "마곡나루", "강서구", "walk culture cafe date", 1, 2, 1],
  ["서울역", "서울역", "서울역", "중구", "food shop", 2, 3, 1],
  ["선릉역", "선릉", "선릉", "강남구", "food drink", 2, 3, 3],
  ["성신여대입구역", "성신여대입구", "성신여대입구", "성북구", "food cafe drink shop", 1, 3, 2],
  ["수유역", "수유", "수유", "강북구", "food drink", 1, 2, 1],
  ["신논현역·논현역", "신논현·논현", "신논현", "강남구", "food drink", 2, 3, 3],
  ["신도림역", "신도림", "신도림", "구로구", "shop food", 2, 3, 1],
  ["양재역", "양재", "양재", "서초구", "food drink", 2, 2, 3],
  ["연신내역", "연신내", "연신내", "은평구", "food drink", 1, 2, 2],
  ["오목교역·목동운동장", "목동·오목교", "오목교", "양천구", "food shop", 2, 2, 1],
  ["이태원역", "이태원역", "이태원", "용산구", "food drink date", 3, 3, 2],
  ["장지역", "장지·가든파이브", "장지", "송파구", "shop food", 2, 2, 1],
  ["장한평역", "장한평", "장한평", "동대문구", "food", 1, 1, 1],
  ["천호역", "천호", "천호", "강동구", "food drink shop", 1, 3, 1],
  ["총신대입구(이수)역", "이수", "총신대입구", "동작구", "food drink", 1, 2, 1],
  ["충정로역", "충정로", "충정로", "서대문구", "food", 1, 2, 3],
  ["홍대입구역(2호선)", "홍대입구역", "홍대입구", "마포구", "food cafe drink shop", 2, 4, 2],
  ["회기역", "회기·경희대", "회기", "동대문구", "food drink", 1, 2, 2],
  ["가락시장", "가락시장", "가락시장", "송파구", "food", 1, 2, 3],
  ["광장(전통)시장", "광장시장", "종로5가", "종로구", "food drink", 1, 4, 1],
  ["김포공항", "김포공항", "김포공항", "강서구", "shop food", 2, 3, 1],
  ["노량진", "노량진", "노량진", "동작구", "food drink", 1, 2, 1],
  ["덕수궁길·정동길", "정동길", "시청", "중구", "walk culture date", 2, 2, 1],
  ["서촌", "서촌", "경복궁", "종로구", "cafe food walk date", 2, 3, 2],
  ["쌍문역", "쌍문", "쌍문", "도봉구", "food", 1, 2, 1],
  ["용리단길", "용리단길", "신용산", "용산구", "food drink cafe date", 2, 3, 2],
  ["이태원 앤틱가구거리", "이태원 앤틱가구거리", "녹사평", "용산구", "shop walk", 3, 1, 3],
  ["인사동", "인사동", "안국", "종로구", "culture shop cafe walk", 2, 3, 1],
  ["창동 신경제 중심지", "창동", "창동", "도봉구", "culture food", 1, 2, 1],
  ["청담동 명품거리", "청담", "청담", "강남구", "shop food date", 3, 2, 3],
  ["청량리 제기동 일대 전통시장", "청량리시장", "청량리", "동대문구", "food", 1, 3, 3],
  ["해방촌·경리단길", "해방촌·경리단길", "녹사평", "용산구", "food drink cafe date", 2, 2, 2],
  ["DMC(디지털미디어시티)", "DMC", "디지털미디어시티", "마포구", "food culture", 2, 2, 1],
  ["강서한강공원", "강서 한강공원", "개화", "강서구", "walk", 1, 1, 1],
  ["고척돔", "고척돔", "구일", "구로구", "culture", 2, 2, 1],
  ["광나루한강공원", "광나루 한강공원", "광나루", "강동구", "walk", 1, 1, 1],
  ["광화문광장", "광화문광장", "광화문", "종로구", "walk culture date", 1, 3, 1],
  ["난지한강공원", "난지 한강공원", "월드컵경기장", "마포구", "walk", 1, 1, 1],
  ["남산공원", "남산", "명동", "중구", "walk date culture", 1, 3, 1],
  ["노들섬", "노들섬", "노들", "용산구", "walk culture date", 1, 2, 2],
  ["뚝섬한강공원", "뚝섬 한강공원", "뚝섬유원지", "광진구", "walk date", 1, 2, 2],
  ["반포한강공원", "반포 한강공원", "고속터미널", "서초구", "walk date", 1, 3, 1],
  ["북서울꿈의숲", "북서울꿈의숲", "미아사거리", "강북구", "walk", 1, 1, 1],
  ["서리풀공원·몽마르뜨공원", "서리풀공원", "서초", "서초구", "walk", 1, 1, 1],
  ["서울광장", "서울광장", "시청", "중구", "walk culture", 1, 2, 1],
  ["서울대공원", "서울대공원", "대공원", "과천시", "walk culture", 1, 2, 1],
  ["아차산", "아차산", "아차산", "광진구", "walk", 1, 2, 1],
  ["양화한강공원", "양화 한강공원", "선유도", "영등포구", "walk date", 1, 1, 1],
  ["어린이대공원", "어린이대공원", "어린이대공원", "광진구", "walk", 1, 2, 1],
  ["월드컵공원", "월드컵공원", "월드컵경기장", "마포구", "walk", 1, 1, 1],
  ["응봉산", "응봉산", "응봉", "성동구", "walk", 1, 1, 1],
  ["이촌한강공원", "이촌 한강공원", "이촌", "용산구", "walk", 1, 1, 1],
  ["잠실종합운동장", "잠실종합운동장", "종합운동장", "송파구", "culture", 2, 3, 1],
  ["잠실한강공원", "잠실 한강공원", "잠실새내", "송파구", "walk", 1, 1, 1],
  ["잠원한강공원", "잠원 한강공원", "잠원", "서초구", "walk", 1, 1, 1],
  ["청계산", "청계산", "청계산입구", "서초구", "walk", 1, 2, 3],
  ["청와대", "청와대", "경복궁", "종로구", "culture walk", 1, 2, 1],
  ["북창동 먹자골목", "북창동", "시청", "중구", "food drink", 2, 2, 3],
  ["남대문시장", "남대문시장", "회현", "중구", "food shop", 1, 3, 1],
  ["신정네거리역", "신정네거리", "신정네거리", "양천구", "food", 1, 2, 1],
  ["잠실역", "잠실역", "잠실", "송파구", "shop food", 2, 4, 1],
  ["송리단길·호수단길", "송리단길", "석촌", "송파구", "food cafe date", 2, 3, 2],
  ["보라매공원", "보라매공원", "보라매공원", "동작구", "walk", 1, 1, 1],
  ["서대문독립공원", "서대문독립공원", "독립문", "서대문구", "walk culture", 1, 1, 1],
  ["올림픽공원", "올림픽공원", "올림픽공원", "송파구", "walk culture date", 1, 2, 1],
  ["홍제폭포", "홍제폭포", "홍제", "서대문구", "walk", 1, 1, 1],
  ["낙산공원·이화마을", "낙산공원", "혜화", "종로구", "walk date", 1, 2, 1],
  ["문래동", "문래창작촌", "문래", "영등포구", "food drink culture cafe date", 2, 2, 2],
  ["망원동", "망원시장·망리단길", "망원", "마포구", "food cafe date", 1, 3, 2],
  ["상수동", "상수", "상수", "마포구", "food drink cafe date", 2, 2, 2],
  ["을지로3가", "을지로·힙지로", "을지로3가", "중구", "food drink date", 2, 3, 2],
  ["노원역", "노원", "노원", "노원구", "food drink shop", 1, 2, 1],
  ["대학로", "대학로", "혜화", "종로구", "culture food date", 1, 3, 2],
];

const AGE: Record<number, Record<"10" | "20" | "30" | "40+", number>> = {
  0: { "10": 0.5, "20": 0.5, "30": 0.5, "40+": 0.5 },
  1: { "10": 0.6, "20": 0.6, "30": 0.6, "40+": 0.6 },
  2: { "10": 0.8, "20": 1, "30": 0.5, "40+": 0.2 },
  3: { "10": 0.1, "20": 0.5, "30": 1, "40+": 0.8 },
};

const slug = (s: string) => s.replace(/\s*\(수도권\)/, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase();

type Out = Record<string, unknown> & { id: string; name: string; stations: string[] };
const out: Out[] = [];
const seen = new Set<string>();

for (const a of draft) {
  const name = a.name.replace(/ \(수도권\)$/, "");
  const metro = METRO[name];
  if (a.metro && !metro) throw new Error(`metro region missing: ${name}`);
  if (!a.metro && !SEOUL_DISTRICT[a.name]) throw new Error(`district missing: ${a.name}`);
  out.push({
    id: slug(name), name, label: a.label, stations: [a.st],
    lat: coords[a.st]?.lat ?? null, lng: coords[a.st]?.lng ?? null,
    region: a.metro ? metro![0] : "seoul",
    district: a.metro ? metro![1] : SEOUL_DISTRICT[a.name],
    ...(a.metro ? {} : { seoulCitydataName: a.name }),
    vibes: a.v.split(" "),
    priceLevel: a.p,
    ageBias: AGE[a.ag],
    baseCrowd: a.base,
    alternatives: a.alt, // names for now, resolved to ids below
    curated: !a.metro, // metro-area tags are generic defaults from the landing page → review
  });
  seen.add(a.name);
}
for (const [name, label, st, district, v, p, base, ag] of EXTRA) {
  if (seen.has(name)) continue;
  seen.add(name);
  out.push({
    id: slug(name), name, label, stations: [st],
    lat: coords[st]?.lat ?? null, lng: coords[st]?.lng ?? null,
    region: district === "과천시" ? "gyeonggi" : "seoul", district, seoulCitydataName: name,
    vibes: v.split(" "), priceLevel: p, ageBias: AGE[ag], baseCrowd: base, alternatives: [], curated: true,
  });
}

// Resolve alternatives (names → ids), and add same-district walking-distance neighbours for places without any.
const byName = new Map(out.map((h) => [h.name, h]));
for (const h of out) {
  const alts = (h.alternatives as string[]).map((n) => byName.get(n)?.id).filter(Boolean) as string[];
  if (!alts.length && h.region === "seoul") {
    for (const o of out) if (o !== h && o.district === h.district && alts.length < 3) alts.push(o.id);
  }
  h.alternatives = alts;
}

const bad = out.filter((h) => h.stations.some((s) => !graphStations.has(s)));
if (bad.length) throw new Error("stations not in graph: " + bad.map((h) => `${h.name}→${h.stations}`).join(", "));
const ids = new Set(out.map((h) => h.id));
if (ids.size !== out.length) throw new Error("duplicate ids");

fs.writeFileSync(path.join(root, "data/hotspots.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`hotspots=${out.length} (seoul=${out.filter((h) => h.region === "seoul").length}, live-capable=${out.filter((h) => h.seoulCitydataName).length}, coords=${out.filter((h) => h.lat != null).length})`);
