"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { marketingService } from "@/services/marketing.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { Audience, NewsEmailInput } from "@/types/marketing";

export const useNewsEmails = () => useQuery({ queryKey: ["marketing", "news"], queryFn: marketingService.list });
export const useMarketingStatus = () => useQuery({ queryKey: ["marketing", "status"], queryFn: marketingService.status });

export function useEstimate() {
  return useMutation({ mutationFn: (a: Audience) => marketingService.estimate(a), onError: (e) => toast.error("Could not count recipients", errorMessage(e)) });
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
    mutationFn: (id: string) => marketingService.send(id),
    onSuccess: (email) => {
      invalidate();
      toast.success("News email sent", `${email.reached?.toLocaleString("en-US")} recipients. Every other Super Admin gets a copy.`);
    },
    onError: (e) => toast.error("Send refused", errorMessage(e)),
  });
  return { save, test, send };
}

export function useUpdateComeback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => marketingService.updateComebackTemplate(text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["marketing"] });
      toast.success("Come-back template saved");
    },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
}
