"use client";

import { useState } from "react";
import { Field, Input, Modal, Notice } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { computeVisibleUntil, formatViewerDateTime, maxBuyableDays } from "@/features/items/lib/time";
import type { OwnerItem, OwnerListing } from "@/services/business.service";
import { ITEM_LABELS } from "@/types/item";
import { BuyInApp } from "../components/primitives";
import { useDayPrice } from "./use-items";

/**
 * AU 3.1 step 5 / AU 4.1.1 pack screen. On the web it shows the same screen with one button that opens the app
 * (Rule 12.2); payment itself happens only through Apple or Google.
 */
export function PackScreen({ open, onClose, item, listing, preview }: { open: boolean; onClose: () => void; item: OwnerItem; listing: OwnerListing; preview: React.ReactNode }) {
  const price = useDayPrice();
  const noun = ITEM_LABELS[item.kind].noun;
  const max = maxBuyableDays(item);
  const [days, setDays] = useState(Math.min(max, 7) || 1);
  const n = Math.min(Math.max(1, days || 1), Math.max(1, max));
  const hasVerifiedPhone = !!listing.contact.primaryPhone?.verified;
  const until = computeVisibleUntil({ ...item, daysLeft: item.daysLeft + n });
  const word = item.kind === "OPPORTUNITY" ? "post" : noun; // BO 3.1 step 5 says "post"
  const startLabel = { OFFER: "Deal starts", EVENT: "Event starts", AUCTION: "Auction starts", OPPORTUNITY: "" }[item.kind];
  return (
    <Modal open={open} onClose={onClose} size="lg" title="Buy days" description={`For this ${noun} only. Days are never moved to another item.`}>
      <div className="space-y-5">
        <p className="text-label">Check everything. A live {word} can&apos;t be edited.</p>
        <div className="max-h-[50vh] overflow-y-auto rounded-2xl border border-line p-4">{preview}</div>
        {max === 0 ? (
          <Notice tone="info">This item already has enough days to reach its end.</Notice>
        ) : (
          <>
            {!hasVerifiedPhone && <Notice tone="warning">Your listing needs a verified phone number before you can buy days. The app asks for it first.</Notice>}
            {startLabel && <p className="text-meta">Visibility days count from Visible from, not from {startLabel}. Showing the {noun} early costs days.</p>}
            <p className="text-meta">Days are not returned if you {item.kind === "OPPORTUNITY" ? "end or delete" : "cancel, end or delete"} this {word}.</p>
            <Field label="Number of days" htmlFor="pack-days" hint={`From 1 to ${max}. It can't run past the ${noun}'s end.`}>
              <Input id="pack-days" type="number" inputMode="numeric" min={1} max={max} value={days} onChange={(e) => setDays(Number(e.target.value))} />
            </Field>
            <div className="rounded-xl bg-canvas p-4 text-sm">
              <p>Total: <span className="font-semibold">{price.data ? formatMoney(price.data.amount * n, price.data.currency) : "…"}</span> for {n} day{n === 1 ? "" : "s"}</p>
              {until && <p className="mt-1 text-meta">Visible until about {formatViewerDateTime(until)}</p>}
              <p className="mt-1 text-caption">The final price is shown by Apple or Google in the app.</p>
            </div>
            <BuyInApp note="Days are bought only in the NAAMPATA app on Android or iPhone. Open the app, sign in with this account, open this item and tap Buy days." />
          </>
        )}
      </div>
    </Modal>
  );
}
