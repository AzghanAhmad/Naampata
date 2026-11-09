"use client";

import { useAuthStore } from "@/stores/auth.store";
import { useLegalStore } from "@/stores/legal.store";

/**
 * Whether the signed-in account may post content. Unverified accounts are read-only (AL 2, Rulebook
 * 10.3.2); Suspended accounts are blocked (AL 5.1). A Restricted account's limits are decided per
 * action by moderation, so the API stays the authority — this only drives the UI.
 */
export function useCanPost() {
  const user = useAuthStore((s) => s.user);
  const legalReadOnly = useLegalStore((s) => s.readOnly);
  if (!user) return { canPost: false, reason: "GUEST" as const };
  if (!user.emailVerified || user.state === "UNVERIFIED") return { canPost: false, reason: "UNVERIFIED" as const };
  if (user.state === "SUSPENDED") return { canPost: false, reason: "SUSPENDED" as const };
  // PRD-02 5.5.5: declined a material legal change -> read-only until accepted.
  if (legalReadOnly) return { canPost: false, reason: "LEGAL_READ_ONLY" as const };
  return { canPost: true, reason: null };
}
