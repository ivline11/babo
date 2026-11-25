/**
 * Map/list icons for the area screen. Emoji are a stand-in (checklist B2): when the brand icon set is ready,
 * change only this file (return an <img>/SVG id instead of an emoji).
 */
import type { AreaTabId } from "@/engine/area";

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

const SUB_ICON: Record<string, string> = {
  korean: "🍚",
  meat: "🥩",
  japanese: "🍣",
  chinese: "🥟",
  western: "🍝",
  asian: "🍜",
  snack: "🍢",
  cafe: "☕",
  dessert: "🍰",
  bakery: "🥐",
  theme: "🐾",
  rooftop: "🌃",
  lp: "💿",
  pub: "🍻",
  dept: "🏬",
  mall: "🛍️",
  underground: "🚇",
  clothes: "👕",
  select: "🕶️",
  vintage: "🧥",
  props: "🪴",
  stationery: "✏️",
  beauty: "💄",
  popup: "✨",
  living: "🧺",
  arcade: "🕹️",
  comic: "📖",
  screenball: "⚾",
  screengolf: "⛳",
  climbing: "🧗",
  craft: "🎨",
  fortune: "🔮",
  animal: "🐱",
  spa: "♨️",
  nail: "💅",
  aquarium: "🐠",
  izakaya: "🏮",
  pocha: "🍶",
  hof: "🍺",
  wine: "🍷",
  bar: "🍸",
  park: "🌳",
  walk: "🚶",
  view: "🌇",
  market: "🛍️",
  sight: "🏯",
  bowling: "🎳",
  escape: "🔐",
  board: "🎲",
  karaoke: "🎤",
  claw: "🧸",
  gacha: "🎁",
  ps: "🎮",
  pc: "🖥️",
  pingpong: "🏓",
  billiards: "🎱",
  vr: "🥽",
  photo: "📸",
  cinema: "🎬",
  gallery: "🖼️",
  exhibit: "🏛️",
  stage: "🎭",
  books: "📚",
};

export const HOT_ICON = "🔥";
export const STATION_ICON = "🚉";

export function placeIcon(tab: AreaTabId, sub: string | null): string {
  return (sub && SUB_ICON[sub]) || TAB_ICON[tab];
}
