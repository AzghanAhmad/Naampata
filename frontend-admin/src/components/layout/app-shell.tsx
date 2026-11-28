"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Menu } from "lucide-react";
import { ErrorState } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
import { useAnyPermission } from "@/hooks/use-permission";
import { authService } from "@/services/auth.service";
import { signOutInProgress } from "@/features/auth/hooks/use-sign-out";
import { ApiError, authTokens, errorMessage } from "@/lib/api-client";
import { Sidebar } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";
import { GlobalSearch } from "./global-search";
import { BrandMark } from "./brand-mark";
import { SessionTimeout } from "./session-timeout";
import { DatabaseDownBanner } from "./database-down-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const hydrated = useSessionStore((s) => s.hydrated);
  const session = useSessionStore((s) => s.session);
  const canSearch = useAnyPermission(["user.read", "business.read", "listing.read"]);
  const [navOpen, setNavOpen] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const restoring = useRef(false);
  const closeNav = useCallback(() => setNavOpen(false), []);

  /** Restores who is signed in from the stored tokens (GET /auth/admin/me). The persisted UI state is never trusted. */
  const restore = useCallback(async () => {
    if (restoring.current) return;
    restoring.current = true;
    setRestoreError(null);
    try {
      if (!authTokens.hasSession()) {
        useSessionStore.getState().setHydrated();
        return;
      }
      useSessionStore.getState().setSession(await authService.me());
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        authTokens.clear();
        useSessionStore.getState().clear();
        useSessionStore.getState().setHydrated();
      } else {
        setRestoreError(errorMessage(e));
      }
    } finally {
      restoring.current = false;
    }
  }, []);

  useEffect(() => {
    if (!useSessionStore.getState().session) void restore();
  }, [restore]);

  // A refresh the API refuses (session ended, revoked, 12 hours up) sends the person back to sign in.
  useEffect(() => {
    authTokens.onLost(() => {
      useSessionStore.getState().clear();
      useSessionStore.getState().setHydrated();
      queryClient.clear();
    });
    return () => authTokens.onLost(null);
  }, [queryClient]);

  useEffect(() => {
    if (hydrated && !session && !signOutInProgress.current) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, session, router, pathname]);

  if (restoreError) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <ErrorState title="Could not check your sign-in" description={restoreError} onRetry={() => void restore()} />
      </div>
    );
  }

  if (!hydrated || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-busy>
        <Loader2 className="h-6 w-6 animate-spin text-muted" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <button type="button" className="rounded-lg p-2 text-ink hover:bg-navy-50 lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="rounded-lg bg-navy-900 p-1 lg:hidden">
              <BrandMark compact />
            </div>
            <div className="flex flex-1 justify-center lg:justify-start">{canSearch && <GlobalSearch />}</div>
            <UserMenu />
          </div>
        </header>
        <MobileNav open={navOpen} onClose={closeNav} />
        <SessionTimeout />
        <DatabaseDownBanner />
        <main id="main" className="flex-1 py-6 sm:py-8">
          <div className="container-page">{children}</div>
        </main>
      </div>
    </div>
  );
}
