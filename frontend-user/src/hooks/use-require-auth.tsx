"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import type { AccountRole } from "@/types/user";

/**
 * Client-side companion to middleware: handles sessions that died while the page was open (signed
 * out elsewhere, 90 days unused, ended by an admin) and role checks. AL 5.2: a dead token just shows
 * the Sign-in screen with "Please sign in".
 */
export function useRequireAuth(role?: AccountRole) {
  const { user, status, role: current } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "guest") router.replace(`/login?returnTo=${encodeURIComponent(pathname)}&reason=session`);
  }, [status, router, pathname]);

  const allowed = status === "authenticated" && (!role || current === role);
  return { user, status, allowed, forbidden: status === "authenticated" && !!role && current !== role };
}
