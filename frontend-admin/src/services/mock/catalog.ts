import type { PlanName } from "@/types/account";
import type { MockAccountDetail as AccountDetail } from "./account-legacy";
import type { ListingDetail, ListingState } from "@/types/listing";
import type { ItemDetail, ItemType } from "@/types/item";
import type { ReportEntry } from "@/types/moderation";
import { BUSINESS_CATEGORIES } from "@/constants/geo";
import { CITIES, FIRST_NAMES, LAST_NAMES, daysAgo, hoursAgo, int, pick, seeded } from "./helpers";

/**
 * One coherent in-memory catalogue of accounts, listings and items so links between them resolve.
 * Mutated by the services so admin actions visibly change state.
 */
const rand = seeded(42);

const SHOP_WORDS = ["Oak Street", "Lakeside", "Royal", "City", "Green Valley", "Hilltop", "Main Street", "Summit", "Golden Gate", "Maple", "Liberty", "Riverside"] as const;
const SHOP_KINDS: Record<string, string> = {
  Restaurants: "Kitchen",
  Bakeries: "Bakers",
  Clothing: "Fabrics",
  Electronics: "Electronics",
  Pharmacies: "Pharmacy",
  Salons: "Salon",
  "Car repair": "Autos",
  Grocery: "Mart",
};
const ITEM_TITLES: Record<ItemType, readonly string[]> = {
  offer: ["20% off all pizza platters", "Buy 2 get 1 free on summer dresses", "Holiday sale: phones from $250", "Free delivery this weekend"],
  event: ["Live jazz night on the patio", "Kids baking workshop", "Grand opening day", "Wedding dress showcase"],
  auction: ["Vintage brass lamp", "Handwoven wool rug", "Signed baseball bat", "Antique pocket watch"],
  request: ["Need 50 lunch boxes for an office event", "Looking for a mobile repair shop open late", "Need a caterer for 200 guests", "Searching for a bridal makeup artist"],
  opportunity: ["Hiring two delivery riders", "Franchise partner wanted in San Antonio", "Part-time cashier needed", "Supplier wanted for coffee beans"],
  review: ["Great service, fresh food", "Rude staff, long wait", "Fair prices and quick repair", "Beautiful work on my dress"],
};
const REPORT_REASONS = ["Fake or misleading", "Spam", "Scam", "Inappropriate", "Stolen photo or text"] as const;

function makeReports(n: number): ReportEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `rp-${Math.floor(rand() * 1e6)}-${i}`,
    reason: pick(rand, REPORT_REASONS),
    weight: Number((0.5 + rand()).toFixed(2)),
    reporterTrust: int(rand, 20, 95),
    reportedAt: hoursAgo(int(rand, 2, 200)),
  }));
}

export const accounts: AccountDetail[] = [];
export const listings: ListingDetail[] = [];
export const items: ItemDetail[] = [];

const PLANS: PlanName[] = ["Free", "Free", "Paid monthly", "Paid yearly"];
const LISTING_STATES: ListingState[] = ["Live", "Live", "Live", "Live", "Dormant", "Suspended"];
const ITEM_TYPES: ItemType[] = ["offer", "event", "auction", "request", "opportunity", "review"];

