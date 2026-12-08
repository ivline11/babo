import type { Companion } from "@/engine/types";

/** 누구랑 icons, drawn like the place icon set (ink outline, butter-yellow accent): that set has no people. */
export function WhoIcon({ who, size = 20, className }: { who: Companion; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#2a2732"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {who === "friends" && (
        <>
          <circle cx="8" cy="8" r="3.2" fill="#fff" />
          <circle cx="16.5" cy="8" r="3.2" fill="#ffd65c" />
          <path d="M2.5 19.5c0-3.4 2.3-5.3 5.5-5.3s5.5 1.9 5.5 5.3" />
          <path d="M16.8 14.3c2.9.1 4.7 2 4.7 5.2" />
        </>
      )}
      {who === "couple" && <path d="M12 20S3.5 15.2 3.5 9.3A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8.5 1.7C20.5 15.2 12 20 12 20Z" fill="#ffd65c" />}
      {who === "work" && (
        <>
          <rect x="3" y="7.5" width="18" height="12.5" rx="2.5" fill="#fff" />
          <path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5" />
          <path d="M3 13h18" />
          <rect x="10" y="11.2" width="4" height="3.6" rx="1" fill="#ffd65c" strokeWidth="2" />
        </>
      )}
      {who === "family" && (
        <>
          <path d="M5 10.5V20h14v-9.5" fill="#fff" />
          <path d="M3 11.5 12 4l9 7.5" />
          <path d="M9.8 20v-5.2h4.4V20" fill="#ffd65c" />
        </>
      )}
    </svg>
  );
}
