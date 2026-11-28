"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useSessionStore } from "@/stores/session.store";

export type SignOutReason = "manual" | "idle" | "max";

/** True while a sign-out is running, so the shell does not also redirect (and drop the "ended" reason from the URL). */
export const signOutInProgress = { current: false };

/** Ends the session on the server, then forgets the tokens and the stores in this tab. Unsaved drafts are dropped on purpose (AP 13: nothing is saved). */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clear = useSessionStore((s) => s.clear);
  return useCallback(
    async (reason: SignOutReason = "manual") => {
      signOutInProgress.current = true;
      try {
        await authService.signOut(); // POST /auth/admin/logout, then authTokens.clear()
      } finally {
        clear();
        queryClient.clear();
        router.replace(reason === "manual" ? "/login" : `/login?ended=${reason}`);
        setTimeout(() => {
          signOutInProgress.current = false;
        }, 2_000);
      }
    },
    [router, queryClient, clear],
  );
}
