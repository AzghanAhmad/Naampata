import { useMocks } from "@/config/env";
import { api } from "@/lib/api-client";
import { FLOOR_TEXT } from "@/types/analytics";
import type {
  AnalyticsFilters,
  AnalyticsSection,
  AnalyticsSectionId,
  AnalyticsWindow,
  DemandSupplyCell,
  DemandSupplyTable,
  Floored,
  HomeSummary,
  SeriesPoint,
  TableBlock,
  Tile,
} from "@/types/analytics";
import { buildSection } from "./mock/analytics";

/* ------------------------------------------------------------------------------------------------
 * Wire shapes (backend/src/analytics/analytics.service.ts). Any count that is a split comes back
 * as the TEXT "fewer than 5" below the privacy floor, also inside daily points: it is never cast to a number.
 * ---------------------------------------------------------------------------------------------- */

type RawFloored = number | string;

interface Metric {
  total: number;
  previous: number | null;
  delta: number | null;
  deltaPercent: number | null;
}

interface OverviewResponse {
  window: AnalyticsWindow;
  from: string | null;
  to: string;
  metrics: Record<"users" | "businesses" | "listings" | "searches" | "views" | "reviews" | "reports", Metric>;
}

type TimeseriesMetric = "users" | "businesses" | "listings" | "searches" | "businessViews" | "listingViews" | "reviews" | "reports";

interface TimeseriesResponse {
  metric: TimeseriesMetric;
  window: AnalyticsWindow;
  total: number;
  points: { date: string; count: RawFloored }[];
}

interface SearchTermsResponse {
  window: AnalyticsWindow;
  items: { query: string | null; searches: RawFloored }[];
}

interface DemandSupplyResponse {
  window: AnalyticsWindow;
  items: {
    countryCode: string | null;
    cityName: string;
    categoryId: string | null;
    categoryName: string | null;
    searches: RawFloored;
    liveBusinesses: number;
    searchesPerBusiness: number | null;
  }[];
}

/** Only the exact floor text is accepted as text; anything else non-numeric is treated as 0 rather than guessed. */
function toFloored(v: RawFloored): Floored {
  if (typeof v === "number") return v;
  return v === FLOOR_TEXT ? FLOOR_TEXT : 0;
}

function toPoints(raw: TimeseriesResponse["points"]): SeriesPoint[] {
  return raw.map((p) => {
    const v = toFloored(p.count);
    return typeof v === "number" ? { date: p.date, value: v } : { date: p.date, value: 0, floored: true };
  });
}

const FLOOR_NOTE = "Days with fewer than 5 are drawn as 0 on the chart; hover a day to see the real wording.";
const PERIOD_NOTE = "Totals are exact. The change compares with the period of the same length just before it.";

function changeHint(m: Metric): string | undefined {
  if (m.previous === null || m.delta === null) return undefined;
  const sign = m.delta > 0 ? "+" : "";
  const pct = m.deltaPercent === null ? "" : ` (${sign}${m.deltaPercent}%)`;
  return `${sign}${m.delta} vs the period before${pct}`;
}

function tile(label: string, m: Metric): Tile {
  return { label, value: m.total, hint: changeHint(m) };
}

const overview = (window: AnalyticsWindow) => api.get<OverviewResponse>("/admin/analytics/overview", { query: { window } });
const timeseries = (metric: TimeseriesMetric, window: AnalyticsWindow) => api.get<TimeseriesResponse>("/admin/analytics/timeseries", { query: { metric, window } });

function termsTable(title: string, res: SearchTermsResponse): TableBlock {
  return {
    title,
    columns: ["Search words", "Searches"],
    rows: res.items.map((i) => [i.query ?? "(empty)", toFloored(i.searches)]),
    // Floored values are text already; numeric ones above the floor print as exact counts.
  };
}

