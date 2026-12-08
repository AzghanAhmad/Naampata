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
import { formatPhoneDisplay } from "@/lib/phone";
import type { AccountState, AccountSummary } from "@/types/account";

const columns: Column<AccountSummary>[] = [
  { key: "name", header: "Account", primary: true, cell: (a) => (<div><p className="font-medium text-ink">{a.displayName}</p><p className="text-caption">{a.id}</p></div>) },
  { key: "contact", header: "Email · phone", cell: (a) => (<div className="text-sm"><p>{a.email}</p><p className="text-caption">{a.phone ? formatPhoneDisplay(a.phone, a.countryCode ?? undefined) : "No phone"}</p></div>) },
  { key: "country", header: "Country", cell: (a) => (a.countryCode ? (COUNTRY_NAME[a.countryCode] ?? a.countryCode) : <span className="text-muted">—</span>), hideable: true },
  { key: "state", header: "State", cell: (a) => <StateBadge state={a.state} /> },
  { key: "login", header: "Last sign-in", cell: (a) => formatDate(a.lastLoginAt), hideable: true },
  { key: "created", header: "Joined", cell: (a) => formatDate(a.createdAt), hideable: true },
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
    <RequirePermission permission="user.read">
      <PageHeader title="Accounts" description="Opening an account is logged as investigation access. Admins never delete an account or change an email, a phone or a marketing choice." />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(a) => a.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(a) => router.push(`/accounts/${a.id}`)}
        caption="Accounts"
        empty={{ title: "No accounts match", description: "Try an email or a name." }}
        toolbar={
          <>
            <SearchBox label="accounts" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Name or email" />
            <Select aria-label="State" value={state} onChange={(e) => { setState(e.target.value as AccountState | ""); paging.reset(); }} className="w-40">
              <option value="">All states</option>
              <option value="active">Active</option>
              <option value="unverified">Unverified</option>
              <option value="restricted">Restricted</option>
              <option value="suspended">Suspended</option>
              <option value="deletion_pending">Deletion pending</option>
              <option value="deleted">Deleted</option>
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
