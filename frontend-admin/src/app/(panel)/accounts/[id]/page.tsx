"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { Card, CardHeader, CursorPagination, ErrorState, Notice, Skeleton, Tabs } from "@/components/ui";
import { useAccount, useAccountActivity } from "@/features/accounts/hooks/use-accounts";
import { AccountOverview } from "@/features/accounts/components/account-overview";
import { HistoryList } from "@/features/accounts/components/account-records";
import { AccountActions } from "@/features/accounts/components/account-actions";
import { useCursor } from "@/hooks/use-cursor";
import { errorMessage } from "@/lib/api-client";

type Tab = "overview" | "history";

function History({ accountId }: { accountId: string }) {
  const paging = useCursor();
  const query = useAccountActivity(accountId, paging.cursor);
  return (
    <Card>
      <CardHeader title="History" description="Every audit row that mentions this account, newest first." />
      {query.isPending ? (
        <div className="space-y-3 p-5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : query.isError ? (
        <ErrorState description={errorMessage(query.error)} onRetry={() => query.refetch()} />
      ) : (
        <>
          <HistoryList rows={query.data.history} />
          {(paging.hasPrevious || query.data.nextCursor) && (
            <div className="border-t border-line">
              <CursorPagination
                hasPrevious={paging.hasPrevious}
                hasNext={Boolean(query.data.nextCursor)}
                onPrevious={paging.previous}
                onNext={() => paging.next(query.data.nextCursor)}
                loading={query.isFetching}
                summary={`${query.data.total} rows · page ${paging.page}`}
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("overview");
  const query = useAccount(id);

  return (
    <RequirePermission permission="user.read">
      <QueryBoundary query={query}>
        {(account) => (
          <>
            <PageHeader
              back={{ href: "/accounts", label: "Accounts" }}
              title={<span className="flex flex-wrap items-center gap-3">{account.displayName} <StateBadge state={account.state} /></span>}
              description={account.id}
            />
            <Notice tone="info" className="mb-5">This open is logged as investigation access. It does not appear in the person&rsquo;s History.</Notice>
            <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
              <div className="min-w-0 space-y-6">
                <Tabs<Tab> value={tab} onChange={setTab} items={[{ value: "overview", label: "Overview" }, { value: "history", label: "History" }]} />
                {tab === "overview" && <AccountOverview account={account} />}
                {tab === "history" && <History accountId={account.id} />}
              </div>
              <div className="space-y-4">
                <AccountActions account={account} />
              </div>
            </div>
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
