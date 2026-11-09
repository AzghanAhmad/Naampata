export type AnalyticsWindow = "today" | "7d" | "30d" | "12m" | "all";

export type AnalyticsSectionId =
  | "revenue"
  | "user-growth"
  | "business-growth"
  | "queue-health"
  | "fraud"
  | "duplicates"
  | "store-reversals"
  | "supply-gaps"
  | "search"
  | "demand-supply"
  | "provider-health"
  | "image-scan-cost"
  | "business-reports"
  | "marketing-email"
  | "offers"
  | "events"
  | "opportunities"
  | "reviews"
  | "requests"
  | "chat"
  | "plan-money"
  | "deletions"
  | "maps";

export type PlanFilter = "Free" | "Paid monthly" | "Paid yearly";
export type PlatformFilter = "app" | "web app" | "website";

export interface AnalyticsFilters {
  country?: string;
  city?: string;
  category?: string;
  plan?: PlanFilter;
  platform?: PlatformFilter;
  window: AnalyticsWindow;
}

export type FilterKey = "country" | "city" | "category" | "plan" | "platform";

export interface Tile {
  label: string;
  value: number;
  format?: "number" | "usd" | "percent" | "private";
  hint?: string;
}

export interface SeriesPoint {
  date: string;
  value: number;
}

export interface TableBlock {
  title: string;
  columns: string[];
  rows: (string | number)[][];
  /** Column indexes that hold split counts and must obey the privacy floor (AP 12.3). */
  privateColumns?: number[];
}

export interface AnalyticsSection {
  id: AnalyticsSectionId;
  generatedAt: string;
  tiles: Tile[];
  series?: { title: string; points: SeriesPoint[] };
  bars?: { title: string; points: { label: string; value: number }[] };
  tables?: TableBlock[];
  /** AP 13: the last nightly run failed; the screen shows this, the last good version, with its date. */
  stale?: { failedAt: string };
}

export interface DemandSupplyCell {
  searches: number;
  listings: number;
}

export interface DemandSupplyTable {
  generatedAt: string;
  cities: string[];
  categories: string[];
  cells: DemandSupplyCell[][];
}

export interface HomeSummary {
  openReview: number;
  openAppeals: number;
  pendingBans: number;
  csamFlags: number;
  openTickets: number;
  valve: { raised: boolean; raisedAt: string | null; queueSize: number; lastRaisedAt: string | null };
}
