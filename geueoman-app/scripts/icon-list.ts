/**
 * 1) public/icons/places/README.md: every image file the app looks for, generated from the tab definitions.
 * 2) src/lib/place-icon-files.json: the PNGs that actually exist, so the app never requests a missing one.
 * Runs before every build (prebuild). Run by hand after dropping new icons in: pnpm icons:list.
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AREA_TABS } from "../src/engine/area";
import { SPECIAL_ICON, SUB_ICON, TAB_ICON } from "../src/lib/placeIcons";

const dir = join(__dirname, "..", "public", "icons", "places");
mkdirSync(dir, { recursive: true });
const rows: string[] = [];
rows.push("| 파일 이름 | 뜻 | 지금 임시 이모지 |", "|---|---|---|");
rows.push(`| \`station.png\` | 지도 위 기준 역 | ${SPECIAL_ICON.station} |`);
rows.push(`| \`hot.png\` | 🔥 요즘 많이 언급되는 곳 (핀 모서리에 작게) | ${SPECIAL_ICON.hot} |`);
rows.push(`| \`event.png\` | 동선 속 행사·팝업 | ${SPECIAL_ICON.event} |`);
for (const t of AREA_TABS) {
  rows.push(`| \`tab_${t.id}.png\` | **${t.label}** 탭 (칩 그림이 없을 때 대신 씀) | ${TAB_ICON[t.id]} |`);
  for (const s of t.subs) rows.push(`| \`${t.id}_${s.id}.png\` | ${t.label} › ${s.label} | ${SUB_ICON[`${t.id}_${s.id}`] ?? ""} |`);
}
const count = rows.length - 2;
const md = `# 장소 아이콘 (${count}개)

이 폴더에 아래 이름 그대로 PNG를 넣으면 앱이 이모지 대신 그 그림을 씁니다. 없는 파일은 이모지로 남으니 한 번에 다 없어도 됩니다.
칩 그림이 없으면 그 탭 그림(\`tab_…\`)을 씁니다. 그러니 **탭 8개 + station·hot·event 3개만 먼저** 넣어도 전체가 바뀝니다.

## 규격
- **PNG, 256×256px, 투명 배경**
- 그림은 가운데, 사방 여백 약 12% (지도 핀 원 안에 들어감)
- 실제로 보이는 크기는 22~48px. 작아도 알아볼 수 있게 단순한 모양, 굵은 외곽선
- 세트 전체가 같은 스타일·같은 선 굵기·같은 색 팔레트
- 파일 이름은 소문자·밑줄 그대로 (\`food_meat.png\`)

## 목록
${rows.join("\n")}

> 이 파일은 \`pnpm icons:list\`가 만듭니다. 탭·칩을 추가하면 다시 실행하세요.
`;
writeFileSync(join(dir, "README.md"), md);
const present = readdirSync(dir).filter((f) => /^[a-z_]+\.png$/.test(f)).sort();
writeFileSync(join(__dirname, "..", "src", "lib", "place-icon-files.json"), JSON.stringify(present, null, 1) + "\n");
console.log(`wrote ${count} icon names → public/icons/places/README.md; ${present.length} images present`);
