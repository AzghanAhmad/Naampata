import type {
  AppealItem,
  BanConfirmation,
  CsamFlag,
  DeadLinkItem,
  HeldItem,
  ReviewQueueItem,
  RuleHiddenItem,
  WatchEntry,
} from "@/types/moderation";
import { accounts, items, listings } from "./catalog";
import { daysAgo, hoursAgo, hoursFromNow } from "./helpers";

const acc = (i: number) => accounts[i];

export const reviewQueue: ReviewQueueItem[] = [
  {
    id: "rv-1000",
    feature: "listing",
    title: `${listings[1].name} — copied product photos`,
    threshold: "A",
    countryCode: listings[1].countryCode,
    city: listings[1].city,
    accountId: listings[1].ownerAccountId,
    accountName: listings[1].ownerName,
    accountAgeDays: 140,
    trustScore: 61,
    priorViolations: 0,
    reports: [],
    enteredAt: hoursAgo(2),
    visibility: "visible",
    fields: [
      { label: "Listing", value: listings[1].name },
      { label: "Category", value: listings[1].category },
    ],
    copyright: {
      name: "Lakeside Photography Studio",
      email: "legal@lakesidestudio.com",
      link: `https://naampata.com/b/${listings[1].id}`,
      whatCopiedAndWhy: "All six gallery photos are from our 2025 catalogue shoot. We never licensed them to this business.",
      goodFaithTickedAt: hoursAgo(2.2),
    },
    targetHref: `/listings/${listings[1].id}`,
  },
  {
    id: "rv-1001",
    feature: "offer",
    title: items[0].title,
    threshold: "A",
    countryCode: acc(0).countryCode,
    city: acc(0).city,
    accountId: acc(0).id,
    accountName: acc(0).displayName,
    accountAgeDays: 420,
    trustScore: acc(0).trustScore,
    priorViolations: 1,
    reports: [
      { id: "r1", reason: "Fake or misleading", weight: 1, reporterTrust: 82, reportedAt: hoursAgo(70), fromPhoto: true },
      { id: "r2", reason: "Scam", weight: 0.5, reporterTrust: 34, reportedAt: hoursAgo(60) },
      { id: "r3", reason: "Fake or misleading", weight: 1.2, reporterTrust: 91, reportedAt: hoursAgo(50) },
    ],
    enteredAt: hoursAgo(68),
    visibility: "emergency_hidden",
    paidDaysPausedSince: hoursAgo(50),
    reportedPhoto: { alt: "Offer banner showing a discounted pizza platter", tone: "bg-amber-200" },
    fields: [
      { label: "Discount", value: "20%" },
      { label: "Valid", value: "Until Sunday" },
      { label: "Terms", value: "Dine-in only" },
    ],
    targetHref: `/items/${items[0].id}`,
  },
  {
    id: "rv-1002",
    feature: "review",
    title: "Rude staff, long wait",
    threshold: "B",
    countryCode: acc(16).countryCode,
    city: acc(16).city,
    accountId: acc(16).id,
    accountName: acc(16).displayName,
    accountAgeDays: 4,
    trustScore: 22,
    priorViolations: 0,
    reports: [{ id: "r4", reason: "Inappropriate", weight: 1, reporterTrust: 70, reportedAt: hoursAgo(40) }],
    enteredAt: hoursAgo(40),
    visibility: "visible",
    fields: [
      { label: "Rating", value: "1 of 5" },
      { label: "Review text", value: "Worst place ever, the owner is a thief and a liar." },
      { label: "About", value: listings[2].name },
    ],
    targetHref: `/items/${items[items.length - 1].id}`,
  },
  {
    id: "rv-1003",
    feature: "chat",
    title: "Chat between buyer and seller",
    threshold: "B",
    countryCode: acc(4).countryCode,
    city: acc(4).city,
    accountId: acc(4).id,
    accountName: acc(4).displayName,
    accountAgeDays: 95,
    trustScore: acc(4).trustScore,
    priorViolations: 2,
    reports: [{ id: "r5", reason: "Scam", weight: 0, reporterTrust: 66, reportedAt: hoursAgo(30) }],
    enteredAt: hoursAgo(30),
    visibility: "visible",
    fields: [
      { label: "Reported message", value: "Send the advance by Venmo first, then I will ship." },
      { label: "Messages in thread", value: "18" },
    ],
    targetHref: `/accounts/${acc(4).id}`,
  },
  {
    // Demonstrates AP 13 "Two admins open the same queue item": the first confirm here fails.
    id: "rv-1004",
    feature: "auction",
    title: "Vintage brass lamp",
    threshold: "A",
    countryCode: acc(8).countryCode,
    city: acc(8).city,
    accountId: acc(8).id,
    accountName: acc(8).displayName,
    accountAgeDays: 300,
    trustScore: acc(8).trustScore,
    priorViolations: 0,
    reports: [{ id: "r6", reason: "Fake or misleading", weight: 1, reporterTrust: 75, reportedAt: hoursAgo(20) }],
    enteredAt: hoursAgo(20),
    visibility: "emergency_hidden",
    paidDaysPausedSince: hoursAgo(19),
    fields: [
      { label: "Business", value: "Summit Electronics" },
      { label: "Reach", value: "Toronto and nearby" },
      { label: "Venue", value: "Online" },
      { label: "Starts / ends", value: "Started 2 days ago / ends in 3 days" },
      { label: "Reserve and bidding method", value: "Reserve $1,800 · bids by message" },
      { label: "Bidding link", value: "https://naampata.com/auctions/vintage-lamp" },
      { label: "Days left", value: "3" },
      { label: "Safety Gate result", value: "Passed" },
    ],
    targetHref: `/items/${items[8].id}`,
  },
  {
    id: "rv-1005",
    feature: "request",
    title: "Need 50 lunch boxes for an office event",
    threshold: "B",
    countryCode: "CA",
    city: "Toronto",
    accountId: acc(18).id,
    accountName: acc(18).displayName,
    accountAgeDays: 12,
    trustScore: 48,
    priorViolations: 0,
    reports: [{ id: "r7", reason: "Spam", weight: 0.5, reporterTrust: 40, reportedAt: hoursAgo(10) }],
    enteredAt: hoursAgo(10),
    visibility: "visible",
    fields: [
      { label: "Budget", value: "$900" },
      { label: "Needed by", value: "Friday" },
    ],
    targetHref: `/accounts/${acc(18).id}`,
  },
];

