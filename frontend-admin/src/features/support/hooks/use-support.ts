"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supportService } from "@/services/support.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { CopyrightNoticeInput, SupportTicket, TicketFilters } from "@/types/support";

export const useTickets = (f: TicketFilters, cursor?: string) =>
  useQuery({ queryKey: ["support", "list", f, cursor], queryFn: () => supportService.list(f, cursor), placeholderData: keepPreviousData });
export const useTopics = () => useQuery({ queryKey: ["support", "topics"], queryFn: supportService.topics });
export const useTicket = (id: string) => useQuery({ queryKey: ["support", "ticket", id], queryFn: () => supportService.get(id), refetchInterval: false });

function useTicketMutation<V>(id: string, fn: (v: V) => Promise<SupportTicket>, success: (t: SupportTicket) => [string, string?], failure: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (ticket) => {
      qc.setQueryData(["support", "ticket", id], ticket);
      qc.invalidateQueries({ queryKey: ["support"] });
      const [title, body] = success(ticket);
      toast.success(title, body);
      onDone?.();
    },
    onError: (e) => toast.error(failure, errorMessage(e)),
  });
}

export const useReply = (id: string, onDone?: () => void) =>
  useTicketMutation(id, (v: { body: string; imageUrls: string[] }) => supportService.reply(id, v.body, v.imageUrls), (t) => ["Reply sent", `Emailed to the sender with ${t.number} in the subject.`], "Reply not sent", onDone);

export const useCloseTicket = (id: string, onDone?: () => void) =>
  useTicketMutation(id, () => supportService.close(id), (t) => ["Ticket closed", `${t.number} is closed. A new message opens a new ticket.`], "Ticket not closed", onDone);

export const useAssignTicket = (id: string, onDone?: () => void) =>
  useTicketMutation(id, (adminId: string | null) => supportService.assign(id, adminId), (t) => [t.assignedAdminId ? "Ticket assigned" : "Ticket unassigned"], "Not assigned", onDone);

export function useFileCopyrightNotice(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: CopyrightNoticeInput) => supportService.fileCopyrightNotice(v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queues"] });
      toast.success("Copyright report filed", "It is at the top of the Review Queue. The sender gets the complaint-filed email.");
      onDone?.();
    },
    onError: (e) => toast.error("Not filed", errorMessage(e)),
  });
}
