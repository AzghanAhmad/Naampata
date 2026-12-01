import type { OfferRow } from "@/types/offer";

/* ADMIN_LIVE_TRIM: demo mode only. With the real API the Offers table shows the API's offers, never these rows. */
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
export const mockOffers: OfferRow[] = [
  { id: "offer-demo-1", title: "Two courses for the price of one", status: "PENDING", businessId: "b1", businessName: "Demo Bistro", scope: "Local · Austin", startsAt: day(-1), endsAt: day(-14), createdAt: day(1), daysBought: 0, daysUsed: 0 },
  { id: "offer-demo-2", title: "Free delivery across the country", status: "LIVE", businessId: "b2", businessName: "Demo Furniture", scope: "National · Kenya", startsAt: day(3), endsAt: day(-30), createdAt: day(4), daysBought: 14, daysUsed: 3 },
  { id: "offer-demo-3", title: "Worldwide shipping week", status: "REMOVED", businessId: "b3", businessName: "Demo Crafts", scope: "International · Worldwide", createdAt: day(9), daysBought: 7, daysUsed: 2, reason: "Spam" },
];
