import { Suspense } from "react";
import type { Metadata } from "next";
import { Results } from "@/components/Results";

export const metadata: Metadata = { title: "추천 결과", robots: { index: false } };

export default function ResultsPage() {
  return (
    <Suspense>
      <Results />
    </Suspense>
  );
}
