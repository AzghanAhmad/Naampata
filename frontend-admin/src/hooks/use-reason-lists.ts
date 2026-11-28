"use client";

import { useQuery } from "@tanstack/react-query";
import { settingsService } from "@/services/settings.service";
import { useMocks } from "@/config/env";
import { ACCOUNT_ACTION_REASONS, ACTION_REASONS, CHAT_OPEN_REASONS, DAYS_REASONS, LISTING_ACTION_REASONS } from "@/constants/reasons";

/** Launch lists, used until the editable lists load (AP 4.4 launch reasons). */
const LAUNCH: Record<string, readonly string[]> = {
  ...Object.fromEntries(Object.entries(ACTION_REASONS).map(([k, v]) => [`action:${k}`, v])),
  ...Object.fromEntries(Object.entries(ACCOUNT_ACTION_REASONS).map(([k, v]) => [`account:${k}`, v])),
  ...Object.fromEntries(Object.entries(LISTING_ACTION_REASONS).map(([k, v]) => [`listing:${k}`, v])),
  days: DAYS_REASONS,
  chat_open: CHAT_OPEN_REASONS,
};

/**
 * Every reason picker reads ADMIN_REASON_LISTS (AP 4.4), so a Super Admin's edit reaches every card.
 * Keys: `action:<moderation action>`, `account:<kind>`, `listing:<kind>`, `days`, `chat_open`.
 */
export function useReasonLists(): (id: string) => readonly string[] {
  // The API takes its reasons from fixed server lists (backend/src/reports/report-reasons.ts), so the launch lists are the truth there.
  const query = useQuery({ queryKey: ["reason-lists"], queryFn: settingsService.reasonLists, refetchInterval: false, staleTime: 60_000, enabled: useMocks });
  return (id: string) => query.data?.find((l) => l.id === id)?.reasons ?? LAUNCH[id] ?? [];
}
