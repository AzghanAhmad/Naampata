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

/** AP 12.11: the server checks the hourly limit and logs the download before any file is built. */
export function useReportDownload(build: () => void) {
  return useMutation({
    mutationFn: ({ report, filters }: { report: string; filters: AnalyticsFilters }) => analyticsService.requestDownload(report, filters),
    onSuccess: () => {
      build();
      toast.success("Download ready", "Logged with the report name and filters.");
    },
    onError: (e) => toast.error("Download refused", errorMessage(e)),
  });
}
