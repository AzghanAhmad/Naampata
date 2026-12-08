"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { itemsService } from "@/services/items.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { DaysAdjustInput, ItemDetail, ItemFilters } from "@/types/item";
import type { DecisionInput } from "@/types/moderation";

export const itemKeys = {
  list: (f: ItemFilters, cursor?: string) => ["items", "list", f, cursor] as const,
  detail: (id: string) => ["items", "detail", id] as const,
};

export const useItemList = (f: ItemFilters, cursor?: string) =>
  useQuery({ queryKey: itemKeys.list(f, cursor), queryFn: () => itemsService.list(f, cursor), placeholderData: keepPreviousData });

export const useItem = (id: string) => useQuery({ queryKey: itemKeys.detail(id), queryFn: () => itemsService.get(id), refetchInterval: false });

function useItemMutation<V>(fn: (v: V) => Promise<ItemDetail>, success: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (item) => {
      qc.setQueryData(itemKeys.detail(item.id), item);
      qc.invalidateQueries({ queryKey: ["items", "list"] });
      toast.success(success, "Logged. The owner is notified.");
      onDone?.();
    },
    onError: (e) => toast.error("Not applied", errorMessage(e)),
  });
}

export const useItemDecision = (onDone?: () => void) =>
  useItemMutation((v: Omit<DecisionInput, "queue">) => itemsService.decide(v), "Decision saved", onDone);

export const useDaysAdjust = (onDone?: () => void) =>
  useItemMutation((v: DaysAdjustInput) => itemsService.adjustDays(v), "Days updated", onDone);