/** Sections the API serves. Everything else is sample data and says so (NO BACKEND YET). */
async function liveSection(id: AnalyticsSectionId, window: AnalyticsWindow): Promise<AnalyticsSection | null> {
  const generatedAt = new Date().toISOString();
  switch (id) {
    case "user-growth": {
      const [o, ts] = await Promise.all([overview(window), timeseries("users", window)]);
      return { id, generatedAt, tiles: [tile("New accounts", o.metrics.users)], series: { title: "New accounts per day", points: toPoints(ts.points) }, note: `${PERIOD_NOTE} ${FLOOR_NOTE}` };
    }
    case "business-growth": {
      const [o, ts] = await Promise.all([overview(window), timeseries("businesses", window)]);
      return {
        id,
        generatedAt,
        tiles: [tile("New businesses", o.metrics.businesses), tile("New listings", o.metrics.listings)],
        series: { title: "New businesses per day", points: toPoints(ts.points) },
        note: `${PERIOD_NOTE} ${FLOOR_NOTE}`,
      };
    }
    case "search": {
      const [o, ts, top] = await Promise.all([overview(window), timeseries("searches", window), api.get<SearchTermsResponse>("/admin/analytics/top-searches", { query: { window } })]);
      return {
        id,
        generatedAt,
        tiles: [tile("Searches", o.metrics.searches)],
        series: { title: "Searches per day", points: toPoints(ts.points) },
        tables: [termsTable("Top search words", top)],
        note: `${PERIOD_NOTE} ${FLOOR_NOTE}`,
      };
    }
    case "supply-gaps": {
      const zero = await api.get<SearchTermsResponse>("/admin/analytics/zero-result-searches", { query: { window } });
      return { id, generatedAt, tiles: [], tables: [termsTable("Searches with no result", zero)], note: "Counts below 5 show as “Fewer than 5”." };
    }
    case "reviews": {
      const [o, ts] = await Promise.all([overview(window), timeseries("reviews", window)]);
      return { id, generatedAt, tiles: [tile("New reviews", o.metrics.reviews), tile("New reports", o.metrics.reports)], series: { title: "Reviews per day", points: toPoints(ts.points) }, note: `${PERIOD_NOTE} ${FLOOR_NOTE}` };
    }
    default:
      return null;
  }
}

function toDemandSupply(res: DemandSupplyResponse): DemandSupplyTable {
  const cityKey = (i: DemandSupplyResponse["items"][number]) => i.cityName;
  const catKey = (i: DemandSupplyResponse["items"][number]) => i.categoryName ?? "Uncategorised";
  const cities = [...new Set(res.items.map(cityKey))];
  const categories = [...new Set(res.items.map(catKey))];
  const empty: DemandSupplyCell = { searches: 0, listings: 0, ratio: null, empty: true };
  const cells = cities.map((city) =>
    categories.map((cat): DemandSupplyCell => {
      const hit = res.items.find((i) => cityKey(i) === city && catKey(i) === cat);
      return hit ? { searches: toFloored(hit.searches), listings: hit.liveBusinesses, ratio: hit.searchesPerBusiness } : empty;
    }),
  );
  return { generatedAt: new Date().toISOString(), cities, categories, cells };
}

/** Reports the API computes from the platform tables (GET /admin/analytics/sections/:id). */
const SERVER_SECTIONS: AnalyticsSectionId[] = ["queue-health", "fraud", "duplicates", "offers", "events", "opportunities", "requests", "chat", "deletions", "marketing-email", "business-reports", "plan-money"];

export const analyticsService = {
  /** Home counters: GET /admin/dashboard. */
  async home(): Promise<HomeSummary> {
    return api.get<HomeSummary>("/admin/dashboard");
  },

  async section(id: AnalyticsSectionId, filters: AnalyticsFilters): Promise<AnalyticsSection> {
    const live = await liveSection(id, filters.window);
    if (live) return live;
    // NO BACKEND YET: revenue, queue health, fraud, duplicates, store reversals, provider health, image-scan cost,
    // business reports, marketing email, offers, events, opportunities, requests, chat, plan money, deletions and
    // maps have no analytics endpoint. The screen shows sample data and says so.
    if (!useMocks) {
      if (SERVER_SECTIONS.includes(id)) return api.get<AnalyticsSection>(`/admin/analytics/sections/${id}`, { query: { window: filters.window } });
      return { id, generatedAt: new Date().toISOString(), tiles: [], note: "This report has no data source yet, so nothing is shown. No sample numbers are used." };
    }
    return { ...buildSection(id, filters), demo: true };
  },

  async demandSupply(filters: AnalyticsFilters): Promise<DemandSupplyTable> {
    return toDemandSupply(await api.get<DemandSupplyResponse>("/admin/analytics/demand-supply", { query: { window: filters.window } }));
  },

  /**
   * AP 12.11: the CSV is built in the browser from numbers already on screen. The API has no download log or
   * hourly limit for it (NO BACKEND YET), so nothing is asked of the server.
   */
  async requestDownload(): Promise<void> {
    return undefined;
  },
};
