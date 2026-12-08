import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { listingService, listingPath } from "@/services/listing.service";
import { ListingNotAvailable, ListingPage } from "@/features/listing/listing-page";
import { withShareMeta } from "@/lib/seo";
import { BrowsePage } from "@/features/listing/browse-page";

type Params = { country: string; city: string; slug: string };

/**
 * Listing URLs (/us/austin/main-street-bakery-7f3k) and category browse URLs (/us/austin/bakery) share one
 * shape; only the 4-character code suffix tells them apart (BL 3.15.1, 3.15.4). Rendered on the server so a
 * crawler sees the full page (BL 3.16.1).
 */
const resolve = cache(async ({ country, city, slug }: Params) => {
  const listing = /-[a-z0-9]{4}$/.test(slug) ? await listingService.getByPath(country, city, slug) : null;
  if (listing) return { kind: "listing" as const, listing };
  const browse = await listingService.browse(country, city, slug);
  if (browse) return { kind: "browse" as const, ...browse };
  return null;
});

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const p = await params;
  const r = await resolve(p);
  if (!r) return { title: "Page not found", robots: { index: false } };
  if (r.kind === "browse") {
    return withShareMeta({
      title: `${r.category.name} in ${r.cityName}`,
      description: r.results.length ? `Find ${r.category.name.toLowerCase()} in ${r.cityName} on NAAMPATA.` : `No ${r.category.name} in ${r.cityName} here yet. Browse nearby cities and other categories on NAAMPATA.`,
      alternates: { canonical: `/${p.country}/${p.city}/${p.slug}` },
      robots: { index: r.results.length > 0, follow: true },
    }, { path: `/${p.country}/${p.city}/${p.slug}` });
  }
  const l = r.listing;
  // BL 3.16.4: only Live listings are indexed; every other state is noindex and "not available".
  if (l.state !== "LIVE") return { title: "Listing not available", robots: { index: false, follow: false } };
  // BL 3.16.3: title and description from name, category and city — never blank, never identical.
  const where = `${l.primaryCategory.id.endsWith("-other") && l.otherBusinessType ? l.otherBusinessType : l.primaryCategory.name} in ${l.address.cityName}`;
  const description = `${l.name}: ${where}.${l.tagline ? ` ${l.tagline}` : ""}`.slice(0, 160);
  return withShareMeta({
    title: `${l.name} — ${where}`,
    description,
    // BL 3.16.7: one canonical address, the permanent path (BL 3.15.3).
    alternates: { canonical: listingPath(l) },
    robots: { index: true, follow: true },
  }, { path: listingPath(l), image: l.coverUrl ?? l.logoUrl });
}

export default async function CountryCitySlugPage({ params }: { params: Promise<Params> }) {
  const p = await params;
  const r = await resolve(p);
  if (!r) notFound();
  if (r.kind === "browse") return <BrowsePage category={r.category} cityName={r.cityName} results={r.results} citySlug={p.city} countrySlug={p.country} nearbyCities={r.nearbyCities} otherCategories={r.otherCategories} />;
  // TODO(spec): BL 3.16.5 — a DELETED listing must answer HTTP 410 Gone; App Router pages cannot set that status (needs middleware).
  if (r.listing.state !== "LIVE") return <ListingNotAvailable />;
  const [items, related] = await Promise.all([listingService.getLiveItems(r.listing.id), listingService.getRelated(r.listing)]);
  return <ListingPage listing={r.listing} items={items} related={related} />;
}