const enrich = (id: string, extra: Partial<ReviewQueueItem>) => Object.assign(reviewQueue.find((q) => q.id === id) ?? {}, extra);
enrich("rv-1001", { card: { business: { name: listings[0].name, href: `/listings/${listings[0].id}` }, thumbnailAlt: "Discounted pizza platter", reach: "Austin and nearby", daysLeft: 5, safetyGate: "Passed" } });
enrich("rv-1002", {
  reviewContext: {
    listingOrItem: listings[2].name,
    versions: [
      { version: 1, rating: 3, text: "Okay food, slow service.", at: hoursAgo(120) },
      { version: 2, rating: 1, text: "Worst place ever, the owner is a thief and a liar.", at: hoursAgo(41), reported: true },
    ],
    photos: [],
    reporterReportCount: 3,
    fraudSignals: ["SPIKE_REVIEWS_24H"],
  },
});
enrich("rv-1003", {
  chatContext: {
    messages: [
      { from: "Buyer", text: "Is the sofa still available?", at: hoursAgo(31) },
      { from: "Seller", text: "Yes. Send the advance by Venmo first, then I will ship.", at: hoursAgo(30) },
    ],
    parties: [
      { name: "Buyer", accountAgeDays: 210, trustScore: 72, plan: "Free", priorReports: 0 },
      { name: "Seller", accountAgeDays: 95, trustScore: 40, plan: "Paid monthly", priorReports: 2 },
    ],
    reporterReportCount: 1,
  },
});
enrich("rv-1005", { card: { business: { name: "Requested by a customer", href: `/accounts/${acc(18).id}` }, reach: "Toronto and nearby", daysLeft: 3 }, lowPriority: true });

