"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { businessService, type OwnerItemInput } from "@/services/business.service";
import { itemService } from "@/services/item.service";
import { geoService } from "@/services/geo.service";
import { errorMessage } from "@/lib/api-client";
import { toast } from "@/components/ui";
import type { TimeWindow } from "@/types/common";
import { businessKeys } from "../hooks/use-business";

/** Owner-side item mutations not covered by the shared business hooks. */
export function useItemFlow() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: businessKeys.all });
  const fail = (title: string) => (e: unknown) => toast.error(title, errorMessage(e));
  return {
    end: useMutation({ mutationFn: businessService.endItem, onSuccess: () => { toast.success("Ended", "It has left every public screen."); refresh(); }, onError: fail("Couldn't end") }),
    cancel: useMutation({ mutationFn: businessService.cancelItem, onSuccess: () => { toast.success("Cancelled", "It has left every public screen. People who saved it are told."); refresh(); }, onError: fail("Couldn't cancel") }),
    remove: useMutation({ mutationFn: businessService.deleteItem, onSuccess: () => { toast.success("Deleted"); refresh(); }, onError: fail("Couldn't delete") }),
    duplicate: useMutation({ mutationFn: businessService.duplicateItem, onSuccess: () => { toast.success("Duplicated", "A new Draft was made. Fix it and submit."); refresh(); }, onError: fail("Couldn't duplicate") }),
    copyToPlace: useMutation({ mutationFn: businessService.copyItemToPlace, onSuccess: () => { toast.success("Copied", "Pick the new place and submit."); refresh(); }, onError: fail("Couldn't copy") }),
    fixAndRepublish: useMutation({ mutationFn: businessService.fixAndRepublish, onSuccess: refresh, onError: fail("Couldn't make the corrected copy") }),
    appeal: useMutation({
      mutationFn: ({ id, message }: { id: string; message: string }) => businessService.appealItem(id, message),
      onSuccess: () => { toast.success("Appeal sent", "You'll be told the result."); refresh(); },
      onError: fail("Couldn't send the appeal"),
    }),
    createDraft: useMutation({ mutationFn: (input: OwnerItemInput) => businessService.createDraftItem(input), onSuccess: (d) => { qc.setQueryData(businessKeys.item(d.id), d); toast.success("Draft saved"); refresh(); } }),
    saveFields: useMutation({
      mutationFn: ({ id, patch, base }: { id: string; patch: Partial<OwnerItemInput>; base?: string }) => businessService.saveItemFields(id, patch, base),
      onSuccess: refresh,
    }),
    submit: useMutation({
      mutationFn: (input: OwnerItemInput) => businessService.createOwnerItem(input),
      // Errors are shown by the form, next to the fields they belong to.
      onSuccess: (d) => { qc.setQueryData(businessKeys.item(d.id), d); toast.success("Submitted", "It is waiting for review. You can leave this page."); refresh(); },
    }),
    submitExisting: useMutation({
      mutationFn: businessService.submitItem,
      onSuccess: (d) => { qc.setQueryData(businessKeys.item(d.id), d); toast.success("Submitted", "It is waiting for review. You can leave this page."); refresh(); },
    }),
  };
}

export function useItemWindowStats(itemId: string, window: TimeWindow) {
  return useQuery({ queryKey: ["business", "item-window-stats", itemId, window], queryFn: () => businessService.itemStatsFor(itemId, window) });
}

export function useCountries() {
  return useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries, staleTime: Infinity });
}

export function usePlaces(countryCode: string | undefined) {
  return useQuery({ queryKey: ["geo", "places", countryCode], queryFn: () => geoService.places(countryCode!), enabled: !!countryCode, staleTime: Infinity });
}

export function useCityInfo(cityId: string | undefined) {
  return useQuery({ queryKey: ["geo", "city-info", cityId], queryFn: () => itemService.cityInfo(cityId!), enabled: !!cityId, staleTime: Infinity });
}

export function useDayPrice() {
  return useQuery({ queryKey: ["day-price"], queryFn: itemService.dayPrice, staleTime: 3_600_000 });
}
