"use client";

import { useQuery } from "@tanstack/react-query";
import { analyticsService } from "@/services/analytics.service";
import { useAnyPermission } from "./use-permission";
import type { NavItem } from "@/constants/nav";

/** Shared key: queue screens invalidate it after a decision so the sidebar numbers refresh. */
export const queueCountsKey = ["queue-counts"] as const;

/**
 * Count badges for the sidebar, from the one dashboard call (GET /admin/dashboard). A badge shows only for an admin who
 * can open that screen. Counts the API does not have (ban confirmations, held items, dead links, rule-hidden, CSAM)
 * show no badge.
 */
export function useNavBadges(): Partial<Record<NonNullable<NavItem["badge"]>, number>> {
  const canQueues = useAnyPermission(["report.read", "review.read", "appeal.read"]);
  const canSupport = useAnyPermission(["support.read"]);
  const canAlerts = useAnyPermission(["alerts.read"]);

  const summary = useQuery({ queryKey: queueCountsKey, queryFn: analyticsService.home, enabled: canQueues || canSupport || canAlerts });
  const s = summary.data;
  return {
    review: canQueues && s ? s.openReports + s.reviewsChecking + (s.pendingPosts ?? 0) : undefined,
    appeals: canQueues && s ? s.openAppeals : undefined,
    tickets: canSupport ? s?.openSupportTickets : undefined,
    alerts: canAlerts ? s?.openAlerts : undefined,
  };
}
