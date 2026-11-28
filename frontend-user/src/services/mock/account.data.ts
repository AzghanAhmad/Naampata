import type { HistoryEntry, NotificationPreference, Session, User } from "@/types/user";
import type { ChatMessage, ChatThread, ConsumerRequest, FollowedListing, SavedEntry } from "@/types/engagement";
import type { PlanFeatureRow, PlanPricing, Subscription } from "@/types/plan";

/**
 * Demo accounts so every Accounts & Login state can be explored without a backend. Sign in with an
 * email listed in the Development preview panel; any password of 8+ characters works except the
 * demo triggers in `mockAuthTriggers`.
 */
export type DemoKey = "consumer" | "owner" | "unverified" | "restricted" | "googleOnly" | "appleRelay" | "pending" | "leaked";

export const demoUsers: Record<DemoKey, User> = {
  consumer: {
    id: "u-100",
    email: "sarah@example.com",
    firstName: "Sarah",
    lastName: "Johnson",
    displayName: "Sarah J.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "ACTIVE",
    emailVerified: true,
    signInMethods: ["EMAIL", "GOOGLE"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2026-03-14T10:00:00Z",
  },
  owner: {
    id: "u-200",
    email: "michael@mainstreetbakery.com",
    firstName: "Michael",
    lastName: "Brooks",
    displayName: "Michael B.",
    countryCode: "US",
    timeZone: "America/New_York",
    phone: "+15125550123",
    state: "ACTIVE",
    emailVerified: true,
    signInMethods: ["EMAIL"],
    marketingOptIn: true,
    listingId: "l-1",
    createdAt: "2026-01-09T10:00:00Z",
  },
  unverified: {
    id: "u-300",
    email: "emily@example.com",
    firstName: "Emily",
    lastName: "Carter",
    displayName: "Emily C.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "UNVERIFIED",
    emailVerified: false,
    signInMethods: ["EMAIL"],
    marketingOptIn: true,
    listingId: null,
    createdAt: "2026-11-07T18:00:00Z",
  },
  restricted: {
    id: "u-400",
    email: "david@example.com",
    firstName: "David",
    lastName: "Miller",
    displayName: "David M.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "RESTRICTED",
    emailVerified: true,
    signInMethods: ["EMAIL"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2025-12-01T10:00:00Z",
    restrictionEndsAt: "2026-11-20T00:00:00Z",
  },
  googleOnly: {
    id: "u-500",
    email: "jessica.lee@gmail.com",
    firstName: "Jessica",
    lastName: "Lee",
    displayName: "Jessica L.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "ACTIVE",
    emailVerified: true,
    signInMethods: ["GOOGLE"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2026-05-02T10:00:00Z",
  },
  appleRelay: {
    id: "u-600",
    email: "x7k2m9q4pd@privaterelay.appleid.com",
    firstName: "Chris",
    lastName: "Taylor",
    displayName: "Chris T.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "ACTIVE",
    emailVerified: true,
    emailUndeliverable: true,
    signInMethods: ["APPLE"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2026-07-19T10:00:00Z",
  },
  pending: {
    id: "u-700",
    email: "robert@example.com",
    firstName: "Robert",
    lastName: "Wilson",
    displayName: "Robert W.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "DELETION_PENDING",
    emailVerified: true,
    signInMethods: ["EMAIL"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2025-10-02T10:00:00Z",
  },
  leaked: {
    id: "u-800",
    email: "amanda@example.com",
    firstName: "Amanda",
    lastName: "Garcia",
    displayName: "Amanda G.",
    countryCode: "US",
    timeZone: "America/New_York",
    state: "ACTIVE",
    emailVerified: true,
    signInMethods: ["EMAIL"],
    marketingOptIn: false,
    listingId: null,
    createdAt: "2026-02-11T10:00:00Z",
  },
};

/** Demo values that make the mock API answer with each AL error or state. */
export const mockAuthTriggers = {
  wrongPassword: "wrongpass1",
  commonPassword: "password123",
  wrongCode: "000000",
  expiredCode: "111111",
  lockedEmail: "locked@example.com",
  blockedEmail: "blocked@example.com",
  takenEmail: "taken@example.com",
  delayedEmail: "delayed@example.com",
  disposableDomains: ["mailinator.com", "10minutemail.com", "guerrillamail.com", "tempmail.com"],
  /** A name that fails the pre-publish text check (AL 8.2, AL 13 "Name fails moderation"). */
  blockedName: "Admin",
  undoExpiredToken: "expired",
};

/** Capital time zones for the demo countries (AL 3.1 step 7). The API owns the real mapping. */
export const capitalTimeZones: Record<string, string> = {
  US: "America/New_York",
  CA: "America/Toronto",
  GB: "Europe/London",
  AU: "Australia/Sydney",
};

export const sessions: Session[] = [
  { id: "s-1", platform: "WEB", label: "Chrome on Windows", city: "Austin", lastActiveAt: "2026-11-08T08:00:00Z", current: true },
  { id: "s-2", platform: "APP", label: "iPhone", city: "Austin", lastActiveAt: "2026-11-07T21:14:00Z", current: false, appVersion: "1.4.0 (212)" },
  { id: "s-3", platform: "APP", label: "Android phone", city: "Denver", lastActiveAt: "2026-10-10T12:30:00Z", current: false, appVersion: "1.3.2 (198)" },
  { id: "s-4", platform: "WEB", label: "Safari on Mac", city: "Chicago", lastActiveAt: "2026-09-28T16:45:00Z", current: false },
];

/** User History rows: only the events listed in Rulebook 9.8.6, newest first. */
export const history: HistoryEntry[] = [
  { id: "h-12", at: "2026-11-08T08:00:00Z", group: "SECURITY", event: "Sign-in from an unrecognised installation or browser", target: "Your account", doneBy: "You", platform: "Web app", reason: "Austin" },
  { id: "h-11", at: "2026-11-02T10:05:00Z", group: "OWN_POSTS", event: "Review posted", target: "Main Street Bakery", doneBy: "You", platform: "App", link: "/us/austin/main-street-bakery-7f3k#reviews" },
  { id: "h-10", at: "2026-10-27T10:00:00Z", group: "OWN_POSTS", event: "Request posted", target: "Need an electrician to fix ceiling fans", doneBy: "You", platform: "Web app", link: "/account/requests" },
  { id: "h-9", at: "2026-10-24T10:05:00Z", group: "MONEY", event: "Day pack bought", target: "20% off all birthday cakes this week", doneBy: "You", platform: "App", newValue: "7 days" },
  { id: "h-8", at: "2026-10-12T10:00:00Z", group: "SAFETY", event: "Content hidden", target: "Review of Riverside Plumbing Co.", doneBy: "NAAMPATA team", reason: "Your review was hidden because it includes personal contact details." },
  { id: "h-7", at: "2026-10-01T09:30:00Z", group: "ACCOUNT", event: "Marketing email turned on", target: "Your account", doneBy: "You", platform: "Web app", oldValue: "Off", newValue: "On" },
  { id: "h-6", at: "2026-09-20T14:10:00Z", group: "ACCOUNT", event: "Name changed", target: "Your account", doneBy: "You", platform: "Web app", oldValue: "Sara Johnson", newValue: "Sarah Johnson" },
  { id: "h-5", at: "2026-09-02T15:00:00Z", group: "SECURITY", event: "Password changed", target: "Your account", doneBy: "You", platform: "Web app", reason: "Your password was changed. Other devices were signed out." },
  { id: "h-4", at: "2026-06-11T11:00:00Z", group: "SECURITY", event: "Google linked", target: "Your account", doneBy: "You", platform: "App", reason: "Google sign-in was added to your account. Not you? Remove it in Settings → Sign-in methods." },
  { id: "h-3", at: "2026-04-03T08:20:00Z", group: "SECURITY", event: "Signed out of other devices", target: "Your account", doneBy: "You", platform: "Web app" },
  { id: "h-2", at: "2026-03-14T10:02:00Z", group: "SECURITY", event: "Email verified", target: "Your account", doneBy: "You", platform: "Web app" },
  { id: "h-1", at: "2026-03-14T10:00:00Z", group: "SECURITY", event: "Joined", target: "Your account", doneBy: "You", platform: "Web app" },
];

/** Rulebook 8.3.1: one switch per category, in this order; every switch starts ON. */
export const notificationPrefs: NotificationPreference[] = [
  { key: "CHAT", label: "Chat", description: "Push for new chat messages, and the unread-chat email. The in-app message stays.", enabled: true },
  { key: "REQUESTS", label: "Requests", description: "Push for request activity. The in-app message stays.", enabled: true },
  { key: "REVIEWS", label: "Reviews", description: "In-app messages for a new review or a review reply.", enabled: true },
  { key: "OFFERS", label: "Offers", description: "In-app messages about saved offers and new offers from businesses you follow.", enabled: true },
  { key: "EVENTS", label: "Events", description: "In-app messages about saved events and new events from businesses you follow.", enabled: true },
  { key: "AUCTIONS", label: "Auctions", description: "In-app messages about saved auctions and new auctions from businesses you follow.", enabled: true },
  { key: "BUSINESS_OPPORTUNITIES", label: "Business Opportunities", description: "In-app messages about saved opportunities and new ones from businesses you follow.", enabled: true },
];

export const saved: SavedEntry[] = [
  { id: "sv-1", kind: "LISTING", title: "Smile Dental Clinic", subtitle: "Dental Clinic · Denver", href: "/us/denver/smile-dental-clinic-x9ab", imageUrl: "https://picsum.photos/seed/smile-logo/400/400", savedAt: "2026-10-21T10:00:00Z" },
  { id: "sv-2", kind: "OFFER", title: "20% off all birthday cakes this week", subtitle: "Main Street Bakery · ends Nov 3", href: "/us/austin/main-street-bakery-7f3k#offers", imageUrl: "https://picsum.photos/seed/offer-cake/400/400", savedAt: "2026-10-26T10:00:00Z" },
  { id: "sv-3", kind: "LISTING", title: "Corner Book Café", subtitle: "Café · Chicago", href: "/us/chicago/corner-book-cafe-c8rt", imageUrl: "https://picsum.photos/seed/chai-logo/400/400", savedAt: "2026-09-30T10:00:00Z" },
  { id: "sv-4", kind: "OFFER", title: "Spring cleaning discount", subtitle: "Gone", href: "/us/austin/main-street-bakery-7f3k", savedAt: "2026-08-12T10:00:00Z", unavailable: true },
];

export const following: FollowedListing[] = [
  { id: "f-1", listingName: "Main Street Bakery", category: "Bakery", city: "Austin", href: "/us/austin/main-street-bakery-7f3k", logoUrl: "https://picsum.photos/seed/mainstreet-logo/400/400", followedAt: "2026-08-01T10:00:00Z" },
  { id: "f-2", listingName: "Smile Dental Clinic", category: "Dental Clinic", city: "Denver", href: "/us/denver/smile-dental-clinic-x9ab", logoUrl: "https://picsum.photos/seed/smile-logo/400/400", followedAt: "2026-09-12T10:00:00Z" },
];

export const threads: ChatThread[] = [
  { id: "t-1", listingId: "l-1", listingName: "Main Street Bakery", counterpartName: "Main Street Bakery", lastMessage: "Yes, we can do a 9-inch chocolate cake for Saturday.", lastMessageAt: "2026-10-28T17:40:00Z", unread: 1, archived: false, state: "OPEN", online: true, request: { title: "Wedding cake for 150 guests", state: "CLOSED" }, posterMasked: false, posterLocation: "Austin" },
  { id: "t-2", listingId: "l-2", listingName: "Riverside Plumbing Co.", counterpartName: "Riverside Plumbing Co.", lastMessage: "Our plumber can come tomorrow at 10 am.", lastMessageAt: "2026-10-25T09:12:00Z", unread: 0, archived: false, state: "OPEN", request: { title: "Need an electrician to fix ceiling fans", state: "LIVE" }, posterMasked: true, posterLocation: "Austin" },
  { id: "t-3", listingId: "l-5", listingName: "FixIt Mobile Repair", counterpartName: "FixIt Mobile Repair", lastMessage: "Your phone is ready for pickup.", lastMessageAt: "2026-09-02T14:00:00Z", unread: 0, archived: true, state: "READ_ONLY" },
  // CH 2.4: the reviewer's side of a listing's one private message.
  { id: "t-4", listingId: "l-1", listingName: "Main Street Bakery", counterpartName: "Main Street Bakery", lastMessage: "Thanks for the review! Could you tell us which cake you had?", lastMessageAt: "2026-11-02T10:00:00Z", unread: 1, archived: false, state: "OPEN", reviewOutreach: { side: "REVIEWER", listingName: "Main Street Bakery", displayName: "Alex R.", replied: false } },
  // CH 2.4 / 2.5: the listing's side, locked until the reviewer replies; the counterpart owns a Live listing.
  { id: "t-5", listingId: "l-9", listingName: "Lakeside Landscaping", counterpartName: "Sam K.", counterpartListing: { id: "l-7", name: "Sam's Print Shop", href: "/listing/l-7" }, lastMessage: "Thank you for your review. May we ask about the job site?", lastMessageAt: "2026-11-01T09:00:00Z", unread: 0, archived: false, state: "OPEN", reviewOutreach: { side: "LISTING", listingName: "Lakeside Landscaping", displayName: "Sam K.", replied: false } },
];

export const messages: ChatMessage[] = [
  { id: "m-1", threadId: "t-1", fromMe: true, text: "Hi, can you make a 9-inch chocolate cake for Saturday afternoon?", images: [], sentAt: "2026-10-28T17:30:00Z", status: "DELIVERED" },
  { id: "m-2", threadId: "t-1", fromMe: false, text: "Yes, we can do a 9-inch chocolate cake for Saturday.", images: [], sentAt: "2026-10-28T17:40:00Z", status: "DELIVERED" },
  { id: "m-3", threadId: "t-2", fromMe: true, text: "My kitchen faucet is leaking badly. Can someone come?", images: [], sentAt: "2026-10-25T08:50:00Z", status: "DELIVERED" },
  { id: "m-4", threadId: "t-2", fromMe: false, text: "Our plumber can come tomorrow at 10 am.", images: [], sentAt: "2026-10-25T09:12:00Z", status: "DELIVERED" },
  { id: "m-5", threadId: "t-3", fromMe: false, text: "Your phone is ready for pickup.", images: [], sentAt: "2026-09-02T14:00:00Z", status: "DELIVERED" },
  { id: "m-6", threadId: "t-4", fromMe: false, text: "Thanks for the review! Could you tell us which cake you had?", images: [], sentAt: "2026-11-02T10:00:00Z", status: "DELIVERED" },
  { id: "m-7", threadId: "t-5", fromMe: true, text: "Thank you for your review. May we ask about the job site?", images: [], sentAt: "2026-11-01T09:00:00Z", status: "DELIVERED" },
];

export const requests: ConsumerRequest[] = [
  { id: "rq-1", title: "Need an electrician to fix ceiling fans", description: "Three ceiling fans are not working in a house in South Austin. Need someone this week.", categories: ["Electrician"], budget: "$200", where: { kind: "CITIES", cities: ["Austin"], radiusKm: 10 }, photos: [], state: "LIVE", responses: 3, createdAt: "2026-10-27T10:00:00Z", expiresAt: "2026-11-15T10:00:00Z" },
  { id: "rq-3", title: "Piano tuning for an upright piano", description: "Upright piano, last tuned a few years ago. Anytime next week.", categories: ["Music Lessons"], where: { kind: "WORLDWIDE" }, photos: [], state: "PENDING", held: true, responses: 0, createdAt: "2026-11-08T09:00:00Z", expiresAt: "2026-11-15T09:00:00Z" },
  { id: "rq-4", title: "Weekend babysitter for two kids", description: "Saturday evening, two children aged 4 and 7, near downtown Denver.", categories: ["Childcare"], where: { kind: "CITIES", cities: ["Denver"], radiusKm: 5 }, photos: [], state: "LIVE", flag: "UNDER_REVIEW", responses: 1, createdAt: "2026-11-05T09:00:00Z", expiresAt: "2026-11-12T09:00:00Z" },
  { id: "rq-2", title: "Wedding cake for 150 guests", description: "Three-tier cake, vanilla and chocolate, for a December wedding.", categories: ["Bakery"], where: { kind: "CITIES", cities: ["Austin", "Denver"] }, photos: [], state: "CLOSED", responses: 5, createdAt: "2026-09-10T10:00:00Z", expiresAt: "2026-09-17T10:00:00Z" },
];

export const leadRows: ConsumerRequest[] = [
  { id: "ld-1", title: "Need an electrician to fix ceiling fans", description: "Three ceiling fans are not working in a house in South Austin. Need someone this week.", categories: ["Electrician"], budget: "$200", where: { kind: "CITIES", cities: ["Austin"], radiusKm: 10 }, photos: ["https://picsum.photos/seed/lead-fans/600/400"], state: "LIVE", responses: 3, createdAt: "2026-11-06T10:00:00Z", expiresAt: "2026-11-13T10:00:00Z" },
  { id: "ld-2", title: "Deep clean for a two-bedroom apartment", description: "Move-out cleaning, about 900 sq ft, Saturday if possible.", categories: ["Cleaning"], where: { kind: "COUNTRY", country: "United States" }, photos: [], state: "LIVE", responses: 0, createdAt: "2026-11-07T08:00:00Z", expiresAt: "2026-11-14T08:00:00Z" },
  { id: "ld-3", title: "Sink replacement in a small kitchen", description: "Need a plumber to replace a stainless sink.", categories: ["Plumber"], where: { kind: "CITIES", cities: ["Austin", "Denver"] }, photos: [], state: "LIVE", responses: 2, createdAt: "2026-11-04T08:00:00Z", expiresAt: "2026-11-11T08:00:00Z", responded: true, threadId: "t-2" },
  { id: "ld-4", title: "Wedding cake for 150 guests", description: "Three-tier cake, vanilla and chocolate.", categories: ["Bakery"], where: { kind: "WORLDWIDE" }, photos: [], state: "EXPIRED", responses: 5, createdAt: "2026-10-20T10:00:00Z", expiresAt: "2026-10-27T10:00:00Z" },
  { id: "ld-5", title: "Logo design for a food truck", description: "Looking for a simple logo and menu board.", categories: ["Design"], where: { kind: "CITIES", cities: ["Denver"], radiusKm: 25 }, photos: [], state: "LIVE", responses: 1, createdAt: "2026-11-03T10:00:00Z", expiresAt: "2026-11-10T10:00:00Z", dismissed: true },
];

export const planPricing: Record<string, PlanPricing> = {
  US: { countryCode: "US", prices: [{ period: "MONTHLY", amount: 9.99, currency: "USD" }, { period: "YEARLY", amount: 99.99, currency: "USD" }], checkedAt: "2026-10-29T00:00:00Z" },
  DEFAULT: { countryCode: "*", prices: [{ period: "MONTHLY", amount: 9.99, currency: "USD" }, { period: "YEARLY", amount: 99.99, currency: "USD" }], checkedAt: "2026-10-29T00:00:00Z" },
};

export const subscription: Subscription = {
  state: "ACTIVE",
  period: "YEARLY",
  store: "GOOGLE",
  listingName: "Main Street Bakery",
  price: { amount: 99.99, currency: "USD" },
  renewsAt: "2027-03-01T00:00:00Z",
  purchases: [
    { id: "pu-1", date: "2026-03-01T10:00:00Z", product: "Paid Plan · Yearly", store: "GOOGLE" },
    { id: "pu-2", date: "2026-10-24T10:05:00Z", product: "7-day pack", store: "GOOGLE" },
  ],
};

/** BL 6.4 Free-vs-Paid table, limited to the limits stated in the Business Listing specification. */
export const planFeatures: PlanFeatureRow[] = [
  { feature: "Business categories", free: "1 primary", paid: "1 primary + 3 extra" },
  { feature: "Products", free: "5", paid: "25" },
  { feature: "Gallery photos", free: "3", paid: "200, with albums" },
  { feature: "Links", free: "1", paid: "10" },
  { feature: "Extra named phone numbers", free: "—", paid: "Up to 5" },
  { feature: "FAQs", free: "—", paid: "Up to 10" },
  { feature: "Request leads", free: "Summary only", paid: "Full details and respond" },
];

import type { AppNotification, MyReview } from "@/types/engagement";

const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

/** RV 3.3: the first review is inside its 24-hour edit window; the others are past it. */
export const myReviews: MyReview[] = [
  { id: "mr-1", target: "BUSINESS", listingId: "l-1", businessName: "Main Street Bakery", stars: 5, text: "Fresh rolls and friendly staff.", state: "CHECKING", createdAt: hoursFromNow(-3), editableUntil: hoursFromNow(21) },
  { id: "mr-2", target: "BUSINESS", listingId: "l-2", businessName: "Riverside Auto Repair", stars: 4, text: "Fair price and done on time.", state: "PUBLISHED", createdAt: "2026-10-20T15:00:00Z", editableUntil: "2026-10-21T15:00:00Z" },
  { id: "mr-3", target: "BUSINESS", listingId: "l-3", businessName: "Oak Street Dental", stars: 1, text: "Long wait.", state: "REMOVED", createdAt: "2026-09-02T10:00:00Z", editableUntil: "2026-09-03T10:00:00Z" },
];

export const appNotifications: AppNotification[] = [
  { id: "n-1", category: "CHAT", title: "New message", body: "Main Street Bakery sent you a message.", href: "/account/messages", read: false, createdAt: hoursFromNow(-1) },
  { id: "n-2", category: "REVIEWS", title: "Review reply", body: "Main Street Bakery replied to your review.", href: "/account/reviews", read: false, createdAt: hoursFromNow(-5) },
  { id: "n-3", category: "EVENTS", title: "Event starting soon", body: "A saved event starts tomorrow.", href: "/account/saved", read: true, createdAt: hoursFromNow(-30) },
  { id: "n-4", category: null, title: "Your listing changed", body: "Your listing was updated after review.", href: "/account", read: true, createdAt: hoursFromNow(-60) },
  { id: "n-5", category: "REVIEWS", title: "Your review was removed", body: "Your review of Riverside Plumbing Co. was removed because it broke the review rules.", href: "/account/reviews", read: false, createdAt: hoursFromNow(-80), decidedBy: "AUTO" },
  { id: "n-6", category: "CHAT", title: "New message", body: "Main Street Bakery sent you a message about your review.", href: "/account/messages?thread=t-4", read: false, createdAt: hoursFromNow(-90) },
];

/* NAAMPATA_DEMO_TRIM: features with no backend yet (chat, saved, following, consumer requests, own-review mocks) start EMPTY
 * unless demo mode is chosen explicitly, so a tester never sees invented messages or requests next to real data. */
if (process.env.NEXT_PUBLIC_DATA_SOURCE !== "mock") {
  for (const rows of [saved, following, threads, messages, requests, leadRows, myReviews, appNotifications] as unknown[][]) rows.length = 0;
}
