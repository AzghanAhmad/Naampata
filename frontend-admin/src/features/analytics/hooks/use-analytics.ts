"use client";

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { analyticsService } from "@/services/analytics.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { AnalyticsFilters, AnalyticsSectionId } from "@/types/analytics";

export const useAnalyticsSection = (id: AnalyticsSectionId, filters: AnalyticsFilters, enabled: boolean) =>
  useQuery({ queryKey: ["analytics", id, filters], queryFn: () => analyticsService.section(id, filters), enabled, placeholderData: keepPreviousData });

export const useDemandSupply = (filters: AnalyticsFilters, enabled = true) =>
  useQuery({ queryKey: ["analytics", "demand-supply", filters], queryFn: () => analyticsService.demandSupply(filters), enabled, placeholderData: keepPreviousData });

/** AP 12.11: the CSV is built from the numbers already loaded; the API keeps no download log yet (NO BACKEND YET). */
export function useReportDownload(build: () => void) {
  return useMutation<void, Error, { report: string; filters: AnalyticsFilters }>({
    mutationFn: () => analyticsService.requestDownload(),
    onSuccess: () => {
      build();
      toast.success("Download ready");
    },
    onError: (e) => toast.error("Download refused", errorMessage(e)),
  });
}
