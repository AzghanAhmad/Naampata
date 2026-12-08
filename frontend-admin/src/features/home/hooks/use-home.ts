"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { analyticsService } from "@/services/analytics.service";
import { settingsService } from "@/services/settings.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { EmergencySwitch } from "@/types/setting";

export const emergencyKey = ["emergency"] as const;

export const useHomeSummary = () => useQuery({ queryKey: ["home"], queryFn: analyticsService.home });
export const useEmergency = () => useQuery({ queryKey: emergencyKey, queryFn: settingsService.emergency });

export function useSetEmergency(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ which, on, reason }: { which: EmergencySwitch; on: boolean; reason: string }) => settingsService.setEmergency(which, on, reason),
    onSuccess: (_, v) => {
      toast.success(v.on ? "Switch turned on" : "Switch turned off", "Logged in the audit log.");
      qc.invalidateQueries({ queryKey: emergencyKey });
      qc.invalidateQueries({ queryKey: ["marketing"] });
      onDone?.();
    },
    onError: (e) => toast.error("Switch not changed", errorMessage(e)),
  });
}
