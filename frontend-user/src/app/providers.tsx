"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui";
import { authService, isSessionEnding } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError, authTokens } from "@/lib/api-client";
import { PROTECTED_PREFIX } from "@/constants/auth";

/**
 * Loads the signed-in account once at app start (the api client refreshes the access token itself) and sends
 * the person to the sign-in screen when the session is lost for good (refresh refused: ended elsewhere,
 * expired, revoked). Public pages stay public: only /account pages redirect.
 */
function AuthBootstrap() {
  const setUser = useAuthStore((s) => s.setUser);
  const qc = useQueryClient();
  useEffect(() => {
    authTokens.onLost(() => {
      setUser(null);
      qc.clear();
      if (isSessionEnding()) return; // a chosen sign-out, deletion or password reset is already navigating away
      const { pathname, search } = window.location;
      if (pathname.startsWith(PROTECTED_PREFIX)) {
        window.location.assign(`/login?returnTo=${encodeURIComponent(pathname + search)}&reason=session`);
      }
    });
    authService
      .me()
      .then((user) => {
        if (!user) authTokens.clear(); // a stale session flag must not send a guest back to /account
        setUser(user);
      })
      .catch(() => {
        authTokens.clear();
        setUser(null);
      });
    return () => authTokens.onLost(null);
  }, [setUser, qc]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <AuthBootstrap />
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
