"use client";
import { useState } from "react";
import type { IconRef } from "@/lib/placeIcons";

/** Brand image when the file exists in public/icons/places, otherwise the emoji (see src/lib/placeIcons.ts). */
export function PlaceIcon({ icon, size = 24, className }: { icon: IconRef; size?: number; className?: string }) {
  const [i, setI] = useState(0);
  const src = icon.files[i];
  if (!src) return <span className={className} aria-hidden>{icon.emoji}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} draggable={false} className={className} onError={() => setI((x) => x + 1)} />
  );
}
