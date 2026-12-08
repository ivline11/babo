import { expect, test } from "@playwright/test";

test("main flow: two stations → 3 places → area screen → share link → friend CTA", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.getByLabel(/^출발지 1/).fill("신촌");
  await page.getByLabel(/^출발지 2/).fill("잠실");
  await page.getByRole("button", { name: "만날 곳 찾기" }).click();

  await expect(page).toHaveURL(/\/r\?o=/);
  const cards = page.getByTestId("picks").locator("article");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("분");

  // Card opens the area screen (tabs + list), back returns to the results.
  await cards.first().getByRole("button", { name: "추천 동선 보기" }).click();
  await expect(page).toHaveURL(/\/place\/.+\?o=/);
  await expect(page.getByRole("navigation", { name: "분류" })).toBeVisible();
  await page.getByRole("link", { name: "뒤로" }).click();
  await expect(page).toHaveURL(/\/r\?o=/);
  await expect(cards).toHaveCount(3);

  // Select two cards and share (no Web Share in headless → link copied).
  await cards.nth(0).getByRole("button", { name: "공유할 곳으로 선택" }).click();
  await cards.nth(1).getByRole("button", { name: "공유할 곳으로 선택" }).click();
  await page.getByRole("button", { name: /공유하기 \(2\)/ }).click();
  const sheet = page.getByRole("dialog", { name: "공유하기" });
  await expect(sheet).toBeVisible();
  const url = await sheet.getByLabel("공유 링크").inputValue();
  // Stateless share id ("x…") proves the E2E server runs without the real database.
  expect(url).toMatch(/\/s\/x/);
  await sheet.getByRole("button", { name: /링크 복사/ }).click();
  await expect(page.getByRole("status")).toContainText("복사");

  // Friend opens the share link.
  await page.goto(new URL(url).pathname);
  await expect(page.getByRole("heading", { name: "우리 여기서 볼까?" })).toBeVisible();
  await expect(page.locator("li h2")).toHaveCount(2);
  await page.getByRole("link", { name: "우리도 만날 곳 찾기" }).click();
  await expect(page).toHaveURL(/from=share/);
  await expect(page.getByLabel(/^출발지 3/)).toBeFocused();

  expect(errors).toEqual([]);
});

test("dart lands on a place", async ({ page }) => {
  await page.goto("/r?o=홍대입구,강남");
  await expect(page.getByTestId("picks").locator("article")).toHaveCount(3);
  await page.getByRole("button", { name: /다트/ }).click();
  await expect(page.getByText("여기 당첨!")).toBeVisible({ timeout: 8000 });
  const dart = page.getByRole("dialog", { name: "다트" });
  await expect(dart.getByRole("button", { name: "다시 던지기" })).toBeVisible();
  await expect(dart.getByRole("button", { name: "공유하기" })).toHaveCount(0);
  await dart.getByRole("button", { name: "닫기" }).click();
  await expect(dart).toHaveCount(0);
  await page.getByRole("button", { name: /다트/ }).click();
  await expect(page.getByText("여기 당첨!")).toBeVisible({ timeout: 8000 });
  await dart.getByRole("button", { name: "추천 동선 보기" }).click();
  await expect(page).toHaveURL(/\/place\/.+\?o=/);
});

test("unknown station shows a Korean error", async ({ page }) => {
  await page.goto("/r?o=없는역");
  await expect(page.getByText("'없는역' 역을 찾을 수 없어요")).toBeVisible();
});

test("change vibe in place on the results screen", async ({ page }) => {
  await page.goto("/r?o=신촌,잠실");
  await expect(page.getByTestId("picks").locator("article")).toHaveCount(3);
  await page.getByRole("group", { name: "뭐할까 바꾸기" }).getByRole("button", { name: "술" }).click();
  await expect(page).toHaveURL(/v=drink/);
  await expect(page.getByTestId("picks").locator("article")).toHaveCount(3);
});

test("만날 동네 정했어: search an area and open its screen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "만날 곳 정했어" }).click();
  await page.getByRole("textbox", { name: "만날 동네" }).fill("연남");
  await page.getByRole("option", { name: /연남동/ }).click();
  await page.getByRole("button", { name: "연남동 둘러보기" }).click();
  await expect(page).toHaveURL(/\/place\/%EC%97%B0%EB%82%A8%EB%8F%99|\/place\/연남동/);
  await expect(page.getByRole("navigation", { name: "분류" })).toBeVisible();
  await expect(page.getByRole("link", { name: "출발역 넣고 이동시간 보기" })).toBeVisible();
});

test("area screen: empty map → tab → add a place → route built around it → reorder sheet", async ({ page }) => {
  await page.goto("/place/%EC%84%B1%EC%88%98%EC%B9%B4%ED%8E%98%EA%B1%B0%EB%A6%AC");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("뭐 할지 골라보세요")).toBeVisible();
  await page.getByRole("navigation", { name: "분류" }).getByRole("button", { name: /식사/ }).first().click();
  const add = page.getByRole("button", { name: /동선에 담기$/ }).first();
  await expect(add).toBeVisible({ timeout: 15000 });
  await add.click();
  // The cards switch to routes built around the picked place.
  await expect(page.getByRole("heading", { name: "고른 곳 기준 추천" })).toBeVisible();
  await expect(page.getByRole("button", { name: "이걸로" }).first()).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "이걸로" }).first().click();
  await page.getByRole("button", { name: /편집/ }).click();
  const sheet = page.getByRole("dialog", { name: "내 동선" });
  await expect(sheet.getByRole("button", { name: /순서 바꾸기/ }).first()).toBeVisible();
  expect(await sheet.locator("ol li").count()).toBeGreaterThanOrEqual(2);
  // 📌 pin and list tabs exist.
  await expect(sheet.getByRole("button", { name: /꼭 갈 곳으로 고정/ }).first()).toBeVisible();
  await sheet.getByRole("button", { name: "새 목록" }).click();
  await expect(sheet.getByRole("tab")).toHaveCount(2);
});

test("만날 곳 정했어: a 번화가 away from stations is searchable and opens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "만날 곳 정했어" }).click();
  await page.getByRole("textbox", { name: "만날 동네" }).fill("신부");
  await page.getByRole("option", { name: /신부/ }).first().click();
  await page.getByRole("button", { name: /둘러보기/ }).click();
  await expect(page).toHaveURL(/\/place\/hub-/);
  await expect(page.getByRole("navigation", { name: "분류" })).toBeVisible();
});
