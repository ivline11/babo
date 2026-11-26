import type { Metadata } from "next";
import { SavedList } from "@/components/SavedList";

export const metadata: Metadata = { title: "찜", robots: { index: false } };

/** 모든 찜 (checklist N1): everything saved on this device, grouped by area. */
export default function SavedPage() {
  return <SavedList />;
}
