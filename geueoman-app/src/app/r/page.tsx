import type { Metadata } from "next";
import { Results } from "@/components/Results";
import { toSearch } from "@/lib/search";

export const metadata: Metadata = { title: "추천 결과", robots: { index: false } };

export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <Results search={toSearch(await searchParams)} />;
}
