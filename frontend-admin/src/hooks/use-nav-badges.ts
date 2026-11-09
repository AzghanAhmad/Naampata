"use client";

import { useQuery } from "@tanstack/react-query";
import { moderationService } from "@/services/moderation.service";
import { supportService } from "@/services/support.service";
import { alertsService } from "@/services/alerts.service";
import { usePermission, usePermissions } from "./use-permission";
import type { NavItem } from "@/constants/nav";

export const queueCountsKey = ["queue-counts"] as const;

/** Count badges for the sidebar. Each query runs only for admins who can open that screen. */
export function useNavBadges(): Partial<Record<NonNullable<NavItem["badge"]>, number>> {
  const canQueues = usePermission("VIEW_REVIEW_QUEUE");
  const canCsam = usePermission("VIEW_CSAM");
  const canSupport = usePermission("MANAGE_SUPPORT");
  const canAlerts = usePermission("ACK_ALERTS");
  const canDigest = usePermission("VIEW_DIGEST");

  const counts = useQuery({ queryKey: queueCountsKey, queryFn: moderationService.counts, enabled: canQueues || canCsam });
  const tickets = useQuery({ queryKey: ["support", "open-count"], queryFn: supportService.openCount, enabled: canSupport });
  const held = usePermissions();
  const digestOnly = !canAlerts;
  const alerts = useQuery({ queryKey: ["alerts", { digestOnly, held }], queryFn: () => alertsService.list(digestOnly, held), enabled: canAlerts || canDigest });

  const c = counts.data;
  return {
    review: canQueues ? c?.review : undefined,
    appeals: canQueues ? c?.appeals : undefined,
    bans: canQueues ? c?.bans : undefined,
    held: canQueues ? c?.held : undefined,
    deadLinks: canQueues ? c?.deadLinks : undefined,
    ruleHidden: canQueues ? c?.ruleHidden : undefined,
    csam: canCsam ? c?.csam : undefined,
    tickets: tickets.data,
    alerts: alerts.data?.filter((a) => !a.acknowledgedAt).length,
  };
}
