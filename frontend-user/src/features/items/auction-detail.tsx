"use client";

import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import { Badge, Card, CardBody } from "@/components/ui";
import { MapEmbed } from "@/components/maps/map-embed";
import { formatDate } from "@/lib/format";
import type { PublicAuction } from "@/services/item.service";
import { BIDDING_METHOD_LABEL, DELIVERY_LABEL, REACH_BADGE, RESERVE_LABEL } from "@/types/item";
import { AuctionActions } from "./auction-actions";
import { truthLine, venueAddress } from "./lib/location";
import { formatViewerDateTime } from "./lib/time";
import { MediaImg } from "@/components/media-img";

/** AU 8.6 and AU 8.6.1, shown once, below the content (Rule 10.2.6). Neither is dismissable. */
export function AuctionNoGuarantee() {
  return (
    <div className="space-y-2 rounded-xl bg-canvas px-4 py-3 text-caption">
      <p>
        This auction was posted by the business. NAAMPATA does not check whether it is accurate, will take place, or whether any price, reserve or bidding
        terms are genuine. Please confirm with the business before you travel, register or pay.
      </p>
      <p>
        NAAMPATA only shows this auction. NAAMPATA is not the auctioneer, is not part of the sale, and handles no bids, no items and no payments.
        Everything is between you and the business.
      </p>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-label={`${value.toFixed(1)} out of 5`} />;
}

/**
 * AU 4.3 public auction page. There is no bid button, deposit or payment anywhere (AU 1.2).
 * TODO(spec): no public URL is defined for an auction page yet; the route that renders this is not built.
 */
export function AuctionDetailView({ data, preview, hrefForAuction, hrefBase }: { data: PublicAuction; preview?: boolean; hrefForAuction?: (id: string) => string | undefined; hrefBase?: string }) {
  const { item, business, reviews } = data;
  const a = item.auction;

  // AU 5.2: a cancelled auction's page says only that it was cancelled.
  if (item.state === "CANCELLED") {
    const href = item.republishedAsId ? (hrefForAuction?.(item.republishedAsId) ?? (hrefBase ? `${hrefBase}/${item.republishedAsId}` : undefined)) : undefined;
    return (
      <Card>
        <CardBody className="space-y-3">
          <Badge tone="neutral">Cancelled</Badge>
          <h1 className="text-page-title">{item.title}</h1>
          <p className="text-body">This auction was cancelled by {business.name}. It will not take place.</p>
          {item.republishedAsId && (href ? <Link href={href} className="font-medium text-brand-700 hover:underline">Re-published with new details</Link> : <p className="text-meta">Re-published with new details</p>)}
        </CardBody>
      </Card>
    );
  }

  const rows: [string, React.ReactNode][] = [
    ["How people take part", item.delivery ? DELIVERY_LABEL[item.delivery] : undefined],
    ["Venue", item.venue ? venueAddress(item.venue) : "Online"],
    ["Auction starts", item.startsAt && formatViewerDateTime(item.startsAt)],
    ["Auction ends", item.endsAt && formatViewerDateTime(item.endsAt)],
    ["Reserve", a?.reserve && RESERVE_LABEL[a.reserve]],
    // AU 4.1.6: an empty method shows nothing, never "unknown".
    ["Bidding method", a?.biddingMethod && BIDDING_METHOD_LABEL[a.biddingMethod]],
    ["Starting price", a?.startingPrice],
    ["Viewing times", a?.viewingTimes],
    ["How to take part", a?.howToTakePart],
    ["Terms", a?.terms],
    // AU 4.3: the bidding link is on the page only; taps are never recorded (AU 12.4).
    ["Bidding link", a?.biddingLink && (
      <a href={a.biddingLink} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium break-all text-brand-700 hover:underline">
        {a.biddingLink}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
      </a>
    )],
  ];

  return (
    <article className="space-y-6">
      {item.images.length > 0 && (
        <div className="flex snap-x gap-2 overflow-x-auto pb-1">
          {item.images.map((u, i) => (
            <MediaImg key={u} src={u} alt={`${item.title}, photo ${i + 1} of ${item.images.length}`} className="h-56 w-auto min-w-24 shrink-0 snap-start rounded-2xl object-cover sm:h-72" />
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
          {/* Rule 9.2.2: the business rating, kept apart from this auction's own reviews below. */}
          {business.rating.count > 0 ? (
            <span className="inline-flex items-center gap-1"><Stars value={business.rating.average} />{business.rating.average.toFixed(1)} ({business.rating.count} reviews)</span>
          ) : <span>No reviews yet</span>}
        </p>
      </header>

      {item.description && <p className="text-body whitespace-pre-line">{item.description}</p>}

      <Card>
        <CardBody>
          <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-[180px_1fr]">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-label text-muted">{k}</dt><dd className="text-body">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-caption">{truthLine(item)}</p>
        </CardBody>
      </Card>

      {item.venue && <MapEmbed address={venueAddress(item.venue)} point={item.venue.pin} />}

      {preview ? (
        <div className="space-y-1">
          <AuctionActions data={data} inert />
          <p className="text-caption">Preview: these buttons work for visitors on the public page.</p>
        </div>
      ) : <AuctionActions data={data} />}

      <section aria-labelledby="au-reviews" className="space-y-3">
        <h2 id="au-reviews" className="text-section-title">Reviews of this auction</h2>
        {item.rating && item.rating.count > 0 ? (
          <p className="inline-flex items-center gap-1 text-meta"><Stars value={item.rating.average} />{item.rating.average.toFixed(1)} · {item.rating.count} review{item.rating.count === 1 ? "" : "s"}</p>
        ) : <p className="text-meta">No reviews yet</p>}
        {/* TODO(spec): who may review an auction, and from when, is RV 3.7 (Reviews spec not in this audit); no write-review entry point here. */}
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

      <AuctionNoGuarantee />
    </article>
  );
}
