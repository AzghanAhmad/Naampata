import type { ID, ISODate } from "./common";
import type { NotificationCategory } from "./user";

/** S3: who decided a hide, removal or rejection; a stored value from the Safety Gate log (SF 3.9). */
export type DecidedBy = "AUTO" | "PERSON";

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
  /** CH 2.4.5 inputs for "Message privately"; the API stays the authority. */
  authorId?: ID;
  reviewerAccount?: "ACTIVE" | "SUSPENDED" | "DELETED";
  reviewerBlocked?: boolean;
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
  /** CH 2.5: set when the account side owns a Live listing; the name shows as "[Display name] · [Listing name]". */
  counterpartListing?: { id: ID; name: string; href: string };
  /** CH 2.4: a listing's one private message to a reviewer. `side` is the viewer's side. */
  reviewOutreach?: { side: "LISTING" | "REVIEWER"; listingName: string; displayName: string; replied: boolean };
}

export interface ChatMessage {
  id: ID;
  threadId: ID;
  fromMe: boolean;
  text: string;
  /** Photo URLs (the live API sends at most one, as `imageUrl`). */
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
  /** The poster changed it after posting; matched businesses see an "Edited" marker. */
  edited?: boolean;
  countryCode?: string;
  state: RequestState;
  responses: number;
  /** How many businesses the request was delivered to (set by the API). */
  matchedCount?: number;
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
  /** Business feed: delivered but not yet opened. */
  unseen?: boolean;
  /** Business feed: matched by the widened search (same category, same country), not the exact city. */
  wider?: boolean;
  /** Business feed, Free plan: only the summary is sent (BL 6.4). `photoCount` still says how many photos there are. */
  detailsLocked?: boolean;
  photoCount?: number;
  /** Rulebook 3.10.9: a copyright removal asks more of the Appeal screen. */
  removalReason?: "COPYRIGHT" | "OTHER";
  decidedBy?: DecidedBy;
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
export type ReviewTarget = "BUSINESS" | "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY";
export const REVIEW_TARGETS: { value: ReviewTarget; label: string; noun: string }[] = [
  { value: "BUSINESS", label: "Business", noun: "business" },
  { value: "OFFER", label: "Offer", noun: "offer" },
  { value: "EVENT", label: "Event", noun: "event" },
  { value: "AUCTION", label: "Auction", noun: "auction" },
  { value: "OPPORTUNITY", label: "Business opportunity", noun: "business opportunity" },
];

export interface MyReview {
  id: ID;
  /** What the review is about: a business, or one of its offers, events, auctions or opportunities (RV 1.3). */
  target: ReviewTarget;
  targetId?: ID;
  /** Title of the offer, event, auction or opportunity; the business name for a business review. */
  targetName?: string;
  images?: string[];
  listingId: ID;
  businessName: string;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  state: ReviewState;
  createdAt: ISODate;
  editableUntil: ISODate;
  decidedBy?: DecidedBy;
}

/** In-app message (Rulebook 8.3). `category` ties it to the switch that can mute it; null = cannot be muted (8.3.1.2). */
export interface AppNotification {
  id: ID;
  category: NotificationCategory | null;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: ISODate;
  /** S3: shown on hide, removal and rejection notices. */
  decidedBy?: DecidedBy;
}
