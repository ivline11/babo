/** Content counts per area (checklist V6-6). No imports: score.ts and the data script both read it. */
/**
 * Chips counted per area for the recommendation (V6-6, scripts/build-content.ts): the kinds people pick a 번화가
 * for. Keyword chips only (the count is Kakao's total for that query near the area).
 */
export const CONTENT_COUNT_CHIPS = [
  "indoor.escape", "indoor.board", "indoor.karaoke", "indoor.arcade", "indoor.comic", "indoor.pc",
  "sport.bowling", "sport.screenball", "sport.screengolf", "sport.climbing", "sport.billiards", "sport.pingpong",
  "shop.select", "shop.vintage", "shop.props", "shop.dept", "shop.mall",
  "exp.craft", "exp.photo", "exp.fortune", "exp.animal",
  "culture.cinema", "culture.gallery", "culture.exhibit", "culture.stage",
] as const;

/** The count groups a vibe stands for ("group:play" = every 놀거리 chip counted). */
export const CONTENT_GROUP_OF_TAB: Record<string, string> = { indoor: "play", sport: "sport", shop: "shop", exp: "exp", culture: "culture" };
export const CONTENT_VIBES = ["play", "sport", "exp"] as const;
