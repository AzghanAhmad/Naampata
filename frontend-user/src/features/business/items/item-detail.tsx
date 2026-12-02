"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge, Card, CardBody, CardHeader, Notice, Tabs } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateTime, formatNumber } from "@/lib/format";
import { AuctionDetailView } from "@/features/items/auction-detail";
import { ItemDetailView } from "@/features/items/item-detail";
import { detailLabel } from "@/features/items/lib/opportunity-fields";
import { computeVisibleUntil } from "@/features/items/lib/time";
import { truthLine, venueAddress } from "@/features/items/lib/location";
import { BIDDING_METHOD_LABEL, DELIVERY_LABEL, ITEM_LABELS, REACH_BADGE, RESERVE_LABEL } from "@/types/item";
import type { OwnerItem, OwnerListing } from "@/services/business.service";
import type { TimeWindow } from "@/types/common";
import { useItem, useMyListing } from "../hooks/use-business";
import { QueryBoundary, StatTile } from "../components/primitives";
import { ItemActions } from "./item-actions";
import { FLAG_NOTICE, allowedActions, itemStatusBadge, liveEditHint } from "./item-rules";
import { CanonicalPath } from "./canonical-path";
import { PackScreen } from "./pack-screen";
import { ITEM_LIST_LABEL, itemHref, itemListHref } from "./item-paths";
import { useItemWindowStats } from "./use-items";
import { MediaImg } from "@/components/media-img";

function Facts({ item }: { item: OwnerItem }) {
  const a = item.auction;
  const startLabel = { AUCTION: "Auction starts", EVENT: "Event starts", OFFER: "Deal starts", OPPORTUNITY: "Starts" }[item.kind];
  const endLabel = { AUCTION: "Auction ends", EVENT: "Event ends", OFFER: "Deal ends", OPPORTUNITY: "Open until" }[item.kind];
  const rows: [string, string | undefined][] = [
    ["Category", item.category],
    ["Reach", item.reach.place ? `${REACH_BADGE[item.reach.level]} · ${item.reach.place}` : "No place yet"],
    ["Delivery type", item.delivery && DELIVERY_LABEL[item.delivery]],
    ["Venue", item.venue ? venueAddress(item.venue) : item.kind === "AUCTION" || item.kind === "EVENT" ? (item.delivery === "ONLINE" ? "Online" : undefined) : undefined],
    ["Visible from", formatDateTime(item.visibleFrom)],
    [startLabel, item.startsAt && formatDateTime(item.startsAt)],
    [endLabel, item.endsAt && `${formatDateTime(item.endsAt)}${item.endsComputed ? " (end of day, venue time)" : ""}`],
    ["Reserve", a?.reserve && RESERVE_LABEL[a.reserve]],
    ["Bidding method", a?.biddingMethod && BIDDING_METHOD_LABEL[a.biddingMethod]],
    ["Bidding link", a?.biddingLink],
    ["Starting price", a?.startingPrice],
    ["Viewing times", a?.viewingTimes],
    ["How to take part", a?.howToTakePart],
    ["Terms", a?.terms],
    ["Search terms", item.searchTerms.join(", ") || undefined],
    ...Object.entries(item.details ?? {}).filter(([k]) => k !== "confirmedAt" && !k.endsWith("Unit")).map(([k, v]): [string, string | undefined] => [detailLabel(item.category, k), Array.isArray(v) ? v.join(", ") : v === undefined ? undefined : String(v)]),
  ];
  return (
    <div className="space-y-3">
      <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-[160px_1fr]">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-label text-muted capitalize">{k}</dt><dd className="text-body break-words">{v}</dd></div>
        ))}
      </dl>
      {item.reach.place && <p className="text-caption">{truthLine(item)}</p>}
    </div>
  );
}

