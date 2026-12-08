"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { marketingService } from "@/services/marketing.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { NewsEmailInput } from "@/types/marketing";

export const useNewsEmails = () => useQuery({ queryKey: ["marketing", "news"], queryFn: marketingService.list });
export const useMarketingStatus = () => useQuery({ queryKey: ["marketing", "status"], queryFn: marketingService.status });

export function useEstimate() {
  return useMutation({ mutationFn: (id: string) => marketingService.estimate(id), onError: (e) => toast.error("Could not count recipients", errorMessage(e)) });
}

export function useNewsMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["marketing"] });
  const save = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: NewsEmailInput }) => marketingService.save(id, input),
    onSuccess: invalidate,
    onError: (e) => toast.error("Draft not saved", errorMessage(e)),
  });
  const test = useMutation({
    mutationFn: (id: string) => marketingService.sendTest(id),
    onSuccess: () => {
      invalidate();
      toast.success("Test sent to your own address", "Open it in your inbox, then come back to send.");
    },
    onError: (e) => toast.error("Test refused", errorMessage(e)),
  });
  const send = useMutation({
    mutationFn: ({ id, expectedRecipients }: { id: string; expectedRecipients: number }) => marketingService.send(id, expectedRecipients),
    onSuccess: (email) => {
      invalidate();
      toast.success("News email sent", `${email.reached?.toLocaleString("en-US")} recipients. Every other Super Admin gets a copy.`);
    },
    onError: (e) => toast.error("Send refused", errorMessage(e)),
  });
  return { save, test, send };
}

/** Pause or restart all marketing email (the emergency switch). */
export function usePauseMarketing(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { paused: boolean; reason: string }) => marketingService.setPaused(v.paused, v.reason),
    onSuccess: (status) => {
      qc.invalidateQueries({ queryKey: ["marketing"] });
      toast.success(status.state === "Paused" ? "Marketing email paused" : "Marketing email restarted", "Logged.");
      onDone?.();
    },
    onError: (e) => toast.error("Not changed", errorMessage(e)),
  });
}
