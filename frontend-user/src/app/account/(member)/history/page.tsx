"use client";

import { useState } from "react";
import Link from "next/link";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Banknote, ChevronRight, PenLine, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button, Card, EmptyState, ErrorState, LoadMore, Tabs, TableSkeleton } from "@/components/ui";
import { userService } from "@/services/user.service";
import { AL_TEXT } from "@/constants/auth";
import { formatDateTime } from "@/lib/format";
import type { HistoryEntry, HistoryFilter, HistoryGroup } from "@/types/user";

/** AL 4.8 / Rulebook 9.8.11 filter chips. "Changes" holds the Account and Own posts groups. */
const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "SECURITY", label: "Security" },
  { value: "MONEY", label: "Money" },
  { value: "SAFETY", label: "Safety" },
  { value: "CHANGES", label: "Changes" },
];

const ICON: Record<HistoryGroup, React.ReactNode> = {
  SECURITY: <ShieldCheck className="h-4 w-4" aria-hidden />,
  MONEY: <Banknote className="h-4 w-4" aria-hidden />,
  SAFETY: <ShieldAlert className="h-4 w-4" aria-hidden />,
  ACCOUNT: <PenLine className="h-4 w-4" aria-hidden />,
  OWN_POSTS: <PenLine className="h-4 w-4" aria-hidden />,
};

/**
 * AL 4.8 History: the account's own record of changes (Rulebook 9.8). Newest first, 50 per page.
 * Nothing here can be edited, deleted, cleared or exported by itself; the full History is in
 * Download my data (Rulebook 11.8.1).
 */
export default function HistoryPage() {
  const [filter, setFilter] = useState<HistoryFilter>("ALL");
  const history = useInfiniteQuery({
    queryKey: ["history", filter],
    queryFn: ({ pageParam }) => userService.history(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const rows = history.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader title="History" description={AL_TEXT.historyIntro} />
      <Tabs variant="pill" className="mb-4 w-fit max-w-full" items={FILTERS} value={filter} onChange={setFilter} />
      <Card>
        {history.isLoading ? (
          <TableSkeleton rows={5} cols={2} />
        ) : history.isError ? (
          <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
            <p className="text-meta">{AL_TEXT.historyError}</p>
            <Button variant="outline" className="mt-4" onClick={() => history.refetch()}>
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={AL_TEXT.historyEmpty} />
        ) : (
          <ol className="divide-y divide-line">
            {rows.map((h) => (
              <li key={h.id}>
                <HistoryRow row={h} />
              </li>
            ))}
          </ol>
        )}
        {history.isFetchNextPageError && <ErrorState title={AL_TEXT.historyError} description="" onRetry={() => history.fetchNextPage()} />}
        <LoadMore hasMore={!!history.hasNextPage} loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()} />
      </Card>
    </>
  );
}

/** Rulebook 9.8.3 fields. Tapping opens the item, appeal or notification where one exists; otherwise nothing happens. */
function HistoryRow({ row }: { row: HistoryEntry }) {
  const body = (
    <div className="flex gap-4 px-5 py-4">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">{ICON[row.group]}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{row.event}</p>
        <p className="text-caption">{row.target}</p>
        {(row.oldValue || row.newValue) && (
          <p className="mt-0.5 text-caption">
            {row.oldValue && <span className="line-through">{row.oldValue}</span>}
            {row.oldValue && row.newValue && " → "}
            {row.newValue && <span className="text-ink">{row.newValue}</span>}
          </p>
        )}
        {row.reason && <p className="mt-0.5 text-caption">{row.reason}</p>}
        <p className="mt-0.5 text-caption">
          {formatDateTime(row.at)} · {row.doneBy}
          {row.platform && ` · ${row.platform}`}
        </p>
      </div>
      {row.link && <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted" aria-hidden />}
    </div>
  );
  return row.link ? (
    <Link href={row.link} className="block hover:bg-canvas">
      {body}
    </Link>
  ) : (
    body
  );
}
