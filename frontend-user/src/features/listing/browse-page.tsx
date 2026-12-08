import Link from "next/link";
import { ListingCard } from "@/components/business/listing-card";
import { PageHeader } from "@/components/layout/page-header";
import { SearchBox } from "@/components/search/search-box";
import { ButtonLink, EmptyState } from "@/components/ui";
import { categoryHref } from "@/lib/category-tiles";
import type { CategoryRef, ListingSummary } from "@/types/listing";

const chip = "rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-brand-500 hover:text-brand-700";

/** Category browse page: /{country}/{city}/{category}. Never 404 when empty (BL 3.17, S 3.8.5). */
export function BrowsePage({
  category, cityName, results, citySlug, countrySlug, nearbyCities = [], otherCategories = [],
}: {
  category: CategoryRef; cityName: string; results: ListingSummary[]; citySlug: string; countrySlug: string;
  nearbyCities?: { name: string; href: string }[]; otherCategories?: CategoryRef[];
}) {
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
            description={`No ${category.name} in ${cityName} here yet. Try a nearby city or another category, or tell us what you need.`}
            action={
              <>
                <ButtonLink href="/account/requests/new">Post a request</ButtonLink>
                <ButtonLink href="/business" variant="outline">List your business</ButtonLink>
              </>
            }
          />
          <div className="mx-auto max-w-xl px-6 pb-8"><SearchBox /></div>
          {nearbyCities.length > 0 && (
            <div className="px-6 pb-6 text-center">
              <p className="text-sm font-semibold text-ink">Nearby cities</p>
              <ul className="mt-2 flex flex-wrap justify-center gap-2">
                {nearbyCities.map((c) => <li key={c.href}><Link href={c.href} className={chip}>{category.name} in {c.name}</Link></li>)}
              </ul>
            </div>
          )}
          {otherCategories.length > 0 && (
            <div className="px-6 pb-8 text-center">
              <p className="text-sm font-semibold text-ink">Other categories in {cityName}</p>
              <ul className="mt-2 flex flex-wrap justify-center gap-2">
                {otherCategories.map((c) => <li key={c.id}><Link href={`/${countrySlug}/${citySlug}/${c.slug}`} className={chip}>{c.name}</Link></li>)}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {results.map((r) => <li key={r.id}><ListingCard listing={r} /></li>)}
        </ul>
      )}
    </div>
  );
}
