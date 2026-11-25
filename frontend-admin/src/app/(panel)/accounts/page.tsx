"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, Select, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useAccountList } from "@/features/accounts/hooks/use-accounts";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { COUNTRY_NAME } from "@/constants/geo";
import { formatDate } from "@/lib/format";
import type { AccountState, AccountSummary } from "@/types/account";

const columns: Column<AccountSummary>[] = [
  { key: "name", header: "Account", primary: true, cell: (a) => (<div><p className="font-medium text-ink">{a.displayName}</p><p className="text-caption">{a.id}</p></div>) },
  { key: "contact", header: "Phone · email", cell: (a) => (<div className="text-sm"><p>{a.phone}</p><p className="text-caption">{a.email}</p></div>) },
  { key: "city", header: "City", cell: (a) => `${a.city}, ${COUNTRY_NAME[a.countryCode] ?? a.countryCode}`, hideable: true },
  { key: "listing", header: "Listing", cell: (a) => a.listingName ?? <span className="text-muted">None</span>, hideable: true },
  { key: "plan", header: "Plan", cell: (a) => a.plan, hideable: true },
  { key: "state", header: "State", cell: (a) => <StateBadge state={a.state} /> },
  { key: "created", header: "Joined", cell: (a) => formatDate(a.createdAt), sortValue: (a) => a.createdAt, hideable: true },
];

export default function AccountsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [state, setState] = useState<AccountState | "">("");
  const debounced = useDebounced(q);
  const paging = useCursor();
  const filters = { q: debounced || undefined, state: state || undefined };
  const query = useAccountList(filters, paging.cursor);

  return (
    <RequirePermission permission="INVESTIGATE">
      <PageHeader title="Accounts" description="Opening an account is logged as investigation access. Admins never delete an account, change a plan, a phone or a marketing choice." />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(a) => a.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(a) => router.push(`/accounts/${a.id}`)}
        caption="Accounts"
        empty={{ title: "No accounts match", description: "Try a phone number, email, name, account ID or city." }}
        toolbar={
          <>
            <SearchBox label="accounts" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Name, phone, email, account ID, city" />
            <Select aria-label="State" value={state} onChange={(e) => { setState(e.target.value as AccountState | ""); paging.reset(); }} className="w-40">
              <option value="">All states</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="deletion_pending">Deletion pending</option>
            </Select>
          </>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} accounts · page ${paging.page}` : undefined,
        }}
      />
    </RequirePermission>
  );
}
