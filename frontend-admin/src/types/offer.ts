export type OfferStatus = "DRAFT" | "PENDING" | "SCHEDULED" | "LIVE" | "CANCELLED" | "ENDED" | "ARCHIVED" | "REMOVED" | "DELETED";
export type OfferActionKind = "approve" | "decline" | "suspend" | "restore";

export interface OfferRow {
  id: string;
  title: string;
  status: OfferStatus;
  businessId: string;
  businessName: string;
  /** "Local · Austin", "National · Kenya", "International · Kenya, Uganda" or "International · Worldwide". */
  scope: string;
  imageUrl?: string;
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
  daysBought: number;
  daysUsed: number;
  reason?: string;
  /** An automatic check held this post (it shows as "Held by automatic check"). */
  heldReason?: string;
}

export interface OfferFilters {
  q?: string;
  status?: OfferStatus;
}

export interface OfferActionInput {
  offerId: string;
  kind: OfferActionKind;
  reason: string;
  note?: string;
}
