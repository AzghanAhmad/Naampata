import type { AnalyticsFilters, AnalyticsSection, AnalyticsSectionId, DemandSupplyTable, SeriesPoint } from "@/types/analytics";
import { BUSINESS_CATEGORIES } from "@/constants/geo";
import { hoursAgo, int, seeded } from "./helpers";

const WINDOW_DAYS: Record<AnalyticsFilters["window"], number> = { today: 1, "7d": 7, "30d": 30, "12m": 365, all: 540 };

function hash(s: string): number {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100000;
  return h + 1;
}

function series(seed: number, days: number, base: number, spread: number): SeriesPoint[] {
  const rand = seeded(seed);
  const n = Math.min(days, 60);
  const step = Math.max(1, Math.round(days / n));
  return Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.now() - (n - 1 - i) * step * 86_400_000).toISOString().slice(0, 10),
    value: Math.max(0, Math.round(base + (rand() - 0.4) * spread + i * (spread / 30))),
  }));
}

export function buildSection(id: AnalyticsSectionId, filters: AnalyticsFilters): AnalyticsSection {
  const seed = hash(`${id}-${JSON.stringify(filters)}`);
  const rand = seeded(seed);
  const days = WINDOW_DAYS[filters.window];
  const scale = Math.max(1, Math.round(days / 7));
  const generatedAt = hoursAgo(int(rand, 1, 8));

  switch (id) {
    case "revenue":
      return {
        id, generatedAt,
        tiles: [
          { label: "Revenue", value: 1200 * scale + int(rand, 0, 900), format: "usd" },
          { label: "Paid monthly accounts", value: 340 + int(rand, 0, 90) },
          { label: "Paid yearly accounts", value: 120 + int(rand, 0, 40) },
          { label: "Free accounts", value: 9200 + int(rand, 0, 900) },
        ],
        series: { title: "Revenue per day (USD)", points: series(seed, days, 180, 80) },
      };
    case "user-growth":
      return {
        id, generatedAt,
        tiles: [
          { label: "New accounts", value: 210 * scale + int(rand, 0, 100) },
          { label: "Total accounts", value: 48210 },
          { label: "Deleted accounts", value: 12 * scale },
        ],
        series: { title: "New accounts per day", points: series(seed, days, 200, 90) },
      };
    case "business-growth":
      return {
        id, generatedAt,
        tiles: [
          { label: "New listings", value: 40 * scale + int(rand, 0, 30) },
          { label: "Live listings", value: 6120 },
          { label: "Dormant listings", value: 410 },
        ],
        series: { title: "New listings per day", points: series(seed, days, 38, 20) },
        bars: { title: "New listings by category", points: BUSINESS_CATEGORIES.map((c) => ({ label: c, value: int(rand, 0, 60) * scale })) },
      };
    case "queue-health":
      return {
        id, generatedAt,
        tiles: [
          { label: "Open review items", value: 34 },
          { label: "Median decision time (hours)", value: 9 },
          { label: "Appeals past 7-day target", value: 1 },
          { label: "Valve raised (times)", value: int(rand, 0, 3) },
        ],
        series: { title: "Items entering the review queue per day", points: series(seed, days, 25, 15) },
      };
    case "fraud":
      return {
        id, generatedAt,
        tiles: [
          { label: "Review fraud flags", value: int(rand, 2, 20) },
          { label: "IPs over per-IP count today", value: int(rand, 0, 6) },
          { label: "Threshold A auto-reversals", value: int(rand, 0, 4) },
        ],
        tables: [{ title: "Fraud flags by city", columns: ["City", "Flags"], rows: [["Austin", int(rand, 0, 12)], ["Chicago", int(rand, 0, 12)], ["Toronto", int(rand, 0, 6)], ["San Antonio", int(rand, 0, 4)]], privateColumns: [1] }],
      };
    case "duplicates":
      return {
        id, generatedAt,
        tiles: [
          { label: "New listings matching another account", value: int(rand, 1, 15) },
          { label: "Recreated from deleted fingerprint", value: int(rand, 0, 5) },
          { label: "Same pin, similar name", value: int(rand, 0, 8) },
        ],
        tables: [{ title: "Duplicate signals by category", columns: ["Category", "Signals"], rows: BUSINESS_CATEGORIES.slice(0, 5).map((c) => [c, int(rand, 0, 9)]), privateColumns: [1] }],
      };
    case "store-reversals":
      return {
        id, generatedAt,
        tiles: [
          { label: "Reversals", value: int(rand, 3, 30) },
          { label: "Reversed amount", value: int(rand, 80, 900), format: "usd" },
          { label: "Accounts purchase-blocked", value: int(rand, 0, 6) },
        ],
        series: { title: "Reversals per day", points: series(seed, days, 2, 3) },
      };
    case "supply-gaps":
      return {
        id, generatedAt,
        tiles: [{ label: "Searches with no result", value: 800 * scale }],
        tables: [{ title: "Most-searched with no Live listing", columns: ["Search words", "City", "Searches"], rows: [["vegan bakery", "Manchester", int(rand, 2, 90)], ["laptop repair", "San Antonio", int(rand, 2, 90)], ["tailor", "Toronto", int(rand, 2, 90)], ["vet clinic", "Boston", int(rand, 0, 9)]], privateColumns: [2] }],
      };
    case "search":
      return {
        id, generatedAt,
        tiles: [
          { label: "Searches", value: 9000 * scale },
          { label: "Searches with a contact after", value: 1200 * scale },
          { label: "No-result rate", value: 6.4, format: "percent" },
        ],
        series: { title: "Searches per day", points: series(seed, days, 9000, 3000) },
        tables: [{ title: "Top search words", columns: ["Words", "Searches"], rows: [["pizza", 4200], ["mobile repair", 2900], ["bakery", 2500], ["tailor", 1800], ["pharmacy", 1300]], privateColumns: [1] }],
      };
    case "provider-health":
      return {
        id, generatedAt,
        tiles: [
          { label: "Image scan uptime", value: 99.7, format: "percent" },
          { label: "Email delivery rate", value: 98.9, format: "percent" },
          { label: "Maps errors", value: int(rand, 0, 40) },
          { label: "SMS/WhatsApp errors", value: int(rand, 0, 30) },
        ],
        series: { title: "Provider errors per day", points: series(seed, days, 6, 8) },
      };
    case "image-scan-cost":
      return {
        id, generatedAt,
        tiles: [
          { label: "Spend this month", value: 82, format: "usd", hint: "80% of IMAGE_SCAN_ALERT_USD ($100)" },
          { label: "Images scanned", value: 41000 },
        ],
        series: { title: "Spend per day (USD)", points: series(seed, days, 3, 2) },
      };
    case "offers":
    case "events":
    case "opportunities": {
      const noun = id === "offers" ? "Offers" : id === "events" ? "Events" : "Opportunities";
      return {
        id, generatedAt,
        tiles: [
          { label: `${noun} live`, value: 410 + int(rand, 0, 60) },
          { label: "Impressions", value: 52000 * scale, hint: "Admin only; never shown to a business" },
          { label: "Report rate", value: 0.8, format: "percent" },
          { label: "Recommended-sort use", value: 31, format: "percent" },
        ],
        series: { title: `${noun} created per day`, points: series(seed, days, 24, 12) },
        tables: [
          { title: "Created / live / ended / removed per day (latest)", columns: ["Day", "Created", "Live", "Ended or cancelled", "Removed"], rows: [["Yesterday", 26, 410, 19, 1], ["2 days ago", 22, 403, 24, 0]], privateColumns: [1, 2, 3, 4] },
          { title: id === "opportunities" ? "Posts and report rate per type" : "Category use", columns: ["Group", "Count", "Report rate"], rows: [["Food", int(rand, 20, 90), "0.7%"], ["Retail", int(rand, 20, 90), "1.1%"], ["Services", int(rand, 2, 9), "0.4%"]], privateColumns: [1] },
          ...(id === "events" ? [{ title: "Free vs Paid entry and reminders", columns: ["Measure", "Value"], rows: [["Free entry share", "64%"], ["Reminders sent", 3120], ["Reminders dropped", 41]] }] : []),
          ...(id === "opportunities" ? [{ title: "Filter use per type", columns: ["Type", "Searches using a filter"], rows: [["Franchise", 310], ["Investor wanted", 220]], privateColumns: [1] }] : []),
        ],
      };
    }
    case "reviews":
      return {
        id, generatedAt,
        tiles: [
          { label: "Removal rate (rolling 30 days)", value: 2.1, format: "percent" },
          { label: "False-report rate on reviews", value: 38, format: "percent" },
          { label: "Oldest item in queue (hours)", value: 41 },
        ],
        series: { title: "Reviews per day", points: series(seed, days, 160, 60) },
        tables: [{ title: "Flag rate per fraud signal (RV 8.3)", columns: ["Signal", "Flags"], rows: [["SPIKE_REVIEWS_24H", int(rand, 0, 30)], ["REVIEWS_SAME_IP_PER_LISTING", int(rand, 0, 30)], ["COMPETITOR_ATTACK_MAX_STARS", int(rand, 0, 30)], ["HELPFUL_STUFFING_VOTES", int(rand, 0, 30)]], privateColumns: [1] }],
      };
    case "requests":
      return {
        id, generatedAt,
        tiles: [
          { label: "Requests posted", value: 1800 * scale },
          { label: "Deliveries per Request p50", value: 120 },
          { label: "Deliveries per Request p95", value: 410, hint: "Alert at 80% of REQUEST_DELIVERY_CAP" },
          { label: "Match rate", value: 91, format: "percent" },
          { label: "Median time to first response (min)", value: 42 },
          { label: "Closed-as-Solved rate", value: 47, format: "percent" },
          { label: "Reposts", value: 160 },
        ],
        series: { title: "Requests posted per day", points: series(seed, days, 260, 90) },
        tables: [
          { title: "Gate block rate by reason", columns: ["Reason", "Blocked"], rows: [["Identical text", int(rand, 5, 90)], ["Blocked words", int(rand, 5, 90)], ["Daily cap", int(rand, 5, 90)]], privateColumns: [1] },
          { title: "Categories and cities with Requests but no matching listing", columns: ["Category", "City", "Requests"], rows: [["Catering", "Boston", 14], ["Notary", "Denver", 6]], privateColumns: [2] },
          { title: "Upgrades after a lead (within REQUEST_UPGRADE_WINDOW_DAYS)", columns: ["Free listings that upgraded"], rows: [[int(rand, 3, 40)]], privateColumns: [0] },
        ],
      };
    case "chat":
      return {
        id, generatedAt,
        tiles: [
          { label: "Chats started", value: 5200 * scale },
          { label: "Messages", value: 41000 * scale },
          { label: "Reports per 1,000 chats", value: 1.9 },
          { label: "Median moderation time (hours)", value: 14 },
          { label: "Platform response-time median (min)", value: 38 },
          { label: "Accounts hitting the new-chat cap", value: int(rand, 0, 25), format: "private" },
        ],
        series: { title: "Chats per day", points: series(seed, days, 740, 200) },
        tables: [
          { title: "Messages rejected", columns: ["Check", "Rejected"], rows: [["Word list", int(rand, 10, 90)], ["Link check", int(rand, 10, 90)], ["Image scan", int(rand, 10, 90)]], privateColumns: [1] },
          { title: "Moderator actions by type", columns: ["Action", "Count"], rows: [["Dismiss", int(rand, 5, 60)], ["Record violation", int(rand, 5, 30)], ["Escalate to CSAM Reviewer", int(rand, 0, 4)]], privateColumns: [1] },
        ],
      };
    case "plan-money":
      return {
        id, generatedAt,
        tiles: [
          { label: "Active plans (Active or Grace)", value: 460 },
          { label: "Gross recurring plan value (monthly equivalent)", value: 4180, format: "usd", hint: "Product metric, not cash received (SP 12.3)" },
          { label: "Renewal rate", value: 88, format: "percent" },
          { label: "Churn rate", value: 3.4, format: "percent" },
          { label: "Grace recovery rate", value: 61, format: "percent" },
          { label: "Reversal rate (plans)", value: 1.2, format: "percent" },
          { label: "Paid-plan penetration", value: 7.5, format: "percent" },
          { label: "Day-pack value (days sold x day price)", value: 940 * scale, format: "usd" },
          { label: "Day-pack reversal rate", value: 0.9, format: "percent" },
        ],
        series: { title: "New, switched and lapsed plans per day (new)", points: series(seed, days, 9, 5) },
        tables: [
          { title: "Pakistan vs global split by storefront", columns: ["Storefront", "Plans", "Plan value (USD)"], rows: [["Pakistan", 90, 380], ["Global", 370, 3800]], privateColumns: [1] },
          { title: "Day packs sold per day, by feature and store", columns: ["Feature", "Apple", "Google"], rows: [["Offers", 54, 61], ["Events", 22, 18], ["Auctions", 9, 7]], privateColumns: [1, 2] },
        ],
      };
    case "deletions":
      return {
        id, generatedAt,
        tiles: [
          { label: "Listing deletes this week", value: 38 },
          { label: "Account deletes this week", value: 21 },
          { label: "Held deletions", value: 4 },
          { label: "Longest hold (days)", value: 6 },
          { label: "Purges per day", value: 14 },
        ],
        series: { title: "Purges per day", points: series(seed, days, 14, 6) },
      };
    case "maps":
      return {
        id, generatedAt,
        tiles: [
          { label: "Map load failure rate, web", value: 0.6, format: "percent" },
          { label: "Map load failure rate, mobile app", value: 0.9, format: "percent" },
          { label: "Results maps that hit the 60-marker cap", value: 230 * scale },
          { label: "Web pin screen opens this month (free tier 10,000)", value: 7400, hint: "No viewer location is ever recorded (ML 12.4)" },
        ],
      };
    case "marketing-email":
      return {
        id, generatedAt,
        tiles: [
          { label: "Accounts at yes", value: 18240 },
          { label: "Changed to yes", value: 120 * scale },
          { label: "Changed to no", value: 40 * scale },
          { label: "7-day spam-report rate", value: 0.04, format: "percent", hint: "Pause at MARKETING_COMPLAINT_PAUSE_PERCENT = 0.1%" },
          { label: "Came back within 7 days of a come-back email", value: 310 },
        ],
        tables: [
          {
            title: "Per email sent (opens are not counted — AP 12.13)",
            columns: ["Email", "Sent", "Delivered", "Bounced", "Spam reports", "Unsubscribes"],
            rows: [
              ["Holiday deals on NAAMPATA", 18240, 18011, 229, 6, 41],
              ["Come-back email (yesterday)", 430, 425, 5, 0, 3],
              ["NAAMPATA is live in Toronto", 3120, 3090, 30, 1, 9],
            ],
          },
        ],
      };
    case "business-reports":
      // Demonstrates AP 13 "A nightly report fails": last good version from yesterday's batch.
      return {
        id,
        generatedAt: hoursAgo(31),
        stale: { failedAt: hoursAgo(7) },
        tiles: [],
        tables: [
          { title: "Top and bottom — most views", columns: ["Listing", "City", "Category", "Views"], rows: [["Royal Bakers", "Austin", "Bakeries", 4210], ["Oak Street Pharmacy", "Chicago", "Pharmacies", 3100], ["Summit Electronics", "Toronto", "Electronics", 2890]] },
          { title: "Seen but never contacted (≥ NO_CONTACT_VIEW_MIN views, 0 contacts, 30 days)", columns: ["Listing", "City", "Views"], rows: [["Hilltop Fabrics", "Dallas", 240], ["Maple Kitchen", "San Antonio", 132]] },
          { title: "Survival by month first Live", columns: ["Month", "Live at 30 days", "Live at 90 days", "Live at 180 days"], rows: [["2026-03", "94%", "88%", "81%"], ["2026-04", "92%", "85%", "—"], ["2026-05", "95%", "—", "—"]] },
          { title: "Feature use", columns: ["Feature", "Free accounts", "Paid accounts", "First feature for new Paid"], rows: [["Offers", "22%", "71%", "54%"], ["Events", "6%", "28%", "18%"], ["Auctions", "2%", "11%", "9%"], ["Opportunities", "4%", "19%", "19%"]] },
          { title: "Owner activity — not signed in", columns: ["City", "Category", "30 days", "90 days", "180 days"], rows: [["Austin", "Restaurants", 41, 12, 3], ["Chicago", "Clothing", 33, 9, 2], ["Toronto", "Salons", 4, 1, 0]], privateColumns: [2, 3, 4] },
        ],
      };
    case "demand-supply":
      return { id, generatedAt, tiles: [] };
  }
}

export function buildDemandSupply(filters: AnalyticsFilters): DemandSupplyTable {
  const rand = seeded(hash(`ds-${JSON.stringify(filters)}`));
  const cities = filters.city ? [filters.city] : ["Austin", "Chicago", "Denver", "San Antonio", "Boston", "Toronto", "Manchester"];
  const categories = filters.category ? [filters.category] : BUSINESS_CATEGORIES.slice(0, 6);
  // A narrow filter (one city or one category, plus a platform) leaves every search count under 5 — AP 13.
  const narrow = Boolean((filters.city || filters.category) && filters.platform);
  return {
    generatedAt: hoursAgo(5),
    cities,
    categories: [...categories],
    cells: cities.map(() => categories.map(() => ({ searches: narrow ? int(rand, 0, 4) : int(rand, 0, 400), listings: rand() > 0.15 ? int(rand, 1, 60) : 0 }))),
  };
}
