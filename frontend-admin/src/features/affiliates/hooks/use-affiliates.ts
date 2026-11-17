"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { affiliatesService } from "@/services/affiliates.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { AffiliateFilters } from "@/types/affiliate";

export const useAffiliateSummary = (scope: "month" | "all") => useQuery({ queryKey: ["affiliates", "summary", scope], queryFn: () => affiliatesService.summary(scope) });
export const useAffiliateList = (f: AffiliateFilters) => useQuery({ queryKey: ["affiliates", "list", f], queryFn: () => affiliatesService.list(f) });
export const useAffiliate = (id: string) => useQuery({ queryKey: ["affiliates", "detail", id], queryFn: () => affiliatesService.get(id), refetchInterval: false });
export const useAffiliatePayouts = (id: string) => useQuery({ queryKey: ["affiliates", "payouts-of", id], queryFn: () => affiliatesService.payoutsOf(id) });
export const useAffiliateAudit = (id: string) => useQuery({ queryKey: ["affiliates", "audit", id], queryFn: () => affiliatesService.auditOf(id) });
export const usePayoutList = (month: string) => useQuery({ queryKey: ["affiliates", "payouts", month], queryFn: () => affiliatesService.payouts(month) });
export const usePayout = (id: string | null) => useQuery({ queryKey: ["affiliates", "payout", id], queryFn: () => affiliatesService.payout(id!), enabled: !!id });
export const useWatchRows = () => useQuery({ queryKey: ["affiliates", "watch"], queryFn: affiliatesService.watch });
export const useAffiliateReports = () => useQuery({ queryKey: ["affiliates", "reports"], queryFn: affiliatesService.reports });

/** One action, one request, one audit row. Every affiliate query is refreshed so lists never show stale money. */
export function useAffiliateAction<V>(run: (v: V) => Promise<unknown>, doneTitle: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["affiliates"] });
      qc.invalidateQueries({ queryKey: ["queues"] });
      toast.success(doneTitle, "Done and written to the audit log.");
      onDone?.();
    },
    onError: (e) => toast.error("Action not applied", errorMessage(e)),
  });
}

export const useTaxSet = () => useQuery({ queryKey: ["affiliates", "tax-set"], queryFn: affiliatesService.taxSet });
