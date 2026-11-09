"use client";

import Link from "next/link";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, type Column } from "@/components/ui";
import { useWatchList } from "@/features/moderation/hooks/use-queues";
import { formatDateTime } from "@/lib/format";
import type { WatchEntry } from "@/types/moderation";

const columns: Column<WatchEntry>[] = [
  { key: "pattern", header: "Pattern", primary: true, cell: (r) => <span className="font-medium">{r.pattern}</span> },
  { key: "source", header: "Rule", cell: (r) => r.source },
  { key: "target", header: "About", cell: (r) => <Link href={r.targetHref} className="font-medium text-navy-700 hover:text-brand-700">{r.targetLabel}</Link> },
  { key: "at", header: "Detected", cell: (r) => formatDateTime(r.detectedAt), sortValue: (r) => r.detectedAt },
];

/** AP 4.2 point 10: read-only patterns, no action button — act from the detail page. */
export default function WatchListPage() {
  const query = useWatchList();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader title="Watch List" description="Auto-flag patterns, read-only. To act, open the detail page." />
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        empty={{ title: "No patterns flagged", description: "Nothing on the watch list right now." }}
        caption="Watch list"
        toolbar={<span className="flex items-center gap-2 text-meta"><Eye className="h-4 w-4" aria-hidden /> Read-only</span>}
      />
    </RequirePermission>
  );
}
