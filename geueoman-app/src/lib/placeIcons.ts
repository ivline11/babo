/**
 * Place icons for the map, lists and the route bar.
 * Images: drop PNGs into public/icons/places/ (names in that folder's README.md), then `pnpm icons:list`
 * (also runs before every build). A missing file falls back to the emoji below, so the set can arrive bit by bit.
 */
import type { AreaTabId } from "@/engine/area";
import present from "./place-icon-files.json";

export const ICON_DIR = "/icons/places";
/** PNGs that exist (written by scripts/icon-list.ts), so missing ones are never requested. */
const HAVE = new Set<string>(present as string[]);
const file = (name: string) => (HAVE.has(name) ? [`${ICON_DIR}/${name}`] : []);

export const TAB_ICON: Record<AreaTabId, string> = {
  food: "🍚",
  cafe: "☕",
  drink: "🍺",
  shop: "🛍️",
  indoor: "🎮",
  exp: "🎨",
  outdoor: "🌳",
  culture: "🎬",
};

/** Emoji per chip, keyed "tab_sub" (sub ids repeat across tabs, e.g. cafe_cafe). */
export const SUB_ICON: Record<string, string> = {
  food_korean: "🍚",
  food_meat: "🥩",
  food_japanese: "🍣",
  food_chinese: "🥟",
  food_western: "🍝",
  food_asian: "🍜",
  food_snack: "🍢",
  cafe_cafe: "☕",
  cafe_dessert: "🍰",
  cafe_bakery: "🥐",
  cafe_theme: "🐾",
  drink_izakaya: "🏮",
  drink_pocha: "🍶",
  drink_hof: "🍺",
  drink_wine: "🍷",
  drink_rooftop: "🌃",
  drink_lp: "💿",
  drink_pub: "🍻",
  drink_bar: "🍸",
  shop_dept: "🏬",
  shop_mall: "🛍️",
  shop_underground: "🚇",
  shop_clothes: "👕",
  shop_select: "🕶️",
  shop_vintage: "🧥",
  shop_props: "🪴",
  shop_stationery: "✏️",
  shop_beauty: "💄",
  shop_popup: "✨",
  shop_books: "📚",
  shop_living: "🧺",
  indoor_escape: "🔐",
  indoor_board: "🎲",
  indoor_karaoke: "🎤",
  indoor_arcade: "🕹️",
  indoor_claw: "🧸",
  indoor_gacha: "🎁",
  indoor_comic: "📖",
  indoor_ps: "🎮",
  indoor_pc: "🖥️",
  indoor_vr: "🥽",
  indoor_bowling: "🎳",
  indoor_billiards: "🎱",
  indoor_pingpong: "🏓",
  indoor_screenball: "⚾",
  indoor_screengolf: "⛳",
  indoor_climbing: "🧗",
  exp_craft: "🎨",
  exp_photo: "📸",
  exp_fortune: "🔮",
  exp_animal: "🐱",
  exp_spa: "♨️",
  exp_nail: "💅",
  outdoor_park: "🌳",
  outdoor_walk: "🚶",
  outdoor_view: "🌇",
  outdoor_market: "🛒",
  outdoor_sight: "🏯",
  culture_cinema: "🎬",
  culture_gallery: "🖼️",
  culture_exhibit: "🏛️",
  culture_stage: "🎭",
  culture_aquarium: "🐠",
};

/** Map/UI marks that are not place kinds. */
export const SPECIAL_ICON = { hot: "🔥", station: "🚉", event: "🎪" } as const;
export const HOT_ICON = SPECIAL_ICON.hot;
export const STATION_ICON = SPECIAL_ICON.station;
export const EVENT_ICON = SPECIAL_ICON.event;

export type IconRef = { emoji: string; files: string[] };

/** Image files to try in order (chip → tab), then the emoji. */
export function placeIconRef(tab: AreaTabId, sub: string | null, event = false): IconRef {
  if (event) return { emoji: EVENT_ICON, files: file("event.png") };
  const key = sub ? `${tab}_${sub}` : null;
  return {
    emoji: (key && SUB_ICON[key]) || TAB_ICON[tab],
    files: [...(key ? file(`${key}.png`) : []), ...file(`tab_${tab}.png`)],
  };
}

export function specialIconRef(kind: keyof typeof SPECIAL_ICON): IconRef {
  return { emoji: SPECIAL_ICON[kind], files: file(`${kind}.png`) };
}

/** Emoji only (text contexts: share titles, aria). */
export function placeIcon(tab: AreaTabId, sub: string | null): string {
  return placeIconRef(tab, sub).emoji;
}

/**
 * Fills a DOM element with the first image that loads, else the emoji (for Kakao map overlays,
 * which are plain DOM). Missing files are remembered so each is requested once.
 */
const missing = new Set<string>();
export function paintIcon(el: HTMLElement, ref: IconRef, sizePx: number) {
  const files = ref.files.filter((f) => !missing.has(f));
  const tryNext = (i: number) => {
    if (i >= files.length) {
      el.textContent = ref.emoji;
      return;
    }
    const img = document.createElement("img");
    img.src = files[i];
    img.alt = "";
    img.width = sizePx;
    img.height = sizePx;
    img.draggable = false;
    img.onerror = () => {
      missing.add(files[i]);
      img.remove();
      tryNext(i + 1);
    };
    el.textContent = "";
    el.appendChild(img);
  };
  tryNext(0);
}
