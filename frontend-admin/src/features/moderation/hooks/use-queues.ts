"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { moderationService } from "@/services/moderation.service";
import { ApiError, errorMessage } from "@/lib/api-client";
import { toast } from "@/components/ui";
import { ACTION_LABELS } from "@/constants/reasons";
import { queueCountsKey } from "@/hooks/use-nav-badges";
import type { DecisionInput, ReviewFilters } from "@/types/moderation";

export const queueKeys = {
  all: ["queues"] as const,
  review: (f: ReviewFilters) => ["queues", "review", f] as const,
  appeals: ["queues", "appeals"] as const,
  appeal: (id: string) => ["queues", "appeals", id] as const,
  held: ["queues", "held"] as const,
  bans: ["queues", "bans"] as const,
  csam: ["queues", "csam"] as const,
  deadLinks: ["queues", "dead-links"] as const,
  ruleHidden: ["queues", "rule-hidden"] as const,
  watch: ["queues", "watch"] as const,
};

export const useReviewQueue = (f: ReviewFilters) =>
  useQuery({ queryKey: queueKeys.review(f), queryFn: () => moderationService.reviewQueue(f), placeholderData: keepPreviousData });
export const useAppeals = () => useQuery({ queryKey: queueKeys.appeals, queryFn: moderationService.appeals });
export const useAppeal = (id: string) => useQuery({ queryKey: queueKeys.appeal(id), queryFn: () => moderationService.appeal(id) });
export const useHeld = () => useQuery({ queryKey: queueKeys.held, queryFn: moderationService.held });
export const useBans = () => useQuery({ queryKey: queueKeys.bans, queryFn: moderationService.bans });
/** CSAM content is never cached between visits; every open is fetched (and logged) fresh. */
export const useCsam = (opts: { enabled?: boolean } = {}) => useQuery({ queryKey: queueKeys.csam, queryFn: moderationService.csam, gcTime: 0, staleTime: 0, enabled: opts.enabled ?? true });
export const useDeadLinks = () => useQuery({ queryKey: queueKeys.deadLinks, queryFn: moderationService.deadLinks });
export const useRuleHidden = () => useQuery({ queryKey: queueKeys.ruleHidden, queryFn: moderationService.ruleHidden });
export const useWatchList = () => useQuery({ queryKey: queueKeys.watch, queryFn: moderationService.watchList });

/** One decision on one item. "Already decided by another admin" removes the card (AP 13). */
export function useDecide(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DecisionInput) => moderationService.decide(input),
    onSuccess: (_, input) => {
      toast.success(`${ACTION_LABELS[input.action]} — done`, "The decision is logged and the item has left the queue.");
      onDone?.();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "ALREADY_DECIDED") {
        toast.warning("Already decided by another admin", "The item has left your screen.");
        onDone?.();
      } else {
        toast.error("Decision not saved", errorMessage(err));
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queueKeys.all });
      qc.invalidateQueries({ queryKey: queueCountsKey });
    },
  });
}

/** Take a report or an appeal: assigns it to me and starts the review. */
export function useStartReview(kind: "report" | "appeal") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => (kind === "report" ? moderationService.startReport(id) : moderationService.startAppeal(id)),
    onSuccess: () => toast.success("Assigned to you", "The review has started."),
    onError: (err) => toast.error("Not assigned", errorMessage(err)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queueKeys.all });
      qc.invalidateQueries({ queryKey: queueCountsKey });
    },
  });
}
