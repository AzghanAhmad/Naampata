import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchResultsView } from "@/features/search/search-results-view";
import { CardSkeleton } from "@/components/ui";
import { categoryService } from "@/services/category.service";
import { BrowseView } from "@/features/search/browse-view";

/** Search result pages are noindex (PRD-02). */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string }> }): Promise<Metadata> {
  const { q } = await searchParams;
  return {
    title: q ? `${q} — Search` : "Search",
    robots: { index: false, follow: true },
  };
}

/** With nothing typed or filtered yet, /search shows the category browse view; any query or filter shows results. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const browsing = Object.values(params).every((v) => v === undefined || v === "");
  if (browsing) return <BrowseView categories={await categoryService.all().catch(() => [])} />;
  return (
    <Suspense fallback={<div className="container-page space-y-3 py-8">{Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}</div>}>
      <SearchResultsView />
    </Suspense>
  );
}
