"use client";

import { useQueryClient } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";

/**
 * AL 3.5 Sign out: this session only. Its token is destroyed; the known-device key stays (AL 10.1).
 * A full navigation home reloads the signed-out state, so the account guard never mistakes a chosen
 * sign-out for a dead session ("Please sign in").
 */
export function useSignOut() {
  const qc = useQueryClient();
  return async function signOut() {
    await authService.signOut();
    qc.clear();
    window.location.assign("/");
  };
}