/** AU 12.1: four totals, three fixed windows, no trends. */
function Totals({ item }: { item: OwnerItem }) {
  const [window, setWindow] = useState<TimeWindow>("30d");
  const s = useItemWindowStats(item.id, window);
  return (
    <Card>
      <CardHeader title="Totals" action={<Tabs variant="pill" value={window} onChange={setWindow} items={[{ value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }, { value: "all", label: "All time" }]} />} />
      <CardBody className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Views" value={formatNumber(s.data?.views ?? 0)} />
        <StatTile label="Saves" value={formatNumber(s.data?.saves ?? 0)} />
        <StatTile label="Shares" value={formatNumber(s.data?.shares ?? 0)} />
        <StatTile label="Contacts" value={formatNumber(s.data?.contacts ?? 0)} />
      </CardBody>
    </Card>
  );
}

/** AU 12.2 / RV 12: the item's own rating, count and star breakdown. */
function ItemRating({ item }: { item: OwnerItem }) {
  const r = item.rating;
  return (
    <Card>
      <CardHeader title={`Reviews of this ${ITEM_LABELS[item.kind].noun}`} />
      <CardBody className="space-y-2">
        {!r || r.count === 0 ? <p className="text-meta">No reviews yet</p> : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{r.average.toFixed(1)}<span className="ml-1 text-base font-normal text-muted">from {r.count} review{r.count === 1 ? "" : "s"}</span></p>
            {([5, 4, 3, 2, 1] as const).map((n) => (
              <div key={n} className="flex items-center gap-2 text-sm">
                <span className="w-6 tabular-nums">{n}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas"><div className="h-full bg-amber-400" style={{ width: `${(r.breakdown[n] / r.count) * 100}%` }} /></div>
                <span className="w-6 text-right tabular-nums text-muted">{r.breakdown[n]}</span>
              </div>
            ))}
          </>
        )}
      </CardBody>
    </Card>
  );
}

