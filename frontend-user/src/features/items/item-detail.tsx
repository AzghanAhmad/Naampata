"use client";

import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import { Badge, Card, CardBody } from "@/components/ui";
import { MapEmbed } from "@/components/maps/map-embed";
import { formatDate } from "@/lib/format";
import type { PublicAuction } from "@/services/item.service";
import { DELIVERY_LABEL, FAR_CITY_LABEL, ITEM_LABELS, REACH_BADGE, type ItemBase, type ItemDetails, type SharedItemKind } from "@/types/item";
import { AuctionActions } from "./auction-actions";
import { venueAddress } from "./lib/location";
import { boDisplayRows } from "./lib/opportunity-fields";
import { formatViewerDateTime } from "./lib/time";

/** OF 8.6 / EV 8.6 / BO 8.6, shown once, below the content (Rule 10.2.6). The word "verified" is never used (Rule 10.2.1). */
const NO_GUARANTEE: Record<SharedItemKind, React.ReactNode> = {
  OFFER: "This offer was written by the business. NAAMPATA does not check whether it is accurate, still available, or will be honoured. Please confirm with the business before you visit or pay.",
  EVENT: "This event was posted by the business. NAAMPATA does not check whether it is accurate, will take place, or whether any entry price is genuine. Please confirm with the business before you travel or pay.",
  OPPORTUNITY: (
    <>
      <strong className="font-semibold">Please check before you commit:</strong> This information is provided by the business and is not independently confirmed by NAAMPATA.
      NAAMPATA does not arrange, advise on, or handle the deal or any payment. Please check the business, details and terms before making any decision, paying money or signing an agreement.
    </>
  ),
};

export function ItemNoGuarantee({ kind }: { kind: SharedItemKind }) {
  return <p className="rounded-xl bg-canvas px-4 py-3 text-caption">{NO_GUARANTEE[kind]}</p>;
}

function Stars({ value }: { value: number }) {
  return <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-label={`${value.toFixed(1)} out of 5`} />;
}

/** Rule 4.9.3 truth line. Offers and opportunities have no venue, so "Happens in …" is only said for events. */
function truth(item: ItemBase) {
  const parts: string[] = [];
  if (item.kind === "EVENT") parts.push(item.venue ? `Happens in ${item.venue.cityName}${item.venue.area ? ` (${item.venue.area})` : ""}` : "Happens online");
  parts.push(item.reach.level === "WORLDWIDE" ? "Serves everywhere" : `Serves ${item.reach.place}`);
  if (item.delivery) parts.push(DELIVERY_LABEL[item.delivery]);
  if (item.farCityDeclaration) parts.push(FAR_CITY_LABEL[item.farCityDeclaration]);
  return parts.join(" · ");
}

const link = (href: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium break-all text-brand-700 hover:underline">
    {href}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
  </a>
);

/**
 * OF 4.3 / EV 4.3 / BO 4.4 public page. No payment, booking or deal handling exists here; the join and booking
 * links open the business's own site and are never recorded.
 * TODO(spec): no public URL is defined for these pages; the routes that render this are not built.
 */
