import type { ID, ISODate } from "./common";

export type ReviewState = "CHECKING" | "PUBLISHED" | "DELETED" | "REMOVED";

export interface Review {
  id: ID;
  authorName: string;
  stars: 1 | 2 | 3 | 4 | 5;
  text?: string;
  photos: string[];
  helpfulCount: number;
  markedHelpful: boolean;
  state: ReviewState;
  reply?: { businessName: string; text: string; at: ISODate; edited?: boolean };
  /** Own review: shown with Edit (24 h) and Delete in My Reviews (RV 3.3). */
  mine?: boolean;
  createdAt: ISODate;
  editableUntil?: ISODate;
  /** BL 4C.18: an edit never re-dates a review; it shows "edited" instead. */
  edited?: boolean;
}

export type ReviewSort = "newest" | "highest" | "lowest" | "photos";

export interface ChatThread {
  id: ID;
  listingId: ID;
  listingName: string;
  counterpartName: string;
  lastMessage: string;
  lastMessageAt: ISODate;
  unread: number;
  archived: boolean;
  state: "OPEN" | "READ_ONLY";
  online?: boolean;
  /** Pinned Request card (RQ 6.5.1); "UNAVAILABLE" once deleted, removed or purged (RQ 6.5.4). */
  request?: { title: string; state: RequestState | "UNAVAILABLE" };
  /** Poster has not replied yet, so the listing sees "A user in [location]" (RQ 6.5.2). */
  posterMasked?: boolean;
  posterLocation?: string;
}

export interface ChatMessage {
  id: ID;
  threadId: ID;
  fromMe: boolean;
  text: string;
  images: string[];
  sentAt: ISODate;
  status: "SENT" | "DELIVERED";
}

export type RequestState = "PENDING" | "LIVE" | "CLOSED" | "EXPIRED" | "ARCHIVED" | "DELETED" | "REMOVED";

export interface ConsumerRequest {
  id: ID;
  title: string;
  description: string;
  categories: string[];
  budget?: string;
  where: { kind: "CITIES"; cities: string[]; radiusKm?: number } | { kind: "COUNTRY"; country: string } | { kind: "WORLDWIDE" };
  photos: string[];
  state: RequestState;
  responses: number;
  createdAt: ISODate;
  expiresAt: ISODate;
  /** Held "Checking…" past the normal window (RQ 4.4). */
  held?: boolean;
  /** RQ 5.4: Under Review stays visible; Hidden and Rule-hidden are dark. */
  flag?: "UNDER_REVIEW" | "HIDDEN" | "RULE_HIDDEN";
  /** Business-side lead flags, per listing (RQ 4.5). */
  responded?: boolean;
  dismissed?: boolean;
  threadId?: string;
  blocked?: boolean;
}

export interface SavedEntry {
  id: ID;
  kind: "LISTING" | "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY";
  title: string;
  subtitle: string;
  href: string;
  imageUrl?: string;
  savedAt: ISODate;
  /** The listing or item is gone; shown greyed as "No longer available" (BL 4A.4.7). */
  unavailable?: boolean;
}

export interface FollowedListing {
  id: ID;
  listingName: string;
  category: string;
  city: string;
  href: string;
  logoUrl?: string;
  followedAt: ISODate;
}

/** RV 3.3: own review in My Reviews. Editable for 24 hours; deletable any time. */
export interface MyReview {
  id: ID;
  listingId: ID;
  businessName: string;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  state: ReviewState;
  createdAt: ISODate;
  editableUntil: ISODate;
}

/** In-app message (Rulebook 8.3). `category` ties it to the switch that can mute it; null = cannot be muted (8.3.1.2). */
export interface AppNotification {
  id: ID;
  category: "CHAT" | "REQUESTS" | "REVIEWS" | "OFFERS" | "EVENTS" | "AUCTIONS" | "BUSINESS_OPPORTUNITIES" | null;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: ISODate;
}
