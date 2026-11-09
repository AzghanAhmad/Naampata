import type { MarketingStatus, NewsEmail } from "@/types/marketing";
import { daysAgo } from "./helpers";

export const newsEmails: NewsEmail[] = [
  // Mid-send in the demo: pausing marketing email stops it (AP 5.6) and it shows how many it reached.
  { id: "ne-4", subject: "Spring markets near you", body: "# Spring markets\n\nSee what is on this weekend: https://naampata.com/events", audience: { kind: "countries", countries: ["US"] }, state: "Sending", sender: "Emily Carter", createdAt: daysAgo(0.2), updatedAt: daysAgo(0.2), testedAt: daysAgo(0.2), sentAt: daysAgo(0.1), reached: 6120 },
  { id: "ne-3", subject: "Holiday deals on NAAMPATA", body: "# Holiday deals\n\nFind holiday deals near you: https://naampata.com/holidays\n\n## Gift ideas\n\nBrowse local gift shops: https://naampata.com/gifts", audience: { kind: "all", countries: [] }, state: "Sent", sender: "Emily Carter", createdAt: daysAgo(3), updatedAt: daysAgo(3), testedAt: daysAgo(3), sentAt: daysAgo(2), reached: 18240 },
  { id: "ne-2", subject: "New: Auctions for businesses", body: "Run an auction from your listing. https://naampata.com/auctions", audience: { kind: "owners", countries: [] }, state: "Stopped", sender: "Sarah Johnson", createdAt: daysAgo(30), updatedAt: daysAgo(30), testedAt: daysAgo(30), sentAt: daysAgo(29), reached: 2310 },
  { id: "ne-1", subject: "NAAMPATA is live in Toronto", body: "Discover local businesses in Toronto. https://naampata.com/toronto", audience: { kind: "countries", countries: ["CA"] }, state: "Sent", sender: "Emily Carter", createdAt: daysAgo(80), updatedAt: daysAgo(80), testedAt: daysAgo(80), sentAt: daysAgo(79), reached: 3120 },
];

export const marketingStatus: MarketingStatus = {
  state: "On",
  pausedBy: null,
  pausedAt: null,
  pausedByBrake: false,
  comebackTemplate: "Hi {name}, there is new activity near you on NAAMPATA.",
};

/** Opted-in accounts per audience, for the reach estimate before the second confirmation. */
export const OPTED_IN = { total: 18240, owners: 4120, byCountry: { US: 14100, CA: 3120, GB: 1020, AU: 0 } as Record<string, number> };
