"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supportService } from "@/services/support.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { TicketFilters } from "@/types/support";

export const useTickets = (f: TicketFilters) => useQuery({ queryKey: ["support", "list", f], queryFn: () => supportService.list(f) });
export const useTicket = (id: string) => useQuery({ queryKey: ["support", "ticket", id], queryFn: () => supportService.get(id), refetchInterval: false });

export function useReply(id: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => supportService.reply(id, body),
    onSuccess: (ticket) => {
      qc.setQueryData(["support", "ticket", id], ticket);
      qc.invalidateQueries({ queryKey: ["support"] });
      toast.success("Reply sent", `Emailed from the no-reply address with ${ticket.number} in the subject.`);
      onDone?.();
    },
    onError: (e) => toast.error("Reply not sent", errorMessage(e)),
  });
}
