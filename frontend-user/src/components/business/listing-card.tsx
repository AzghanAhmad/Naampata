import Image from "next/image";
import Link from "next/link";
import { Bookmark, Share2, PhoneCall, Zap } from "lucide-react";
import { Badge } from "@/components/ui";
import { RatingSummary } from "./rating";
import { ContactButtons } from "./contact-buttons";
import { listingPath } from "@/services/listing.service";
import { hoursSummary } from "@/lib/hours";
import { formatCompact } from "@/lib/format";
import { locationLine, reachBadge } from "./location-line";
import type { ListingSummary } from "@/types/listing";

/** Search result card: exactly the fields Search S lists, nothing else. Location words per BL 9.10. */
export function ListingCard({ listing }: { listing: ListingSummary }) {
  const href = listingPath(listing);
  const hours = listing.hours ? hoursSummary(listing.hours) : null;
  return (
    <article aria-label={listing.name} className="group relative flex h-full gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card hover-pop sm:p-5">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-canvas sm:h-24 sm:w-24">
        {/* No placeholder image: a blank slot when the listing has no photo (Search S). */}
        {listing.logoUrl && <Image src={listing.logoUrl} alt="" fill sizes="96px" className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h3 className="text-card-title">
            <Link href={href} className="after:absolute after:inset-0 hover:text-brand-700">
              <span dir="auto">{listing.name}</span>
            </Link>
          </h3>
          <Badge tone="navy">{reachBadge(listing.serviceArea, listing.reach)}</Badge>
        </div>
        <p className="mt-0.5 text-meta">{listing.primaryCategory.name}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <RatingSummary average={listing.rating.average} count={listing.rating.count} />
          <span className="text-meta">{locationLine(listing)}</span>
        </div>
        {/* Only a shut card says so, worked out at paint time in the business zone (S 4.4.3.2, 4.4.3.3). TODO(spec): the "Offline" line needs an online-status flag on ListingSummary. */}
        {hours && !hours.open && (
          <p suppressHydrationWarning className="mt-1 text-sm text-muted">{hours.text.replace(/\b(AM|PM)\b/g, (m) => m.toLowerCase())}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-caption">
            <span className="inline-flex items-center gap-1" title="Contacts"><PhoneCall className="h-3.5 w-3.5" aria-hidden />{formatCompact(listing.counts.contacts)}<span className="sr-only"> {listing.counts.contacts === 1 ? "contact" : "contacts"}</span></span>
            <span className="inline-flex items-center gap-1" title="Saves"><Bookmark className="h-3.5 w-3.5" aria-hidden />{formatCompact(listing.counts.saves)}<span className="sr-only"> {listing.counts.saves === 1 ? "save" : "saves"}</span></span>
            <span className="inline-flex items-center gap-1" title="Shares"><Share2 className="h-3.5 w-3.5" aria-hidden />{formatCompact(listing.counts.shares)}<span className="sr-only"> {listing.counts.shares === 1 ? "share" : "shares"}</span></span>
            {listing.fastResponse && (
              <Badge tone="success"><Zap className="h-3 w-3" aria-hidden />Fast response</Badge>
            )}
          </div>
          <ContactButtons contact={listing.contact} labels={false} className="relative z-10" />
        </div>
      </div>
    </article>
  );
}
