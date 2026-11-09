"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { accountsService } from "@/services/accounts.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { ACCOUNT_ACTION_LABELS } from "@/constants/reasons";
import type { AccountActionInput, AccountFilters } from "@/types/account";

export const accountKeys = {
  list: (f: AccountFilters, cursor?: string) => ["accounts", "list", f, cursor] as const,
  detail: (id: string) => ["accounts", "detail", id] as const,
  fromTicket: (ticketId: string) => ["accounts", "from-ticket", ticketId] as const,
};

export const useAccountList = (f: AccountFilters, cursor?: string) =>
  useQuery({ queryKey: accountKeys.list(f, cursor), queryFn: () => accountsService.list(f, cursor), placeholderData: keepPreviousData });

/** Fetched once per visit: the open itself is the logged investigation access. */
export const useAccount = (id: string) => useQuery({ queryKey: accountKeys.detail(id), queryFn: () => accountsService.get(id), refetchInterval: false });

export const useTicketAccount = (ticketId: string) =>
  useQuery({ queryKey: accountKeys.fromTicket(ticketId), queryFn: () => accountsService.getFromTicket(ticketId), refetchInterval: false, gcTime: 0 });

export function useAccountAction(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AccountActionInput) => accountsService.act(input),
    onSuccess: (account, input) => {
      qc.setQueryData(accountKeys.detail(account.id), account);
      qc.invalidateQueries({ queryKey: ["accounts", "list"] });
      toast.success(ACCOUNT_ACTION_LABELS[input.kind], "Done and logged. The account holder sees it as “NAAMPATA team”.");
      onDone?.();
    },
    onError: (e) => toast.error("Action not applied", errorMessage(e)),
  });
}

export function useAddNote(accountId: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => accountsService.addNote(accountId, text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: accountKeys.detail(accountId) });
      toast.success("Note added");
      onDone?.();
    },
    onError: (e) => toast.error("Note not saved", errorMessage(e)),
  });
}
