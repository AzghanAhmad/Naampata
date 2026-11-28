"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { accountsService } from "@/services/accounts.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { ACCOUNT_ACTION_LABELS } from "@/constants/reasons";
import type { AccountActionInput, AccountEditInput, AccountFilters } from "@/types/account";

export const accountKeys = {
  list: (f: AccountFilters, cursor?: string) => ["accounts", "list", f, cursor] as const,
  detail: (id: string) => ["accounts", "detail", id] as const,
  activity: (id: string, cursor?: string) => ["accounts", "activity", id, cursor] as const,
  fromTicket: (ticketId: string) => ["accounts", "from-ticket", ticketId] as const,
};

export const useAccountList = (f: AccountFilters, cursor?: string) =>
  useQuery({ queryKey: accountKeys.list(f, cursor), queryFn: () => accountsService.list(f, cursor), placeholderData: keepPreviousData });

/** Fetched once per visit: the open itself is the logged investigation access. */
export const useAccount = (id: string) => useQuery({ queryKey: accountKeys.detail(id), queryFn: () => accountsService.get(id), refetchInterval: false });

export const useAccountActivity = (id: string, cursor?: string, enabled = true) =>
  useQuery({ queryKey: accountKeys.activity(id, cursor), queryFn: () => accountsService.activity(id, cursor), enabled, placeholderData: keepPreviousData, refetchInterval: false });

export const useTicketAccount = (ticketId: string) =>
  useQuery({ queryKey: accountKeys.fromTicket(ticketId), queryFn: () => accountsService.getFromTicket(ticketId), refetchInterval: false, gcTime: 0 });

function useRefreshAccount(accountId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: accountKeys.detail(accountId) });
    qc.invalidateQueries({ queryKey: ["accounts", "activity", accountId] });
    qc.invalidateQueries({ queryKey: ["accounts", "list"] });
  };
}

export function useAccountAction(accountId: string, onDone?: () => void) {
  const refresh = useRefreshAccount(accountId);
  return useMutation({
    mutationFn: (input: AccountActionInput) => accountsService.act(input),
    onSuccess: (_, input) => {
      refresh();
      toast.success(ACCOUNT_ACTION_LABELS[input.kind], "Done and logged. The account holder is told by notification.");
      onDone?.();
    },
    onError: (e) => toast.error("Action not applied", errorMessage(e)),
  });
}

export function useEditAccount(accountId: string, onDone?: () => void) {
  const refresh = useRefreshAccount(accountId);
  return useMutation({
    mutationFn: (input: AccountEditInput) => accountsService.edit(input),
    onSuccess: () => {
      refresh();
      toast.success("Account corrected", "Done and logged with your reason.");
      onDone?.();
    },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
}
