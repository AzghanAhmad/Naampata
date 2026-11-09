"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { alertsService } from "@/services/alerts.service";
import { usePermission, usePermissions } from "@/hooks/use-permission";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { DigestAction } from "@/types/alert";

/** Admins without ACK_ALERTS but with VIEW_DIGEST (List Manager) see only the daily digest. */
export function useAlerts() {
  const canAll = usePermission("ACK_ALERTS");
  const held = usePermissions();
  const digestOnly = !canAll;
  return useQuery({ queryKey: ["alerts", { digestOnly, held }], queryFn: () => alertsService.list(digestOnly, held) });
}

export function useAcknowledge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => alertsService.acknowledge(id),
    onSuccess: () => {
      toast.success("Alert acknowledged", "Logged in the audit log.");
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (e) => toast.error("Not acknowledged", errorMessage(e)),
  });
}

export function useDigestAction(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ alertId, action }: { alertId: string; action: DigestAction }) => alertsService.digestAction(alertId, action),
    onSuccess: () => {
      toast.success("Done and logged");
      qc.invalidateQueries({ queryKey: ["alerts"] });
      qc.invalidateQueries({ queryKey: ["lists"] });
      onDone?.();
    },
    onError: (e) => toast.error("Not applied", errorMessage(e)),
  });
}
