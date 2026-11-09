"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";

/** Loading / error / empty states for one query, so every screen handles all three the same way. */
export function QueryBoundary<T>({
  query,
  isEmpty,
  empty,
  skeleton,
  children,
}: {
  query: UseQueryResult<T>;
  isEmpty?: (data: T) => boolean;
  empty?: { title: string; description?: string; icon?: React.ReactNode };
  skeleton?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  if (query.isPending) return <>{skeleton ?? <div className="space-y-4"><CardSkeleton /><CardSkeleton /></div>}</>;
  if (query.isError)
    return (
      <div className="rounded-2xl border border-line bg-surface">
        <ErrorState description={errorMessage(query.error)} onRetry={() => query.refetch()} />
      </div>
    );
  if (isEmpty?.(query.data))
    return (
      <div className="rounded-2xl border border-line bg-surface">
        <EmptyState title={empty?.title ?? "Nothing here"} description={empty?.description} icon={empty?.icon} />
      </div>
    );
  return <>{children(query.data)}</>;
}