export function ItemDetailView({ data, preview, hrefForItem }: { data: PublicAuction; preview?: boolean; hrefForItem?: (id: string) => string | undefined }) {
  const { item, business, reviews } = data;
  const kind = item.kind as SharedItemKind;
  const noun = ITEM_LABELS[item.kind].noun;
  const d: ItemDetails = (item as ItemBase & { details?: ItemDetails }).details ?? {};
  const str = (k: string) => (typeof d[k] === "string" && (d[k] as string).trim() ? (d[k] as string) : undefined);

  // OF 5.2 / EV 5.2: a cancelled page says only that it was cancelled.
  if (item.state === "CANCELLED") {
    const href = item.republishedAsId ? hrefForItem?.(item.republishedAsId) : undefined;
    return (
      <Card>
        <CardBody className="space-y-3">
          <Badge tone="neutral">Cancelled</Badge>
          <h1 className="text-page-title">{item.title}</h1>
          <p className="text-body">This {noun} was cancelled by {business.name}.</p>
          {item.republishedAsId && (href ? <Link href={href} className="font-medium text-brand-700 hover:underline">Re-published with new details</Link> : <p className="text-meta">Re-published with new details</p>)}
        </CardBody>
      </Card>
    );
  }

  const rows: [string, React.ReactNode][] =
    kind === "OPPORTUNITY"
      ? [...boDisplayRows(item.category, d), ["Open until", item.endsAt && formatViewerDateTime(item.endsAt)]]
      : kind === "EVENT"
        ? [
            ["How people attend", item.delivery && DELIVERY_LABEL[item.delivery]],
            ["Venue", item.venue ? venueAddress(item.venue) : "Online"],
            ["Event starts", item.startsAt && formatViewerDateTime(item.startsAt)],
            ["Event ends", item.endsAt && formatViewerDateTime(item.endsAt)],
            ["Entry", str("entry")],
            ["Price to attend", str("entry") === "Paid" ? str("price") : undefined],
            ["Join link", str("joinLink") && link(str("joinLink")!)],
            ["How to book", str("bookingLink") && link(str("bookingLink")!)],
          ]
        : [
            ["Delivery type", item.delivery && DELIVERY_LABEL[item.delivery]],
            ["Deal starts", item.startsAt && formatViewerDateTime(item.startsAt)],
            ["Deal ends", item.endsAt && formatViewerDateTime(item.endsAt)],
          ];
  const years = business.yearEstablished ? new Date().getFullYear() - business.yearEstablished : 0;

  return (
    <article className="space-y-6">
      {item.images.length > 0 && (
        <div className="flex snap-x gap-2 overflow-x-auto pb-1">
          {item.images.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt={`${item.title}, photo ${i + 1} of ${item.images.length}`} className="h-56 w-auto shrink-0 snap-start rounded-2xl object-cover sm:h-72" />
          ))}
        </div>
      )}
      <header className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone="brand">{item.category}</Badge>
          <Badge tone="navy">{REACH_BADGE[item.reach.level]}</Badge>
        </div>
        <h1 className="text-page-title">{item.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-meta">
          {business.publicPath && !preview ? <Link href={business.publicPath} className="font-medium text-ink hover:underline">{business.name}</Link> : <span className="font-medium text-ink">{business.name}</span>}
          {/* Rule 9.2.2: the business rating, kept apart from this item's own reviews below. */}
          {business.rating.count > 0 ? (
            <span className="inline-flex items-center gap-1"><Stars value={business.rating.average} />{business.rating.average.toFixed(1)} ({business.rating.count} reviews)</span>
          ) : <span>No reviews yet</span>}
          {kind === "OPPORTUNITY" && years > 0 && <span>{years} years in business</span>}
        </p>
      </header>

      {item.description && <p className="text-body whitespace-pre-line">{item.description}</p>}

      <Card>
        <CardBody>
          <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-[200px_1fr]">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-label text-muted">{k}</dt><dd className="text-body">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-caption">{truth(item)}</p>
        </CardBody>
      </Card>

      {kind === "EVENT" && item.venue && <MapEmbed address={venueAddress(item.venue)} point={item.venue.pin} />}

      {preview ? (
        <div className="space-y-1">
          <AuctionActions data={data} inert />
          <p className="text-caption">Preview: these buttons work for visitors on the public page.</p>
        </div>
      ) : <AuctionActions data={data} />}

      <section aria-labelledby="item-reviews" className="space-y-3">
        <h2 id="item-reviews" className="text-section-title">Reviews of this {noun}</h2>
        {item.rating && item.rating.count > 0 ? (
          <p className="inline-flex items-center gap-1 text-meta"><Stars value={item.rating.average} />{item.rating.average.toFixed(1)} · {item.rating.count} review{item.rating.count === 1 ? "" : "s"}</p>
        ) : <p className="text-meta">No reviews yet</p>}
        {/* TODO(spec): who may review an item, and from when, is RV 3.7 (Reviews spec); no write-review entry point here. */}
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-xl border border-line p-3">
              <p className="text-sm font-medium">{r.authorName} · {"★".repeat(r.stars)}<span className="sr-only">{r.stars} stars</span></p>
              {r.text && <p className="mt-1 text-body">{r.text}</p>}
              <p className="mt-1 text-caption">{formatDate(r.createdAt)}</p>
            </li>
          ))}
        </ul>
      </section>

      <ItemNoGuarantee kind={kind} />
    </article>
  );
}
