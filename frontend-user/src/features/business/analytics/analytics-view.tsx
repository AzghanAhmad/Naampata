"use client";

import { Card, CardBody, CardHeader, DataTable, type Column } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatNumber } from "@/lib/format";
import { ITEM_LABELS, type ItemStats } from "@/types/item";
import { useItems, useItemStats, useMyListing, useResponseStats } from "../hooks/use-business";
import { StatTotals } from "../components/stat-totals";
import { StatTile } from "../components/primitives";

type Row = ItemStats & { title: string; kind: string };

const num = (k: keyof ItemStats, header: string): Column<Row> => ({ key: k, header, cell: (r) => formatNumber(r[k] as number), sortValue: (r) => r[k] as number, className: "text-right tabular-nums" });

const columns: Column<Row>[] = [
  { key: "title", header: "Item", primary: true, cell: (r) => <span className="font-medium">{r.title}</span>, sortValue: (r) => r.title },
  { key: "kind", header: "Type", cell: (r) => r.kind },
  num("views", "Views"), num("saves", "Saves"), num("shares", "Shares"), num("contacts", "Contacts"),
];

/** BL 9.26 / 12.1: response time (public) and rate (private) on every plan; follower count is public (BL 4A.3.11). */
function ResponseAndFollowers() {
  const r = useResponseStats();
  const l = useMyListing();
  return (
    <Card>
      <CardHeader title="Responses and followers" description="Rolling 30 days. No figure is shown until you have 5 new chats or request leads." />
      <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Response time" value={r.data?.medianMinutes == null ? "—" : `${r.data.medianMinutes} min`} hint="Public" />
        {/* TODO(spec): BL 12.2 bans percentages for the four counts; BL 9.26.2 defines the rate as a ratio but not its display format. */}
        <StatTile label="Response rate" value={r.data?.ratePercent == null ? "—" : `${r.data.ratePercent}%`} hint="Private to you" />
        <StatTile label="Followers" value={l.data ? formatNumber(l.data.counts.followers) : "—"} hint="Public count" />
      </CardBody>
    </Card>
  );
}

/** BL 12.1–12.2: whole-number totals only. No charts, trends, rank or search terms (BL 12.5, 12.12.4). */
export function AnalyticsView() {
  const items = useItems();
  const stats = useItemStats();
  const rows: Row[] | undefined = stats.data && items.data
    ? stats.data.map((s) => {
        const i = items.data.find((x) => x.id === s.itemId);
        return { ...s, title: i?.title ?? "—", kind: i ? ITEM_LABELS[i.kind].singular : "—" };
      })
    : undefined;
  return (
    <>
      <PageHeader title="Analytics" description="Simple totals for your listing and each item." />
      <div className="space-y-6">
        <Card><CardHeader title="Listing" /><CardBody><StatTotals /></CardBody></Card>
        <ResponseAndFollowers />
        <Card className="overflow-hidden">
          <CardHeader title="Per item" description="All-time totals." />
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.itemId} loading={stats.isPending || items.isPending} error={stats.isError || items.isError} onRetry={() => { stats.refetch(); items.refetch(); }} empty={{ title: "No items yet" }} />
        </Card>
      </div>
    </>
  );
}
