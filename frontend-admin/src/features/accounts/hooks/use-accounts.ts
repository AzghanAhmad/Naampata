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
  activity: (id: string, cursor?: string) => ["accounts", "activity", id, cursor] as const,
  history: (id: string, cursor?: string) => ["accounts", "history", id, cursor] as const,
  fromTicket: (ticketId: string) => ["accounts", "from-ticket", ticketId] as const,
};

export const useAccountList = (f: AccountFilters, cursor?: string) =>
  useQuery({ queryKey: accountKeys.list(f, cursor), queryFn: () => accountsService.list(f, cursor), placeholderData: keepPreviousData });

/** Fetched once per visit: the open itself is the logged investigation access. */
export const useAccount = (id: string) => useQuery({ queryKey: accountKeys.detail(id), queryFn: () => accountsService.get(id), refetchInterval: false });

export const useAccountActivity = (id: string, cursor?: string, enabled = true) =>
  useQuery({ queryKey: accountKeys.activity(id, cursor), queryFn: () => accountsService.activity(id, cursor), enabled, placeholderData: keepPreviousData, refetchInterval: false });

export const useAccountHistory = (id: string, cursor?: string) =>
  useQuery({ queryKey: accountKeys.history(id, cursor), queryFn: () => accountsService.history(id, cursor), placeholderData: keepPreviousData, refetchInterval: false });
export const useAccountNotes = (id: string) => useQuery({ queryKey: ["accounts", "notes", id], queryFn: () => accountsService.notes(id), refetchInterval: false });
export const useAccountPurchases = (id: string) => useQuery({ queryKey: ["accounts", "purchases", id], queryFn: () => accountsService.purchases(id), refetchInterval: false });
export const useAccountChats = (id: string) => useQuery({ queryKey: ["accounts", "chats", id], queryFn: () => accountsService.chats(id), refetchInterval: false });

export function useAddNote(accountId: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => accountsService.addNote(accountId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts", "notes", accountId] });
      qc.invalidateQueries({ queryKey: ["accounts", "history", accountId] });
      toast.success("Note added", "Saved with your name and the time, and logged.");
      onDone?.();
    },
    onError: (e) => toast.error("Note not saved", errorMessage(e)),
  });
}

export const useTicketAccount = (ticketId: string) =>
  useQuery({ queryKey: accountKeys.fromTicket(ticketId), queryFn: () => accountsService.getFromTicket(ticketId), refetchInterval: false, gcTime: 0 });

function useRefreshAccount(accountId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: accountKeys.detail(accountId) });
    qc.invalidateQueries({ queryKey: ["accounts", "activity", accountId] });
    qc.invalidateQueries({ queryKey: ["accounts", "history", accountId] });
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
