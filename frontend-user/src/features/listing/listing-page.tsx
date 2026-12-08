import Image from "next/image";
import { Bookmark, MapPin, PhoneCall, Share2, Users } from "lucide-react";
import { Badge } from "@/components/ui";
import { Breadcrumbs } from "@/components/layout/page-header";
import { RatingSummary } from "@/components/business/rating";
import { ListingNumbers } from "./report-number";
import { ContactButtons } from "@/components/business/contact-buttons";
import { ListingCard } from "@/components/business/listing-card";
import { reachBadge, servesWords } from "@/components/business/location-line";
import { MapEmbed } from "@/components/maps/map-embed";
import { countLabel } from "@/lib/format";
import { areaCityLine, isHomeBasedListing } from "@/lib/home-based";
import { ListingActions } from "./listing-actions";
import { ReviewsSection } from "./reviews-section";
import { AboutSection, DetailsCard, FaqSection, HoursCard, ItemsSection, NoGuaranteeLine, PhotosSection } from "./listing-sections";
import { env } from "@/config/env";
import { listingPath } from "@/services/listing.service";
import { ViewTracker } from "./view-tracker";
import type { ItemBase } from "@/types/item";
import type { ListingSummary, PublicListing } from "@/types/listing";

/** BL 4.4.6 / 4.4.8: street only where public; otherwise "Area, City", or the city alone. */
export function addressLine(l: PublicListing) {
  const a = l.address;
  if (isHomeBasedListing(l.operatingModes)) return [areaCityLine(a), a.countryName].filter(Boolean).join(", ");
  return [a.street, a.area, a.cityName, a.countryName].filter(Boolean).join(", ");
}

/** Typed business type replaces "Other" in the shown path (BL 4.3.13.2). */
function categoryText(l: PublicListing) {
  const p = l.primaryCategory.path;
  return l.otherBusinessType && l.primaryCategory.id.endsWith("-other") ? [...p.slice(0, -1), l.otherBusinessType].join(" › ") : p.join(" › ");
}

/** Rulebook 4.9.3 truth line: where the business is based, what it serves, how — words, never a number. */
function truthLine(l: PublicListing) {
  const how = (l.serviceDeclaration ?? []).map((d) => (d === "ON_SITE" ? "On-site at the customer" : d === "DELIVERY" ? "Delivery" : "Online"));
  return [`Based in ${l.address.cityName}`, servesWords(l.serviceArea, l.address), ...how].join(" · ");
}

