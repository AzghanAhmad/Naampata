import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui";
import { BIDDING_METHOD_LABEL, REACH_BADGE, RESERVE_LABEL, type AuctionCardData } from "@/types/item";
import { locationLine } from "./lib/location";
import { formatViewerDateTime, timingBadge } from "./lib/time";

/** AU 4.2 short line: reserve, plus the bidding method where given ("Timed · No reserve"). */
export const reserveLine = (c: Pick<AuctionCardData, "biddingMethod" | "reserve">) =>
  [c.biddingMethod && BIDDING_METHOD_LABEL[c.biddingMethod], RESERVE_LABEL[c.reserve]].filter(Boolean).join(" · ");

/**
 * AU 4.2 auction card: thumbnail, title, one reach badge, the auction category badge, one location line,
 * business name, Auction starts in the viewer's time, the reserve line, Starting price, and exactly one
 * timing badge — replaced by Cancelled only in a saver's Saved list. Never the bidding link.
 */
export function AuctionCard({ card, href, inSavedList, viewerCountry }: { card: AuctionCardData; href?: string; inSavedList?: boolean; viewerCountry?: string }) {
  const cancelled = inSavedList && card.state === "CANCELLED";
  const body = (
    <>
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-canvas">
        {card.thumbnail && <Image src={card.thumbnail} alt="" unoptimized fill sizes="(min-width: 640px) 320px, 100vw" className="object-cover" />}
        <span className="absolute top-2 left-2">
          {cancelled ? <Badge tone="neutral">Cancelled</Badge> : <Badge tone={timingBadge(card.startsAt) === "Live now" ? "success" : "brand"}>{timingBadge(card.startsAt)}</Badge>}
        </span>
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="navy">{REACH_BADGE[card.reach.level]}</Badge>
          <Badge tone="neutral">{card.category}</Badge>
        </div>
        <h3 className="line-clamp-2 text-card-title">{card.title}</h3>
        <p className="text-meta">{card.businessName}</p>
        <p className="text-caption">{locationLine(card, viewerCountry)}</p>
        <p className="text-sm">{formatViewerDateTime(card.startsAt)}</p>
        <p className="text-sm font-medium">{reserveLine(card)}</p>
        {card.startingPrice && <p className="text-sm text-muted">{card.startingPrice}</p>}
      </div>
    </>
  );
  return (
    <article className="hover-pop rounded-2xl border border-line bg-surface p-3 shadow-card">
      {href ? <Link href={href} className="block focus:outline-none">{body}</Link> : body}
    </article>
  );
}
