"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, Select, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useItemList } from "@/features/items/hooks/use-items";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { FEATURE_LABELS } from "@/constants/geo";
import { formatDate } from "@/lib/format";
import type { ItemSummary, ItemType } from "@/types/item";

const TYPES: ItemType[] = ["offer", "event", "auction", "request", "opportunity", "review"];

const columns: Column<ItemSummary>[] = [
  { key: "title", header: "Item", primary: true, cell: (i) => (<div><p className="font-medium">{i.title}</p><p className="text-caption">{i.id}</p></div>) },
  { key: "type", header: "Type", cell: (i) => FEATURE_LABELS[i.type] },
  { key: "listing", header: "Listing", cell: (i) => i.listingName ?? <span className="text-muted">—</span>, hideable: true },
  { key: "visibility", header: "Visibility", cell: (i) => <StateBadge state={i.visibility} /> },
  { key: "days", header: "Days left", cell: (i) => <span className="tabular-nums">{i.daysLeft}</span>, sortValue: (i) => i.daysLeft, hideable: true },
  { key: "created", header: "Created", cell: (i) => formatDate(i.createdAt), sortValue: (i) => i.createdAt, hideable: true },
];

export default function ItemsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [type, setType] = useState<ItemType | "">("");
  const debounced = useDebounced(q);
  const paging = useCursor();
  const query = useItemList({ q: debounced || undefined, type: type || undefined }, paging.cursor);
  return (
    <RequirePermission permission="INVESTIGATE">
      <PageHeader title="Items" description="Offers, Events, Auctions, Requests, Opportunities and Reviews. Opening an item is logged." />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(i) => i.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(i) => router.push(`/items/${i.id}`)}
        caption="Items"
        empty={{ title: "No items match" }}
        toolbar={
          <>
            <SearchBox label="items" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Item title, item ID, listing" />
            <Select aria-label="Type" value={type} onChange={(e) => { setType(e.target.value as ItemType | ""); paging.reset(); }} className="w-44">
              <option value="">All types</option>
              {TYPES.map((t) => <option key={t} value={t}>{FEATURE_LABELS[t]}</option>)}
            </Select>
          </>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} items · page ${paging.page}` : undefined,
        }}
      />
    </RequirePermission>
  );
}
