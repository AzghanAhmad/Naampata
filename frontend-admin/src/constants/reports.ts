import type { FilterKey } from "@/types/analytics";

export interface ReportDefinition {
  slug: string;
  title: string;
  description: string;
  source: string;
  /** Filters this report can use; the rest show greyed (AP 12.10). */
  filters: FilterKey[];
  money?: boolean;
  /** Section of /analytics that already draws this report, if any. */
  analyticsSection?: string;
}

const ALL: FilterKey[] = ["country", "city", "category", "plan", "platform"];

/** AP 4.15: links to every passive report the specs define. Nothing waits on these. */
export const REPORTS: ReportDefinition[] = [
  { slug: "other-category", title: "“Other” category", description: "Listings filed under “Other”, to spot categories worth adding.", source: "BL 11.8", filters: ["country", "city"] },
  { slug: "same-name", title: "Same-name listings", description: "Listings that share a name in the same city.", source: "BL 11.8", filters: ["country", "city", "category"] },
  { slug: "typed-language", title: "Typed languages", description: "Languages businesses typed that are not on the business-language list.", source: "BL 11.8", filters: ["country"] },
  { slug: "permanently-closed", title: "Permanently closed", description: "Listings marked permanently closed.", source: "BL 11.8", filters: ["country", "city", "category"] },
  { slug: "unsorted-products", title: "Unsorted products", description: "Product names not yet sorted into a category.", source: "BL 11.8, BL 4.13.10", filters: ["country", "category"] },
  { slug: "new-product-names", title: "New product names", description: "Product names that became suggestions.", source: "BL 11.8, BL 4.13.8", filters: ["country", "category"] },
  { slug: "duplicate-signals", title: "Duplicate signals", description: "Listings that look like the same shop.", source: "Rulebook 10.8", filters: ["country", "city", "category"], analyticsSection: "duplicates" },
  { slug: "store-reversals", title: "Store reversals", description: "Refunds and chargebacks reported by the stores.", source: "Rulebook 2.6.5", filters: ["country", "plan", "platform"], money: true, analyticsSection: "store-reversals" },
  { slug: "supply-gaps", title: "Supply gaps", description: "What people search for and cannot find.", source: "S 12.3", filters: ["country", "city", "category"], analyticsSection: "supply-gaps" },
  { slug: "search-analytics", title: "Search analytics", description: "Search volume, words and no-result rate.", source: "S 12.1", filters: ["country", "city", "category", "platform"], analyticsSection: "search" },
  { slug: "demand-vs-supply", title: "Demand vs supply", description: "Searches per Live listing by city and category.", source: "AP 12.8", filters: ["country", "city", "category"], analyticsSection: "demand-supply" },
  { slug: "provider-health", title: "Provider health", description: "Image scan, email, maps and messaging providers.", source: "Rulebook 9.6.1", filters: [], analyticsSection: "provider-health" },
  { slug: "cost-monitors", title: "Cost monitors", description: "Image-scan and code-sending spend.", source: "Rulebook 9.6.1", filters: [], money: true, analyticsSection: "image-scan-cost" },
  { slug: "top-and-bottom", title: "Top and bottom", description: "Most views, contacts and best rate; seen but never contacted.", source: "AP 12.9", filters: ALL, analyticsSection: "business-reports" },
  { slug: "survival", title: "Survival", description: "Share of listings still Live 30, 90 and 180 days after first going Live.", source: "AP 12.9", filters: ["country", "city", "category", "plan"], analyticsSection: "business-reports" },
  { slug: "feature-use", title: "Feature use", description: "Accounts with Live items per feature, Free and Paid.", source: "AP 12.9", filters: ["country", "plan", "platform"], analyticsSection: "business-reports" },
  { slug: "owner-activity", title: "Owner activity", description: "Listings whose owner has not signed in for 30, 90, 180 days.", source: "AP 12.9", filters: ["country", "city", "category"], analyticsSection: "business-reports" },
  { slug: "marketing-email", title: "Marketing email report", description: "Totals only: opt-ins, delivery, spam reports, unsubscribes. No opens.", source: "AP 12.13", filters: ["country", "platform"], analyticsSection: "marketing-email" },
  { slug: "over-limit-ips", title: "Over-limit IPs", description: "IP addresses over the per-IP count today.", source: "Rulebook 7.6.4", filters: ["country"] },
];

export function findReport(slug: string) {
  return REPORTS.find((r) => r.slug === slug);
}
