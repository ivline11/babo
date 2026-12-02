import "server-only";
import { ImageResponse } from "next/og";

/**
 * App icon = the mark next to "그어만" on the main screen (owner 2026-12-02: official logo): two stops joined by a
 * line, the second one butter yellow. Same drawing as `src/app/icon.svg` (browser tab), on a full white square so
 * home-screen and maskable icons have no transparent corners.
 */
export async function brandIcon(size: number, padding = 0) {
  const inner = size - padding * 2;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff" }}>
        <svg width={inner} height={inner} viewBox="0 0 32 32">
          <line x1="7.5" y1="16" x2="24.5" y2="16" stroke="#2a2732" strokeWidth="3" strokeLinecap="round" />
          <circle cx="7.5" cy="16" r="4.6" fill="#ffffff" stroke="#2a2732" strokeWidth="2.6" />
          <circle cx="24.5" cy="16" r="4.6" fill="#ffd65c" stroke="#2a2732" strokeWidth="2.6" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