for (let i = 0; i < 24; i++) {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const last = pick(rand, LAST_NAMES);
  const place = CITIES[i % CITIES.length];
  const accountId = `acc-${1001 + i}`;
  const ownsListing = i < 16;
  const listingId = ownsListing ? `ls-${1001 + i}` : null;
  const category = BUSINESS_CATEGORIES[i % BUSINESS_CATEGORIES.length];
  const listingName = ownsListing ? `${pick(rand, SHOP_WORDS)} ${SHOP_KINDS[category]}` : null;
  const plan = ownsListing ? pick(rand, PLANS) : "Free";
  const suspended = i === 5 || i === 13;
  const listingState: ListingState | null = ownsListing ? (suspended ? "Suspended" : pick(rand, LISTING_STATES)) : null;
  const phonePrefix = place.countryCode === "US" ? "+1 5" : place.countryCode === "CA" ? "+1 4" : place.countryCode === "GB" ? "+44 7" : "+61 4";

  const accountItems: ItemDetail[] = [];
  const itemCount = ownsListing ? int(rand, 1, 3) : 1;
  for (let j = 0; j < itemCount; j++) {
    const type: ItemType = ownsListing ? ITEM_TYPES[(i + j) % 5] : j % 2 ? "review" : "request";
    const bought = type === "request" || type === "review" ? 0 : int(rand, 7, 30);
    const used = Math.min(bought, int(rand, 0, 12));
    const id = `it-${3001 + items.length + accountItems.length}`;
    const visibility = i === 3 && j === 0 ? "emergency_hidden" : i === 7 && j === 0 ? "rule_hidden" : "visible";
    accountItems.push({
      id,
      type,
      title: pick(rand, ITEM_TITLES[type]),
      listingId,
      listingName,
      accountId,
      state: visibility === "visible" ? "Live" : "Hidden",
      visibility,
      daysLeft: bought - used,
      createdAt: daysAgo(int(rand, 3, 60)),
      fields: [
        { label: "Description", value: "Posted from the NAAMPATA app. Prices include tax." },
        { label: "City", value: place.city },
        { label: "Starts", value: daysAgo(int(rand, 0, 5)).slice(0, 10) },
        { label: "Ends", value: new Date(Date.now() + int(rand, 2, 20) * 86_400_000).toISOString().slice(0, 10) },
      ],
      versions: [
        { version: 1, at: daysAgo(10), fields: [{ label: "Description", value: "First draft of the post." }] },
        { version: 2, at: daysAgo(4), fields: [{ label: "Description", value: "Posted from the NAAMPATA app. Prices include tax." }] },
      ],
      history: [
        { id: `${id}-h1`, at: daysAgo(10), text: "Item created" },
        { id: `${id}-h2`, at: daysAgo(4), text: "Description edited" },
      ],
      ledger:
        bought > 0
          ? [
              { id: `${id}-l1`, at: daysAgo(10), kind: "bought", days: bought, note: "Google Play purchase" },
              { id: `${id}-l2`, at: daysAgo(1), kind: "used", days: used, note: "Days used so far" },
            ]
          : [],
      reports: makeReports(int(rand, 0, 3)),
      actionsTaken: [],
      numbers: { views: int(rand, 40, 4000), saves: int(rand, 0, 300), shares: int(rand, 0, 120), contacts: int(rand, 0, 200), impressions: int(rand, 400, 20000) },
      savedByCount: int(rand, 0, 80),
      reviews:
        type === "offer" || type === "event" || type === "auction" || type === "opportunity"
          ? [
              { id: `${id}-r1`, author: `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`, rating: int(rand, 3, 5), text: "Exactly as described.", at: daysAgo(2) },
              { id: `${id}-r2`, author: `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`, rating: int(rand, 1, 4), text: "Took a while to get a reply.", at: daysAgo(6) },
            ]
          : undefined,
    });
  }
  items.push(...accountItems);

  if (ownsListing && listingId && listingName && listingState) {
    listings.push({
      id: listingId,
      name: listingName,
      ownerAccountId: accountId,
      ownerName: `${first} ${last}`,
      category,
      city: place.city,
      countryCode: place.countryCode,
      state: listingState,
      plan,
      createdAt: daysAgo(int(rand, 30, 500)),
      pin: { lat: 30.2 + rand(), lng: -97.7 + rand() },
      fields: [
        { label: "Business name", value: listingName },
        { label: "Category", value: category },
        { label: "Address", value: `Shop ${int(rand, 1, 90)}, Main Street, ${place.city}` },
        { label: "Phone", value: `${phonePrefix}${int(rand, 10, 99)} ${int(rand, 1000000, 9999999)}` },
        { label: "Opening hours", value: "Mon–Sat 10:00–22:00" },
        { label: "Languages", value: "English, Spanish" },
      ],
      history: [
        { id: `${listingId}-h1`, at: daysAgo(90), text: "Listing created" },
        { id: `${listingId}-h2`, at: daysAgo(30), text: "Opening hours changed" },
        { id: `${listingId}-h3`, at: daysAgo(12), text: "Category corrected", adminName: "Emily Carter" },
      ],
      reports: makeReports(int(rand, 0, 3)),
      suspensionReason: listingState === "Suspended" ? "Fake or misleading" : undefined,
    });
  }

  accounts.push({
    id: accountId,
    displayName: `${first} ${last}`,
    phone: `${phonePrefix}${int(rand, 10, 99)} ${int(rand, 1000000, 9999999)}`,
    email: `${first.toLowerCase()}.${last.toLowerCase()}${i}@example.com`,
    city: place.city,
    countryCode: place.countryCode,
    state: suspended ? "suspended" : "active",
    plan,
    createdAt: daysAgo(int(rand, 3, 700)),
    listingId,
    listingName,
    emailVerified: i % 7 !== 3,
    joinPlatform: i % 3 === 0 ? "Web app" : i % 3 === 1 ? "App" : "Website",
    adultConfirmedAt: daysAgo(int(rand, 3, 700)),
    trustScore: int(rand, 15, 98),
    ladderRung: suspended ? 3 : int(rand, 0, 2),
    requestsRestricted: i === 9,
    purchaseBlocked: i === 2,
    suspensionReason: suspended ? "Scam" : undefined,
    marketingEmail: { optedIn: rand() > 0.4, changedAt: daysAgo(int(rand, 1, 300)) },
    linkedProviders: { google: rand() > 0.5, apple: rand() > 0.7 },
    listingState,
    itemStates: accountItems.map((it) => ({ id: it.id, title: it.title, type: it.type, state: it.state })),
    violations: suspended
      ? [
          { id: `${accountId}-v1`, at: daysAgo(60), feature: "offer", reason: "Spam", rung: 1, targetHref: `/items/${accountItems[0]?.id ?? ""}` },
          { id: `${accountId}-v2`, at: daysAgo(20), feature: "offer", reason: "Scam", rung: 2, targetHref: `/items/${accountItems[0]?.id ?? ""}` },
          { id: `${accountId}-v3`, at: daysAgo(2), feature: "listing", reason: "Scam", rung: 3, targetHref: `/listings/${listingId ?? ""}` },
        ]
      : [],
    appeals: suspended ? [{ id: `${accountId}-ap1`, at: daysAgo(1), subject: "Appeal against suspension", state: "Open" }] : [],
    purchases:
      plan === "Free"
        ? []
        : [
            { id: `${accountId}-p1`, date: daysAgo(40), product: plan, store: "Google Play" },
            { id: `${accountId}-p2`, date: daysAgo(10), product: "Offer days ×14", store: "Apple App Store" },
          ],
    chats: [
      { id: `${accountId}-c1`, withName: `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`, lastMessageAt: hoursAgo(int(rand, 1, 100)), messageCount: int(rand, 2, 40) },
      { id: `${accountId}-c2`, withName: `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`, lastMessageAt: hoursAgo(int(rand, 100, 400)), messageCount: int(rand, 2, 40) },
    ],
    notes: i % 4 === 0 ? [{ id: `${accountId}-n1`, at: daysAgo(15), adminName: "Michael Brooks", text: "Owner called about a duplicate listing; asked to merge." }] : [],
    history: [
      { id: `${accountId}-h1`, at: daysAgo(200), text: "Account created" },
      { id: `${accountId}-h2`, at: daysAgo(40), text: "Phone number verified" },
      ...(suspended ? [{ id: `${accountId}-h3`, at: daysAgo(2), text: "Account suspended", adminName: "Emily Carter" }] : []),
    ],
    sessions: [
      { id: `${accountId}-s1`, device: "Samsung Galaxy A54", platform: "App", lastActiveAt: hoursAgo(int(rand, 1, 30)), city: place.city },
      { id: `${accountId}-s2`, device: "Chrome on Windows", platform: "Web app", lastActiveAt: hoursAgo(int(rand, 30, 200)), city: place.city },
    ],
    totals: { views: int(rand, 100, 20000), saves: int(rand, 0, 900), shares: int(rand, 0, 300), contacts: int(rand, 0, 700), followers: int(rand, 0, 500), requestsReceived: int(rand, 0, 60) },
  });
}

export function findAccount(id: string) {
  return accounts.find((a) => a.id === id);
}
export function findListing(id: string) {
  return listings.find((l) => l.id === id);
}
export function findItem(id: string) {
  return items.find((i) => i.id === id);
}

// AL 6.4: a hand suspension for "Under 18" waits for a Super Admin to press "Confirm under 18".
const underEighteen = accounts.find((a, i) => a.state === "suspended" && i !== 5);
if (underEighteen) underEighteen.suspensionReason = "Under 18";
