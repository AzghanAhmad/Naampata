"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listingsService } from "@/services/listings.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { ListingActionInput, ListingFilters } from "@/types/listing";
import type { AnalyticsWindow } from "@/types/analytics";

export const listingKeys = {
  list: (f: ListingFilters, cursor?: string) => ["listings", "list", f, cursor] as const,
  detail: (id: string) => ["listings", "detail", id] as const,
  analytics: (id: string, w: AnalyticsWindow) => ["listings", "analytics", id, w] as const,
  people: (id: string, kind: string, cursor?: string) => ["listings", "people", id, kind, cursor] as const,
};

export const useListingList = (f: ListingFilters, cursor?: string) =>
  useQuery({ queryKey: listingKeys.list(f, cursor), queryFn: () => listingsService.list(f, cursor), placeholderData: keepPreviousData });

export const useListing = (id: string) => useQuery({ queryKey: listingKeys.detail(id), queryFn: () => listingsService.get(id), refetchInterval: false });

export const useListingAnalytics = (id: string, w: AnalyticsWindow) =>
  useQuery({ queryKey: listingKeys.analytics(id, w), queryFn: () => listingsService.analytics(id, w), placeholderData: keepPreviousData });

export type PeopleSource = { type: "listing" | "item"; id: string };

/** Only fetched once the admin chooses to open the list; that open is the audited event (AP 12.6.3). */
export const usePeopleList = (source: PeopleSource, kind: "followers" | "saved", cursor: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: listingKeys.people(`${source.type}:${source.id}`, kind, cursor),
    queryFn: () => listingsService.people(source.id, kind, cursor),
    enabled,
    refetchInterval: false,
  });

export function useListingAction(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ListingActionInput) => listingsService.act(input),
    onSuccess: (listing) => {
      qc.setQueryData(listingKeys.detail(listing.id), listing);
      qc.invalidateQueries({ queryKey: ["listings", "list"] });
      toast.success("Listing updated", "Logged. The owner sees “NAAMPATA team” in History.");
      onDone?.();
    },
    onError: (e) => toast.error("Action not applied", errorMessage(e)),
  });
}

/** The category tree for the "Correct category" dialog. */
export const useCategoryTree = (enabled = true) =>
  useQuery({ queryKey: ["categories", "tree"], queryFn: () => listingsService.categories(), enabled, staleTime: 5 * 60_000, refetchInterval: false });
