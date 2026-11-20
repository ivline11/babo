import { MainForm } from "@/components/MainForm";
import { toSearch } from "@/lib/search";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <MainForm search={toSearch(await searchParams)} />;
}
