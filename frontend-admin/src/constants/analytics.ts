import type { AnalyticsSectionId, FilterKey } from "@/types/analytics";

export interface SectionDefinition {
  id: AnalyticsSectionId;
  label: string;
  description: string;
  /** Money reports are Super Admin only; others see a locked tile and nothing is loaded (AP 12.1.1). */
  money?: boolean;
  filters: FilterKey[];
}

/** AP 12.1: exactly what Rulebook 9.6.1 lists. */
export const ANALYTICS_SECTIONS: SectionDefinition[] = [
  { id: "revenue", label: "Revenue", description: "Revenue and plan spread (SP 12.2).", money: true, filters: ["country", "plan", "platform"] },
  { id: "user-growth", label: "User growth", description: "New and total accounts.", filters: ["country", "city", "platform"] },
  { id: "business-growth", label: "Business growth", description: "New, Live and Dormant listings.", filters: ["country", "city", "category", "plan"] },
  { id: "queue-health", label: "Queue health", description: "Queue size, decision time and the valve state.", filters: ["country"] },
  { id: "fraud", label: "Fraud signals", description: "Review fraud flags, per-IP counts, Threshold A reversals.", filters: ["country", "city"] },
  { id: "duplicates", label: "Duplicate signals", description: "Listings that look like the same shop.", filters: ["country", "city", "category"] },
  { id: "store-reversals", label: "Store reversals", description: "Refunds and chargebacks from the stores.", money: true, filters: ["country", "plan", "platform"] },
  { id: "supply-gaps", label: "Supply gaps", description: "Searches with no Live listing.", filters: ["country", "city", "category"] },
  { id: "search", label: "Search analytics", description: "Search volume, words and no-result rate.", filters: ["country", "city", "category", "platform"] },
  { id: "demand-supply", label: "Demand vs supply", description: "Searches per Live listing, city × category (AP 12.8). Nightly batch.", filters: ["country", "city", "category"] },
  { id: "provider-health", label: "Provider health", description: "Image scan, email, maps and messaging providers.", filters: [] },
  { id: "image-scan-cost", label: "Image scan cost", description: "Spend against IMAGE_SCAN_ALERT_USD.", money: true, filters: [] },
  { id: "business-reports", label: "Business reports", description: "Top and bottom, Survival, Feature use, Owner activity (AP 12.9). Nightly batch.", filters: ["country", "city", "category", "plan"] },
  { id: "offers", label: "Offers", description: "Impressions, created/live/cancelled/removed, categories, report rate, Recommended-sort use (OF 12.3).", filters: ["country", "city", "category"] },
  { id: "events", label: "Events", description: "Impressions, per-day states, Free vs Paid entry, reminders sent and dropped (EV 12.3).", filters: ["country", "city", "category"] },
  { id: "opportunities", label: "Opportunities", description: "Posts per type, report rate per type, filter use (BO 12.3).", filters: ["country", "city"] },
  { id: "reviews", label: "Reviews", description: "Reviews per day, removal rate, flag rate per signal, false-report rate, queue age (RV 12).", filters: ["country", "city"] },
  { id: "requests", label: "Requests", description: "Posted, deliveries p50/p95, match and response rate, gate blocks, upgrades (RQ 12.3).", filters: ["country", "city", "category"] },
  { id: "chat", label: "Chat", description: "Chats, rejects, reports per 1,000 chats, moderation times (CH 12.3).", filters: ["country", "platform"] },
  { id: "plan-money", label: "Plan money", description: "Active plans, churn, renewal, reversals, day packs. USD, a product metric, not cash (SP 12.2).", money: true, filters: ["country", "plan", "platform"] },
  { id: "deletions", label: "Deletions", description: "Deletes per week, held deletions and how long, purges per day (DL 12.2). Counts only.", filters: [] },
  { id: "maps", label: "Maps", description: "Map load failures, 60-marker cap hits, web pin opens against 10,000 (ML 12.3).", money: true, filters: [] },
  { id: "marketing-email", label: "Marketing email", description: "Totals only. Opens are never counted (AP 12.13).", filters: ["country", "platform"] },
];
