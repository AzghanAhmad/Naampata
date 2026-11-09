"use client";

import { useState } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui";
import { ApiError } from "@/lib/api-client";
import { useUiStore } from "@/stores/ui.store";

/** DASHBOARD_REFRESH_MIN = 5: admin numbers refresh every 5 minutes; nothing is live-streamed (AP 12.2). */
const FIVE_MINUTES = 5 * 60_000;

/** The API answers 503 DB_UNREACHABLE when the panel database is down (AP 13). */
function trackDatabase(err: unknown) {
  const down = err instanceof ApiError && err.status === 503 && err.code === "DB_UNREACHABLE";
  if (down) useUiStore.getState().setDatabaseDown(true);
}

function clearDatabaseFlag() {
  if (useUiStore.getState().databaseDown) useUiStore.getState().setDatabaseDown(false);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError: trackDatabase, onSuccess: clearDatabaseFlag }),
        mutationCache: new MutationCache({ onError: trackDatabase, onSuccess: clearDatabaseFlag }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchInterval: FIVE_MINUTES,
            refetchOnWindowFocus: false,
            retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
          },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
