import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AnalyticsFilters, AnalyticsSection, AnalyticsSectionId, DemandSupplyTable, HomeSummary } from "@/types/analytics";
import { delay, fail } from "./mock/delay";
import { buildDemandSupply, buildSection } from "./mock/analytics";
import { banConfirmations, appeals, csamFlags, reviewQueue } from "./mock/moderation";
import { tickets } from "./mock/support";
import { checkHourlyLimit, recordAudit } from "./mock/audit";
import { currentActor, hoursAgo } from "./mock/helpers";
import { formatDateTime } from "@/lib/format";

/** Queue size at which the valve raises Threshold A (Rulebook 3.9.4). */
const VALVE_AT = 50;

export const analyticsService = {
  async home(): Promise<HomeSummary> {
    if (useMocks) {
      const size = reviewQueue.length;
      return delay({
        openReview: size,
        openAppeals: appeals.length,
        pendingBans: banConfirmations.length,
        csamFlags: csamFlags.length,
        openTickets: tickets.filter((t) => t.state === "Open").length,
        // The valve last rose 40 hours ago in the demo (see the acknowledged "valve at 50" alert).
        valve: { raised: size >= VALVE_AT, raisedAt: size >= VALVE_AT ? new Date().toISOString() : null, queueSize: size, lastRaisedAt: hoursAgo(40) },
      });
    }
    return api.get<HomeSummary>("/admin/home");
  },

  async section(id: AnalyticsSectionId, filters: AnalyticsFilters): Promise<AnalyticsSection> {
    if (useMocks) return delay(buildSection(id, filters), 450);
    return api.get<AnalyticsSection>(`/admin/analytics/${id}`, { query: { ...filters } });
  },

  async demandSupply(filters: AnalyticsFilters): Promise<DemandSupplyTable> {
    if (useMocks) return delay(buildDemandSupply(filters), 450);
    return api.get<DemandSupplyTable>("/admin/analytics/demand-supply", { query: { ...filters } });
  },

  /** AP 12.11: Super Admin only, once per hour per admin, every download logged with its filters. */
  async requestDownload(report: string, filters: AnalyticsFilters): Promise<void> {
    if (useMocks) {
      const limit = checkHourlyLimit("report", currentActor().id);
      if (!limit.ok) return fail(429, "HOURLY_LIMIT", `You can download one report per hour. Next download allowed at ${formatDateTime(limit.nextAllowedAt)}.`);
      recordAudit({ action: "Report downloaded", target: report, newValue: JSON.stringify(filters) });
      return delay(undefined, 200);
    }
    return api.post<void>("/admin/analytics/downloads", { report, filters });
  },
};
