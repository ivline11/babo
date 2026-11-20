import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

let font: Promise<Buffer> | null = null;
export function ogFont() {
  return (font ??= fs.readFile(path.join(process.cwd(), "assets/fonts/Pretendard-Bold.otf")));
}

export const OG_SIZE = { width: 1200, height: 630 };
export { originColor } from "./hue";