export const appeals: AppealItem[] = [
  {
    id: "ap-2001",
    feature: "offer",
    title: items[1]?.title ?? "Offer",
    snapshot: [
      { label: "Title", value: items[1]?.title ?? "Offer" },
      { label: "Discount", value: "Buy 2 get 1" },
    ],
    appealText: "The offer was real. We had stock for the whole weekend; the reporter is a competitor across the road. Please look at our receipts.",
    filedAt: daysAgo(9),
    accountId: acc(1).id,
    accountName: acc(1).displayName,
    originalAction: "remove",
    originalReason: "Fake or misleading",
    originalAdminId: "adm-2",
    originalAdminName: "Michael Brooks",
    decidedAt: daysAgo(10),
    soloOperatorCase: false,
    targetHref: `/items/${items[1]?.id ?? ""}`,
  },
  {
    id: "ap-2002",
    feature: "listing",
    title: "Purchase block",
    snapshot: [],
    appealText: "My card was stolen and the bank reversed the charges. I have bought again with a new card.",
    filedAt: daysAgo(3),
    accountId: acc(2).id,
    accountName: acc(2).displayName,
    originalAction: "remove",
    originalReason: "Store reversals",
    originalAdminId: "system",
    originalAdminName: "System",
    decidedAt: daysAgo(4),
    soloOperatorCase: false,
    purchaseBlock: {
      reversals: [
        { date: daysAgo(20), store: "Google", product: "Paid monthly" },
        { date: daysAgo(12), store: "Google", product: "Offer days ×14" },
      ],
    },
    targetHref: `/accounts/${acc(2).id}`,
  },
  {
    id: "ap-2003",
    feature: "review",
    title: "Worst place ever",
    snapshot: [
      { label: "Rating", value: "1 of 5" },
      { label: "Text", value: "Worst place ever." },
    ],
    appealText: "I only wrote my honest experience.",
    filedAt: daysAgo(2),
    accountId: acc(17).id,
    accountName: acc(17).displayName,
    originalAction: "remove",
    originalReason: "Inappropriate",
    originalAdminId: "adm-1",
    originalAdminName: "Emily Carter",
    decidedAt: daysAgo(3),
    soloOperatorCase: true,
    targetHref: `/accounts/${acc(17).id}`,
  },
  // R27: a copyright appeal. The system emailed it to the complainant when it was sent; the hold counts weekdays from receipt.
  {
    id: "ap-2004",
    feature: "listing",
    title: `${listings[1].name} — copied product photos`,
    snapshot: [
      { label: "Listing", value: listings[1].name },
      { label: "Report reason", value: "Stolen photo or text (copyright)" },
    ],
    appealText: "These photos were taken by my cousin, who gave me written permission. I can send the email.",
    filedAt: daysAgo(4),
    accountId: listings[1].ownerAccountId,
    accountName: listings[1].ownerName,
    originalAction: "remove",
    originalReason: "Stolen photo or text (copyright)",
    originalAdminId: "adm-2",
    originalAdminName: "Michael Brooks",
    decidedAt: daysAgo(6),
    soloOperatorCase: false,
    copyright: {
      postalAddress: "412 Maple Street, Apt 3, Columbus, OH 43215",
      phone: "+1 614 555 0142",
      tickBoxAccepted: true,
      receivedAt: daysAgo(4),
      emailedToComplainantAt: daysAgo(4),
      complainantEmail: "legal@lakesidestudio.com",
      holdWeekdays: 12,
    },
    targetHref: `/listings/${listings[1].id}`,
  },
  // AF 11.4: affiliate appeals. Made by an Affiliate Manager, so that login sees greyed buttons.
  {
    id: "ap-2005",
    feature: "listing",
    title: "Affiliate Stop (Policy breach)",
    snapshot: [],
    appealText: "I never used the NAAMPATA logo in an advert. The page that did was copied by someone else.",
    filedAt: daysAgo(3),
    accountId: acc(5).id,
    accountName: acc(5).displayName,
    originalAction: "remove",
    originalReason: "Three strikes within 12 months",
    originalAdminId: "system",
    originalAdminName: "System",
    decidedAt: daysAgo(10),
    soloOperatorCase: false,
    affiliate: {
      affiliateId: "aff-3",
      code: "t4h8y1r6df",
      kind: "Stop",
      referralLines: ["5 referrals: 1 earned and waiting, 4 ready to pay"],
      strikeLines: ["Store reversal after Paid", "Store reversal after Paid", "Business removed after Paid"],
    },
    targetHref: "/affiliates/aff-3",
  },
  {
    id: "ap-2006",
    feature: "listing",
    title: "Affiliate fake mark",
    snapshot: [],
    appealText: "That bakery is real. I can show you the shop front and the owner's number.",
    filedAt: daysAgo(1),
    accountId: acc(4).id,
    accountName: acc(4).displayName,
    originalAction: "remove",
    originalReason: "Fake or throw-away business",
    originalAdminId: "adm-12",
    originalAdminName: "Jordan Reed",
    decidedAt: daysAgo(2),
    soloOperatorCase: false,
    affiliate: {
      affiliateId: "aff-2",
      code: "p7d2w5n8ce",
      kind: "Fake mark",
      referralId: "rf-fake-1",
      referralLines: ["Referral marked Business not genuine; it was Ready to pay before the mark"],
      strikeLines: ["Store reversal after Paid", "Business removed after Paid"],
    },
    targetHref: "/affiliates/aff-2",
  },
];

