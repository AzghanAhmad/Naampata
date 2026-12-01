import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui";
import { REACH_BADGE, type ItemCardData } from "@/types/item";
import { locationLine } from "./lib/location";
import { formatViewerDateTime, timingBadge } from "./lib/time";

/**
 * OF 4.2 / EV 4.2 / BO 4.3 card for Offers, Events and Business Opportunities: thumbnail, title, one reach
 * badge, the category badge (the type badge for an opportunity), one location line, the business name; Events
 * add Event starts in the viewer's time and Free or Paid; Offers and Events carry exactly one timing badge,
 * replaced by Cancelled only in a saver's Saved list. Opportunities carry a money line and no timing badge
 * (BO 4.1.4). Never a join or booking link.
 */
export function ItemCard({ card, href, inSavedList, viewerCountry }: { card: ItemCardData; href?: string; inSavedList?: boolean; viewerCountry?: string }) {
  const cancelled = inSavedList && card.state === "CANCELLED";
  const timing = card.kind !== "OPPORTUNITY" && card.startsAt ? timingBadge(card.startsAt) : undefined;
  const body = (
    <>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-canvas">
        {card.thumbnail && <Image src={card.thumbnail} alt="" unoptimized fill sizes="(min-width: 640px) 320px, 100vw" className="object-cover" />}
        {(cancelled || timing) && (
          <span className="absolute top-2 left-2">
            {cancelled ? <Badge tone="neutral">Cancelled</Badge> : <Badge tone={timing === "Live now" ? "success" : "brand"}>{timing}</Badge>}
          </span>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="navy">{REACH_BADGE[card.reach.level]}</Badge>
          <Badge tone="neutral">{card.category}</Badge>
        </div>
        <h3 className="line-clamp-2 text-card-title">{card.title}</h3>
        <p className="text-meta">{card.businessName}</p>
        <p className="text-caption">{locationLine(card, viewerCountry)}</p>
        {card.kind === "EVENT" && card.startsAt && <p className="text-sm">{formatViewerDateTime(card.startsAt)}{card.entry ? ` · ${card.entry}` : ""}</p>}
        {card.moneyLine && <p className="text-sm font-medium">{card.moneyLine}</p>}
      </div>
    </>
  );
  return (
    <article className="hover-pop rounded-2xl border border-line bg-surface p-3 shadow-card">
      {href ? <Link href={href} className="block focus:outline-none">{body}</Link> : body}
    </article>
  );
}