const DAY_SCHEMA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** BL 3.16.2: schema.org LocalBusiness with name, address, phone, hours, rating and review count. */
function JsonLd({ listing }: { listing: PublicListing }) {
  const hours = listing.hours?.days.flatMap((d) =>
    d.open24h ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_SCHEMA[d.day], opens: "00:00", closes: "23:59" }] : d.closed ? [] : d.ranges.map((r) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_SCHEMA[d.day], opens: r.open, closes: r.close })),
  );
  const data = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: listing.name,
    description: listing.tagline ?? listing.description?.replace(/\*\*/g, "").slice(0, 300),
    url: `${env.siteUrl}${listingPath(listing)}`,
    image: listing.coverUrl ?? listing.logoUrl,
    telephone: listing.contact.primaryPhone?.e164,
    // Street only when it is public; a home address is never published (BL 4.4.7).
    address: { "@type": "PostalAddress", addressLocality: listing.address.cityName, addressCountry: listing.address.countryCode, ...(isHomeBasedListing(listing.operatingModes) ? {} : { streetAddress: listing.address.street }) },
    geo: listing.address.pin && listing.operatingModes.includes("PHYSICAL") && !isHomeBasedListing(listing.operatingModes) ? { "@type": "GeoCoordinates", latitude: listing.address.pin.lat, longitude: listing.address.pin.lng } : undefined,
    openingHoursSpecification: hours?.length ? hours : undefined,
    aggregateRating: listing.rating.count > 0 ? { "@type": "AggregateRating", ratingValue: listing.rating.average, reviewCount: listing.rating.count } : undefined,
  };
  // JSON.stringify output escaped so user text can never break out of the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export function ListingPage({ listing, items, related }: { listing: PublicListing; items: ItemBase[]; related: ListingSummary[] }) {
  const country = listing.address.countryCode.toLowerCase();
  const city = listing.address.cityName.toLowerCase().replace(/\s+/g, "-");
  const homeBased = isHomeBasedListing(listing.operatingModes);
  const showMap = Boolean(listing.address.pin) && !listing.operatingModes.every((m) => m === "ONLINE");
  const counts = listing.counts;

  return (
    <>
      <JsonLd listing={listing} />
      <ViewTracker businessId={listing.id} />
      <div className="relative h-40 bg-navy-900 sm:h-56">
        {listing.coverUrl && <Image src={listing.coverUrl} alt="" fill priority sizes="100vw" className="object-cover opacity-90" />}
      </div>
      <div className="container-page">
        <div className="relative -mt-12 rounded-2xl border border-line bg-surface p-5 shadow-raised sm:-mt-16 sm:p-7">
          <Breadcrumbs
            className="mb-4"
            items={[
              { label: "Home", href: "/" },
              { label: listing.address.cityName, href: `/search?q=${encodeURIComponent(listing.address.cityName)}` },
              // A typed business type has no browse page until it becomes a category (BL 4.3.13.4).
              listing.primaryCategory.id.endsWith("-other") ? { label: listing.otherBusinessType ?? listing.primaryCategory.path[listing.primaryCategory.path.length - 2] ?? "Business" } : { label: listing.primaryCategory.name, href: `/${country}/${city}/${listing.primaryCategory.slug}` },
              { label: listing.name },
            ]}
          />
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-line bg-canvas sm:h-24 sm:w-24">
              {listing.logoUrl && <Image src={listing.logoUrl} alt={`${listing.name} logo`} fill sizes="96px" className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-page-title break-words" dir="auto">{listing.name}</h1>
                <Badge tone="navy">{reachBadge(listing.serviceArea, listing.reach)}</Badge>
              </div>
              {listing.tagline && <p className="mt-1 text-base text-muted" dir="auto">{listing.tagline}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-ink" dir="auto">{categoryText(listing)}</span>
                <span className="inline-flex items-center gap-1 text-muted"><MapPin className="h-4 w-4" aria-hidden />{listing.address.area ? `${listing.address.area}, ` : ""}{listing.address.cityName}</span>
                <a href="#reviews"><RatingSummary average={listing.rating.average} count={listing.rating.count} /></a>
              </div>
              <p className="mt-1 text-caption">{truthLine(listing)}</p>
              {/* BL 12.3 / 4A.3.11: contacts, saves, shares and followers are public; views are not. */}
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption">
                <li className="inline-flex items-center gap-1"><PhoneCall className="h-3.5 w-3.5" aria-hidden />{countLabel(counts.contacts, "contact")}</li>
                <li className="inline-flex items-center gap-1"><Bookmark className="h-3.5 w-3.5" aria-hidden />{countLabel(counts.saves, "save")}</li>
                <li className="inline-flex items-center gap-1"><Share2 className="h-3.5 w-3.5" aria-hidden />{countLabel(counts.shares, "share")}</li>
                <li className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />{countLabel(counts.followers, "follower")}</li>
              </ul>
              <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <ContactButtons contact={listing.contact} size="md" />
                <ListingActions listingId={listing.id} listingName={listing.name} sharePath={listingPath(listing)} />
              </div>
              <ListingNumbers listing={listing} />
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-10">
            <AboutSection listing={listing} />
            <ItemsSection items={items} />
            <PhotosSection listing={listing} />
            <FaqSection listing={listing} />
            <ReviewsSection listing={listing} />
            <NoGuaranteeLine />
          </div>
          <aside className="space-y-4">
            <HoursCard listing={listing} />
            <DetailsCard listing={listing} />
            <section aria-labelledby="location-title" className="space-y-3">
              <h2 id="location-title" className="text-card-title">Location</h2>
              {showMap ? (
                // BL 4.5.10: a home-based listing shows only an approximate area, never the pin or a street.
                <MapEmbed address={addressLine(listing)} plusCode={homeBased ? undefined : listing.address.plusCode} point={homeBased ? undefined : listing.address.pin} approximate={homeBased} />
              ) : (
                <p className="rounded-2xl border border-line bg-surface p-4 text-sm">{listing.deliveryLabel === "Online" ? "Online business" : addressLine(listing)}</p>
              )}
              {!homeBased && listing.address.landmark && listing.address.street && <p className="text-caption" dir="auto">{listing.address.landmark}</p>}
            </section>
          </aside>
        </div>

        {related.length > 0 && (
          <section aria-labelledby="related-title" className="mt-14">
            <h2 id="related-title" className="text-section-title">Similar businesses</h2>
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {related.map((r) => <li key={r.id}><ListingCard listing={r} /></li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

/** BL 3.16.4 / 4A.5.6: a plain page that never says why and never shows a cached copy. */
export function ListingNotAvailable() {
  return (
    <div className="container-page py-20 text-center">
      <h1 className="text-page-title">This business is not available</h1>
      <p className="mt-2 text-meta">It may have been taken down or is not public right now.</p>
    </div>
  );
}

