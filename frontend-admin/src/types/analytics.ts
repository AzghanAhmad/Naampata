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

/** The API privacy floor (AP 12.3): a split below 5 comes back as this text, never as a number. Never cast it. */
export const FLOOR_TEXT = "fewer than 5";
export type Floored = number | typeof FLOOR_TEXT;

export interface Tile {
  label: string;
  value: Floored;
  format?: "number" | "usd" | "percent" | "private";
  hint?: string;
}

export interface SeriesPoint {
  date: string;
  /** What the chart plots. A privacy-floored day is plotted as 0 and flagged below. */
  value: number;
  /** True when the API reported "fewer than 5" for this day: the tooltip says so instead of showing 0. */
  floored?: boolean;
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
  /** NO BACKEND YET: sample data for a report the API does not serve; the screen says so. */
  demo?: boolean;
  /** A short explanation shown under the numbers (what the figures are, what the chart omits). */
  note?: string;
}

export interface DemandSupplyCell {
  searches: Floored;
  listings: number;
  /** Searches per Live listing; null when the searches are below the floor or there is no listing. */
  ratio: number | null;
  /** No search and no listing was recorded for this city and category. */
  empty?: boolean;
}

export interface DemandSupplyTable {
  generatedAt: string;
  cities: string[];
  categories: string[];
  cells: DemandSupplyCell[][];
}

/** GET /admin/dashboard: counters only, no chart data (AP 4.1). */
export interface HomeSummary {
  openReports: number;
  openAppeals: number;
  openSupportTickets: number;
  businessesPendingApproval: number;
  reviewsChecking: number;
  /** Posts (any kind) waiting for admin approval; they sit in the Review Queue. */
  pendingPosts?: number;
  /** Bans waiting for a second admin to confirm. */
  pendingBanConfirmations?: number;
  /** Open CSAM cases. null unless the caller is Super Admin or a CSAM Reviewer. */
  csamFlags?: number | null;
  /** Review queue valve: THROTTLED once the open queue reaches the limit (Threshold A rises automatically). */
  queueValve?: { state: "OPEN" | "THROTTLED"; openItems: number; limit: number };
  openAlerts: number;
  users: number;
  businesses: number;
  listings: number;
  generatedAt: string;
}
