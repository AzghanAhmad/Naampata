"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, Select, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useOfferList } from "@/features/offers/hooks/use-offers";
import { OfferRowActions } from "@/features/offers/components/offer-actions";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { formatDate } from "@/lib/format";
import type { OfferRow, OfferStatus } from "@/types/offer";

const STATUSES: OfferStatus[] = ["PENDING", "LIVE", "SCHEDULED", "DRAFT", "REMOVED", "CANCELLED", "ENDED"];

const columns: Column<OfferRow>[] = [
  {
    key: "title",
    header: "Offer",
    primary: true,
    cell: (o) => (
      <div className="flex items-center gap-3">
        {o.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={o.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
        ) : null}
        <div className="min-w-0">
          <p className="font-medium">{o.title}</p>
          {o.reason && <p className="text-caption">{o.reason}</p>}
          {o.heldReason && <p className="text-caption">Held by automatic check: {o.heldReason}</p>}
        </div>
      </div>
    ),
  },
  { key: "business", header: "Business", cell: (o) => o.businessName },
  { key: "scope", header: "Scope", cell: (o) => o.scope, hideable: true },
  { key: "status", header: "Status", cell: (o) => <StateBadge state={o.status} /> },
  { key: "dates", header: "Dates", cell: (o) => (o.startsAt ? `${formatDate(o.startsAt)} – ${o.endsAt ? formatDate(o.endsAt) : "open"}` : "—"), hideable: true },
  { key: "payment", header: "Payment", cell: (o) => (o.daysBought > 0 ? `Paid · ${o.daysUsed}/${o.daysBought} days used` : "Not paid"), hideable: true },
  { key: "created", header: "Created", cell: (o) => formatDate(o.createdAt), sortValue: (o) => o.createdAt, hideable: true },
  { key: "actions", header: "Actions", cell: (o) => <OfferRowActions offer={o} /> },
];

export default function OffersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<OfferStatus | "">("");
  const debounced = useDebounced(q);
  const paging = useCursor();
  const query = useOfferList({ q: debounced || undefined, status: status || undefined }, paging.cursor);
  return (
    <RequirePermission permission="listing.read">
      <PageHeader title="Offers" description="Offers that businesses post. An offer is public only after approval and while it has paid days." />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(o) => o.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Offers"
        empty={{ title: "No offers match", description: "Try another search or status." }}
        toolbar={
          <>
            <SearchBox label="offers" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Offer title or business name" />
            <Select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value as OfferStatus | ""); paging.reset(); }} className="w-40">
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
            </Select>
          </>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} offers · page ${paging.page}` : undefined,
        }}
      />
    </RequirePermission>
  );
}
