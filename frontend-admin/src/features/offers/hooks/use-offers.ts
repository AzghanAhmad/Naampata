"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { offersService } from "@/services/offers.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { OfferActionInput, OfferFilters } from "@/types/offer";

export const useOfferList = (f: OfferFilters, cursor?: string) =>
  useQuery({ queryKey: ["offers", "list", f, cursor], queryFn: () => offersService.list(f, cursor), placeholderData: keepPreviousData });

export function useOfferAction(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OfferActionInput) => offersService.act(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["offers", "list"] });
      toast.success("Offer updated", "Logged. The owner is told.");
      onDone?.();
    },
    onError: (e) => toast.error("Action not applied", errorMessage(e)),
  });
}