function OwnerItemView({ item, listing }: { item: OwnerItem; listing: OwnerListing }) {
  const router = useRouter();
  const params = useSearchParams();
  const [buyOpen, setBuyOpen] = useState(params.get("buy") === "1" && allowedActions(item).buyDays);
  const badge = itemStatusBadge(item);
  const can = allowedActions(item);
  const noun = ITEM_LABELS[item.kind].noun;
  const visibleUntil = item.visibleUntil ?? (can.buyDays ? computeVisibleUntil(item) : undefined);
  const preview = item.kind === "AUCTION" ? (
    <AuctionDetailView
      preview
      data={{ item: { ...item, state: item.state === "DRAFT" || item.state === "PENDING" || item.state === "SCHEDULED" ? "LIVE" : item.state }, business: { id: listing.id, name: listing.name, rating: listing.rating, contact: listing.contact }, reviews: [] }}
      hrefForAuction={(id) => itemHref("AUCTION", id)}
    />
  ) : (
    <ItemDetailView
      preview
      data={{ item: { ...item, state: item.state === "DRAFT" || item.state === "PENDING" || item.state === "SCHEDULED" ? "LIVE" : item.state }, business: { id: listing.id, name: listing.name, rating: listing.rating, contact: listing.contact, yearEstablished: listing.yearEstablished }, reviews: [] }}
      hrefBase={itemListHref(item.kind)}
    />
  );

  return (
    <>
      <CanonicalPath kind={item.kind} id={item.id} />
      <PageHeader
        title={item.title || "Untitled draft"}
        breadcrumbs={[{ label: ITEM_LIST_LABEL[item.kind], href: itemListHref(item.kind) }, { label: item.title || "Untitled draft" }]}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={badge.tone}>{badge.label}</Badge><span>{ITEM_LABELS[item.kind].singular}</span></span>}
        actions={<ItemActions item={item} onBuyDays={() => setBuyOpen(true)} afterDelete={() => router.push(itemListHref(item.kind))} />}
      />
      <div className="mb-5 space-y-3">
        {item.state === "PENDING" && !item.checkFailure && (
          <Notice tone="info" title="Waiting for review">It has been sent and is waiting for review and for its days to be paid for. It is not public yet, and you don&apos;t need to wait here.</Notice>
        )}
        {item.checkFailure && <Notice tone="danger" title="Sent back to fix">{item.checkFailure.reason} Fix it and submit again, or appeal.</Notice>}
        {item.removal && <Notice tone="danger" title="Removed">{item.removal.reason}</Notice>}
        {item.appealSubmittedAt && <Notice tone="info">Your appeal was sent on {formatDateTime(item.appealSubmittedAt)}. You&apos;ll be told the result.</Notice>}
        {item.daysExhausted && can.buyDays && (
          <Notice tone="warning" title={badge.label}>Approved items show only while they have days. Buy days to show it from Visible from.</Notice>
        )}
        {item.flags?.map((f) => <Notice key={f} tone={FLAG_NOTICE[f].tone}>{FLAG_NOTICE[f].text}</Notice>)}
        {item.state === "CANCELLED" && item.republishedAsId && (
          <Notice tone="info">Its page shows <Link href={itemHref(item.kind, item.republishedAsId)} className="font-medium underline">Re-published with new details</Link>.</Notice>
        )}
        {can.editGreyed && (
          <Notice tone="info">{liveEditHint(item.kind)} Buying days is not an edit.</Notice>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {item.images.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {item.images.map((u, i) => <MediaImg key={u} src={u} alt={`${item.title} image ${i + 1}`} className="h-40 min-w-24 rounded-xl object-cover" />)}
            </div>
          )}
          <Card><CardHeader title="Details" /><CardBody className="space-y-4">{item.description && <p className="text-body whitespace-pre-line">{item.description}</p>}<Facts item={item} /></CardBody></Card>
          <Totals item={item} />
          <ItemRating item={item} />
          {preview && (
            <Card>
              <CardHeader title="How the public page looks" description={item.kind === "AUCTION" ? "Only Live auctions with days are public. Nobody can bid in NAAMPATA." : `Only Live ${ITEM_LABELS[item.kind].plural.toLowerCase()} with days are public. NAAMPATA takes no part in any deal or payment.`} />
              <CardBody>{preview}</CardBody>
            </Card>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader title="Days" />
          <CardBody className="space-y-3">
            <p className="text-3xl font-semibold tabular-nums">{item.daysLeft}<span className="ml-1 text-base font-normal text-muted">days left</span></p>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-muted">Days bought</dt><dd className="text-right tabular-nums">{item.daysBought ?? 0}</dd>
              <dt className="text-muted">Days used</dt><dd className="text-right tabular-nums">{item.daysUsed ?? 0}</dd>
              {item.startsAt && <><dt className="text-muted">{item.kind === "AUCTION" ? "Auction starts" : "Starts"}</dt><dd className="text-right">{formatDateTime(item.startsAt)}</dd></>}
              <dt className="text-muted">Visible until</dt><dd className="text-right">{visibleUntil ? formatDateTime(visibleUntil) : "Not showing"}</dd>
            </dl>
            <p className="text-caption">Visible until is the earlier of the end time and the moment the days run out. Days are bought for this {noun} only and never returned.</p>
            {can.buyDays && <button type="button" onClick={() => setBuyOpen(true)} className="text-sm font-medium text-brand-700 hover:underline">Buy days</button>}
          </CardBody>
        </Card>
      </div>
      {can.buyDays && <PackScreen open={buyOpen} onClose={() => setBuyOpen(false)} item={item} listing={listing} preview={preview ?? <Facts item={item} />} />}
    </>
  );
}

export function ItemDetail({ id }: { id: string }) {
  const q = useItem(id);
  const listing = useMyListing();
  return (
    <QueryBoundary query={listing}>
      {(l) => <QueryBoundary query={q}>{(item: OwnerItem) => <OwnerItemView item={item} listing={l} />}</QueryBoundary>}
    </QueryBoundary>
  );
}
