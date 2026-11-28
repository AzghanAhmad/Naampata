"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { alertsService, type AlertFilters } from "@/services/alerts.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { queueCountsKey } from "@/hooks/use-nav-badges";
import type { AlertSeverity, DigestAction } from "@/types/alert";

/** One page of alerts. The API pages and filters; `cursor` is the page number as text (lib/paging.ts). */
export const useAlertPage = (filters: AlertFilters, cursor?: string) =>
  useQuery({ queryKey: ["alerts", "page", filters, cursor], queryFn: () => alertsService.list(filters, cursor), placeholderData: keepPreviousData });

/** The newest open alerts, for the Home preview. */
export const useOpenAlerts = (limit = 5) =>
  useQuery({ queryKey: ["alerts", "open", limit], queryFn: () => alertsService.list({ status: "OPEN" }, undefined, limit) });

export function useAcknowledge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => alertsService.acknowledge(id),
    onSuccess: () => {
      toast.success("Alert acknowledged", "Logged in the audit log.");
      qc.invalidateQueries({ queryKey: ["alerts"] });
      qc.invalidateQueries({ queryKey: queueCountsKey });
      qc.invalidateQueries({ queryKey: ["home"] });
    },
    onError: (e) => toast.error("Not acknowledged", errorMessage(e)),
  });
}

export const useAlertRules = (enabled: boolean) => useQuery({ queryKey: ["alerts", "rules"], queryFn: alertsService.rules, enabled });

export function useUpdateAlertRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; enabled?: boolean; severity?: AlertSeverity; threshold?: Record<string, number> }) => {
      const { id, ...patch } = v;
      return alertsService.updateRule(id, patch);
    },
    onSuccess: (r) => {
      toast.success(`${r.name} saved`, "Logged in the audit log.");
      qc.invalidateQueries({ queryKey: ["alerts", "rules"] });
    },
    onError: (e) => toast.error("Rule not saved", errorMessage(e)),
  });
}

/** NO BACKEND YET: the digest panel only renders for a digest alert, which the API never sends. */
export function useDigestAction(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation<unknown, Error, { alertId: string; action: DigestAction }>({
    mutationFn: () => alertsService.digestAction(),
    onSuccess: () => {
      toast.success("Done and logged");
      qc.invalidateQueries({ queryKey: ["alerts"] });
      onDone?.();
    },
    onError: (e) => toast.error("Not applied", errorMessage(e)),
  });
}
