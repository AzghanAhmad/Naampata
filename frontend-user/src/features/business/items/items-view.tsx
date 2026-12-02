"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, ButtonLink, Card, CardSkeleton, DataTable, EmptyState, ErrorState, Tabs, type Column } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateTime } from "@/lib/format";
import { computeVisibleUntil } from "@/features/items/lib/time";
import { ITEM_LABELS, REACH_BADGE, type ItemBase, type ItemKind } from "@/types/item";
import { useItems } from "../hooks/use-business";
import { ItemActions } from "./item-actions";
import { itemHref } from "./item-paths";
import { itemStatusBadge, STATE_GROUPS } from "./item-rules";
import { MediaImg } from "@/components/media-img";

const KINDS: ItemKind[] = ["OFFER", "EVENT", "AUCTION", "OPPORTUNITY"];
const START_LABEL: Record<ItemKind, string> = { OFFER: "Deal starts", EVENT: "Event starts", AUCTION: "Auction starts", OPPORTUNITY: "Visible from" };

const visibleUntil = (i: ItemBase) => i.visibleUntil ?? (i.state === "LIVE" || i.state === "SCHEDULED" ? computeVisibleUntil(i) : undefined);

function columns(kind: ItemKind): Column<ItemBase>[] {
  return [
    {
      key: "title",
      header: "Title",
      primary: true,
      cell: (i) => (
        <div className="flex min-w-0 items-center gap-3">
          {i.images[0] ? (
            <MediaImg src={i.images[0]} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
          ) : null}
          <div className="min-w-0">
          <Link href={itemHref(i.kind, i.id)} className="font-medium text-ink hover:underline">{i.title || "Untitled draft"}</Link>
          {i.removal && <p className="mt-0.5 text-caption text-danger">{i.removal.reason}</p>}
          {i.state === "PENDING" && i.checkFailure && <p className="mt-0.5 text-caption text-danger">{i.checkFailure.reason}</p>}
          {i.appealSubmittedAt && <p className="mt-0.5 text-caption">Appeal sent</p>}
          </div>
        </div>
      ),
      sortValue: (i) => i.title,
    },
    { key: "state", header: "State", cell: (i) => { const b = itemStatusBadge(i); return <Badge tone={b.tone}>{b.label}</Badge>; } },
    { key: "starts", header: START_LABEL[kind], cell: (i) => { const s = kind === "OPPORTUNITY" ? i.visibleFrom : i.startsAt; return s ? formatDateTime(s) : "—"; }, sortValue: (i) => i.startsAt ?? i.visibleFrom },
    { key: "until", header: "Visible until", cell: (i) => { const v = visibleUntil(i); return v ? formatDateTime(v) : "—"; } },
    { key: "days", header: "Days left", cell: (i) => i.daysLeft, sortValue: (i) => i.daysLeft },
    { key: "reach", header: "Reach", cell: (i) => (i.reach.place ? `${REACH_BADGE[i.reach.level]} · ${i.reach.place}` : "Pick a place") },
  ];
}

/** AU 4.4: the owner's list, grouped by state in a fixed order. */
export function ItemsView({ fixedKind }: { fixedKind?: ItemKind } = {}) {
  const [picked, setKind] = useState<ItemKind>("AUCTION");
  const kind = fixedKind ?? picked;
  const q = useItems(kind);
  const label = ITEM_LABELS[kind];
  const newHref = fixedKind ? `/account/business/${ITEM_LABELS[kind].segment}/new` : `/account/business/items/new?kind=${kind}`;
  return (
    <>
      <PageHeader
        title={fixedKind ? `Your ${ITEM_LABELS[kind].plural.toLowerCase()}` : "Offers, events, auctions & opportunities"}
        description="You pay only for the days each one is shown. Days are bought in the NAAMPATA app."
        actions={<ButtonLink href={newHref}><Plus className="h-4 w-4" />New {label.noun}</ButtonLink>}
      />
      {!fixedKind && <Tabs className="mb-4" items={KINDS.map((k) => ({ value: k, label: ITEM_LABELS[k].plural }))} value={kind} onChange={setKind} />}
      {q.isPending ? (
        <CardSkeleton lines={6} />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <Card><EmptyState title={`No ${label.plural.toLowerCase()} yet`} description="Create one to reach more customers." action={<ButtonLink href={newHref} size="sm">Create</ButtonLink>} /></Card>
      ) : (
        <div className="space-y-6">
          {STATE_GROUPS.map((g) => {
            const rows = q.data.filter((i) => i.state === g.state);
            if (!rows.length) return null;
            return (
              <section key={g.state} aria-labelledby={`grp-${g.state}`} className="animate-rise">
                <h2 id={`grp-${g.state}`} className="mb-2 text-card-title">{g.label} <span className="text-meta">({rows.length})</span></h2>
                <Card className="overflow-hidden">
                  <DataTable columns={columns(kind)} rows={rows} rowKey={(i) => i.id} rowActions={(i) => <ItemActions item={i} compact />} caption={`${g.label} ${label.plural.toLowerCase()}`} />
                </Card>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
