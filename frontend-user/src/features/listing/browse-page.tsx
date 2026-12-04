import { ListingCard } from "@/components/business/listing-card";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink, EmptyState } from "@/components/ui";
import { categoryHref } from "@/lib/category-tiles";
import type { CategoryRef, ListingSummary } from "@/types/listing";

/** Category browse page: /{country}/{city}/{category}. Never 404 when empty (BL 3.17). */
export function BrowsePage({ category, cityName, results }: { category: CategoryRef; cityName: string; results: ListingSummary[] }) {
  return (
    <div className="container-page py-8">
      <PageHeader
        breadcrumbs={[{ label: "Home", href: "/" }, { label: cityName }, { label: category.name }]}
        title={`${category.name} in ${cityName}`}
        description={results.length ? `${results.length} ${results.length === 1 ? "business" : "businesses"} listed on NAAMPATA.` : undefined}
        actions={<ButtonLink variant="outline" href={categoryHref(category)}>Search with filters</ButtonLink>}
      />
      {results.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface">
          <EmptyState
            title="No results here yet"
            description={`No ${category.name.toLowerCase()} businesses are listed in ${cityName} yet.`}
            action={<ButtonLink href="/business">List My Business</ButtonLink>}
          />
        </div>
      ) : (
        <ul className="space-y-3">
          {results.map((r) => <li key={r.id}><ListingCard listing={r} /></li>)}
        </ul>
      )}
    </div>
  );
}
