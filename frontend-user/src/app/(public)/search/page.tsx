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

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="container-page space-y-3 py-8">{Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}</div>}>
      <SearchResultsView />
    </Suspense>
  );
}
