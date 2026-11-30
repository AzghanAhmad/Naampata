"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, Select, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useListingList } from "@/features/listings/hooks/use-listings";
import { ListingRowActions } from "@/features/listings/components/listing-actions";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { COUNTRY_NAME } from "@/constants/geo";
import { formatDate } from "@/lib/format";
import type { ListingState, ListingSummary } from "@/types/listing";

const STATES: ListingState[] = ["Pending", "Live", "Suspended", "Rejected", "Dormant", "Deactivated", "Draft", "Deleted"];

const columns: Column<ListingSummary>[] = [
  { key: "name", header: "Listing", primary: true, cell: (l) => (<div><p className="font-medium">{l.name}</p><p className="text-caption">{l.id}</p></div>) },
  { key: "owner", header: "Owner", cell: (l) => l.ownerName },
  { key: "category", header: "Category", cell: (l) => l.category, hideable: true },
  { key: "city", header: "City", cell: (l) => `${l.city}, ${COUNTRY_NAME[l.countryCode] ?? l.countryCode}`, hideable: true },
  { key: "plan", header: "Plan", cell: (l) => l.plan, hideable: true },
  { key: "state", header: "State", cell: (l) => <StateBadge state={l.state} /> },
  { key: "created", header: "Created", cell: (l) => formatDate(l.createdAt), sortValue: (l) => l.createdAt, hideable: true },
  { key: "actions", header: "Actions", cell: (l) => <ListingRowActions listing={l} /> },
];

export default function ListingsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [state, setState] = useState<ListingState | "">("");
  const debounced = useDebounced(q);
  const paging = useCursor();
  const query = useListingList({ q: debounced || undefined, state: state || undefined }, paging.cursor);
  return (
    <RequirePermission permission="business.read">
      <PageHeader title="Listings" description="Businesses on NAAMPATA. Admins never edit a listing's live words or images (Rulebook 14.9)." />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(l) => l.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(l) => router.push(`/listings/${l.id}`)}
        caption="Listings"
        empty={{ title: "No listings match", description: "Try another search or status." }}
        toolbar={
          <>
            <SearchBox label="listings" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Business name, address name, code or owner email" />
            <Select aria-label="State" value={state} onChange={(e) => { setState(e.target.value as ListingState | ""); paging.reset(); }} className="w-40">
              <option value="">All states</option>
              {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} listings · page ${paging.page}` : undefined,
        }}
      />
    </RequirePermission>
  );
}
