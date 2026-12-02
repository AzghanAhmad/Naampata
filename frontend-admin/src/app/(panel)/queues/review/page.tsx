"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Button } from "@/components/ui";
import { useReviewQueue } from "@/features/moderation/hooks/use-queues";
import { ReviewCard } from "@/features/moderation/components/review-card";
import { ReviewFiltersBar } from "@/features/moderation/components/review-filters";
import type { ReviewFilters } from "@/types/moderation";

export default function ReviewQueuePage() {
  const [filters, setFilters] = useState<ReviewFilters>({ page: 1 });
  const query = useReviewQueue(filters);
  return (
    <RequirePermission permission="report.read">
      <PageHeader title="Review Queue" description="Reports from people and posts waiting for approval (offers, events, auctions, opportunities), oldest first. One item, one decision. Each decision needs a reason and is logged." />
      <div className="space-y-4">
        <ReviewFiltersBar value={filters} onChange={setFilters} />
        <QueryBoundary
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={{ title: "Queue is clear", description: "Nothing matches these filters.", icon: <ClipboardCheck className="h-6 w-6" /> }}
        >
          {(data) => (
            <div className="space-y-4">
              <p className="text-meta">
                {data.total} {data.total === 1 ? "item" : "items"} · page {data.page} of {data.totalPages}
              </p>
              {data.items.map((item) => (
                <ReviewCard key={item.id} item={item} />
              ))}
              {data.totalPages > 1 && (
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" disabled={data.page <= 1 || query.isFetching} onClick={() => setFilters({ ...filters, page: data.page - 1 })}>
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={data.page >= data.totalPages || query.isFetching} onClick={() => setFilters({ ...filters, page: data.page + 1 })}>
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </QueryBoundary>
      </div>
    </RequirePermission>
  );
}
