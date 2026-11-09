"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useReviewQueue } from "@/features/moderation/hooks/use-queues";
import { ReviewCard } from "@/features/moderation/components/review-card";
import { ReviewFiltersBar } from "@/features/moderation/components/review-filters";
import type { ReviewFilters } from "@/types/moderation";

export default function ReviewQueuePage() {
  const [filters, setFilters] = useState<ReviewFilters>({});
  const query = useReviewQueue(filters);
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader
        title="Review Queue"
        description="One queue for every feature, oldest first. Copyright complaints from the /copyright form sit at the top whatever their weight. One item, one decision."
      />
      <div className="space-y-4">
        <ReviewFiltersBar value={filters} onChange={setFilters} />
        <QueryBoundary
          query={query}
          isEmpty={(d) => d.length === 0}
          empty={{ title: "Queue is clear", description: "No reported items match these filters.", icon: <ClipboardCheck className="h-6 w-6" /> }}
        >
          {(items) => (
            <div className="space-y-4">
              <p className="text-meta">{items.length} open {items.length === 1 ? "item" : "items"}</p>
              {items.map((item) => (
                <ReviewCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </QueryBoundary>
      </div>
    </RequirePermission>
  );
}
