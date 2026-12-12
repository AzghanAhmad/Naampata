import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchResultsView } from "@/features/search/search-results-view";
import { CardSkeleton } from "@/components/ui";

/** Search result pages are noindex (PRD-02). */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string }> }): Promise<Metadata> {
  const { q } = await searchParams;
  return {
    title: q ? `${q} — Search` : "Search",
    robots: { index: false, follow: true },
  };
}

/** /search always lists results; with no words it lists all businesses in the chosen place. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // S 13.2: an empty search is a real search (every business in the chosen place, Recommended), never the browse landing.
  await searchParams;
  return (
    <Suspense fallback={<div className="container-page space-y-3 py-8">{Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}</div>}>
      <SearchResultsView />
    </Suspense>
  );
}
