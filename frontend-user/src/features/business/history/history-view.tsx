"use client";

import { Card, CardSkeleton, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateTime } from "@/lib/format";
import { useListingHistory } from "../hooks/use-business";

export function HistoryView() {
  const q = useListingHistory();
  return (
    <>
      <PageHeader title="Listing history" description="Changes to your listing. Changes made by our team show as NAAMPATA team." breadcrumbs={[{ label: "Settings", href: "/account/business/settings" }, { label: "History" }]} />
      {q.isPending ? <CardSkeleton lines={5} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.length === 0 ? <EmptyState title="No history yet" /> : (
        <Card className="divide-y divide-line">
          {[...q.data].sort((a, b) => b.at.localeCompare(a.at)).map((h) => (
            <div key={h.id} className="flex flex-wrap justify-between gap-2 px-5 py-3.5">
              <div><p className="font-medium">{h.title}</p>{h.detail && <p className="text-meta">{h.detail}</p>}</div>
              <p className="text-caption">{h.actor} · {formatDateTime(h.at)}</p>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
