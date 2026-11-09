"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/stores/session.store";
import { clearSessionCookie } from "@/lib/session-cookie";

export type SignOutReason = "manual" | "idle" | "max";

/** Ends the session everywhere in this tab. Unsaved drafts are dropped on purpose (AP 13: nothing is saved). */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clear = useSessionStore((s) => s.clear);
  return useCallback(
    async (reason: SignOutReason = "manual") => {
      try {
        await authService.signOut();
      } finally {
        clearSessionCookie();
        clear();
        queryClient.clear();
        router.replace(reason === "manual" ? "/login" : `/login?ended=${reason}`);
      }
    },
    [router, queryClient, clear],
  );
}