export const heldItems: HeldItem[] = [
  { id: "hd-3001", kind: "held", feature: "offer", title: "Imported perfume clearance", holdReason: "Regulated product check", heldSince: hoursAgo(30), accountId: acc(6).id, accountName: acc(6).displayName, daysOnItem: 14, targetHref: `/accounts/${acc(6).id}` },
  { id: "hd-3002", kind: "outage", feature: "event", title: "Kids baking workshop", holdReason: "Image scan provider outage", heldSince: hoursAgo(6), accountId: acc(3).id, accountName: acc(3).displayName, daysOnItem: 0, targetHref: `/accounts/${acc(3).id}` },
  { id: "hd-3003", kind: "profile_change", feature: "listing", title: "Name change to “Royal Bakers”", holdReason: "Possible impersonation — same pin, similar name", heldSince: hoursAgo(12), accountId: acc(9).id, accountName: acc(9).displayName, daysOnItem: 0, targetHref: `/listings/${listings[9].id}` },
  { id: "hd-3004", kind: "held_deletion", feature: "listing", title: "Listing deletion request", holdReason: "Open auction with bids", heldSince: hoursAgo(48), accountId: acc(11).id, accountName: acc(11).displayName, daysOnItem: 0, targetHref: `/listings/${listings[11].id}` },
];

export const banConfirmations: BanConfirmation[] = [
  // AP 13: unconfirmed at 72 hours — suspension auto-lifted, content still blocked, case stays at the top.
  { id: "bn-4003", accountId: acc(19).id, accountName: acc(19).displayName, itemTitle: "Stolen gift cards for sale", matchReason: "Tier-1 word match: stolen cards", suspendedAt: hoursAgo(80), deadlineAt: hoursAgo(8), autoLiftedAt: hoursAgo(8), targetHref: `/accounts/${acc(19).id}` },
  { id: "bn-4001", accountId: acc(5).id, accountName: acc(5).displayName, itemTitle: "Weapons for sale", matchReason: "Tier-1 word match: weapons", suspendedAt: hoursAgo(60), deadlineAt: hoursFromNow(12), targetHref: `/accounts/${acc(5).id}` },
  { id: "bn-4002", accountId: acc(13).id, accountName: acc(13).displayName, itemTitle: "Pharmacy without licence", matchReason: "Tier-1 regulated drugs match", suspendedAt: hoursAgo(10), deadlineAt: hoursFromNow(62), targetHref: `/accounts/${acc(13).id}` },
];

export const csamFlags: CsamFlag[] = [
  { id: "cs-0101", flaggedAt: hoursAgo(3), provider: "PhotoDNA", matchScore: 0.97, accountId: acc(21).id },
  { id: "cs-0102", flaggedAt: hoursAgo(14), provider: "PhotoDNA", matchScore: 0.88, accountId: acc(22).id },
];

export const deadLinks: DeadLinkItem[] = [
  { id: "dl-5001", feature: "offer", itemTitle: "Holiday sale: phones from $250", url: "https://shop-example.com/holiday-sale", brokenSince: daysAgo(9), unsafe: false, accountId: acc(10).id, targetHref: `/accounts/${acc(10).id}` },
  { id: "dl-5002", feature: "opportunity", itemTitle: "Franchise partner wanted in San Antonio", url: "http://free-prizes.example/claim", brokenSince: daysAgo(8), unsafe: true, accountId: acc(12).id, targetHref: `/accounts/${acc(12).id}` },
];

export const ruleHidden: RuleHiddenItem[] = [
  { id: "rh-6001", feature: "offer", itemTitle: "Replica watches half price", matchedEntry: "replica", listName: "Banned words", hiddenAt: hoursAgo(20), accountId: acc(7).id, targetHref: `/items/${items.find((i) => i.accountId === acc(7).id)?.id ?? ""}` },
  { id: "rh-6002", feature: "event", itemTitle: "Vape lounge night", matchedEntry: "vape", listName: "Regulated products", hiddenAt: hoursAgo(52), accountId: acc(15).id, targetHref: `/accounts/${acc(15).id}` },
];

export const watchList: WatchEntry[] = [
  { id: "wt-7001", pattern: "Review fraud-engine flag: 6 five-star reviews from new accounts in 2 hours", source: "RV 8.3", detectedAt: hoursAgo(5), targetLabel: listings[3].name, targetHref: `/listings/${listings[3].id}` },
  { id: "wt-7002", pattern: "Store subscription bought while purchases are blocked", source: "SP 11.5", detectedAt: hoursAgo(18), targetLabel: acc(2).displayName, targetHref: `/accounts/${acc(2).id}` },
  { id: "wt-7003", pattern: "Plan active on both stores", source: "SP 11.5", detectedAt: daysAgo(2), targetLabel: acc(14).displayName, targetHref: `/accounts/${acc(14).id}` },
  { id: "wt-7004", pattern: "Plan with more than one seat", source: "SP 11.5", detectedAt: daysAgo(4), targetLabel: acc(0).displayName, targetHref: `/accounts/${acc(0).id}` },
];

/** AP 13: the item another admin decides first. Cleared after the first attempt. */
export const raceItems = new Set(["rv-1004"]);
