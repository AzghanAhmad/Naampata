import { Star } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { DaysLedgerKind, ItemDetail } from "@/types/item";

const LEDGER_LABEL: Record<DaysLedgerKind, string> = {
  bought: "Bought",
  used: "Used",
  paused: "Paused",
  admin_added: "Admin-added",
  admin_removed: "Admin-removed",
  added_back: "Added back",
};

export function ItemNumbers({ item }: { item: ItemDetail }) {
  const n = item.numbers;
  return (
    <Card>
      <CardHeader title="Item numbers" description="Rulebook 9.2. Who viewed or shared is never recorded." />
      <CardBody>
        <KeyValues
          columns={3}
          rows={[
            { label: "Views", value: formatNumber(n.views) },
            { label: "Impressions", value: formatNumber(n.impressions) },
            { label: "Saves", value: formatNumber(n.saves) },
            { label: "Shares", value: formatNumber(n.shares) },
            { label: "Contacts", value: formatNumber(n.contacts) },
            { label: "Saved by", value: `${formatNumber(item.savedByCount)} accounts` },
          ]}
        />
      </CardBody>
    </Card>
  );
}

/** Rulebook 2.5.10, 2.5.11: every movement of paid days on the item. */
export function DaysLedger({ item }: { item: ItemDetail }) {
  return (
    <Card>
      <CardHeader title="Days ledger" description={`${item.daysLeft} days left`} />
      {item.ledger.length === 0 ? (
        <EmptyState title="No paid days on this item" />
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-xs text-muted uppercase"><tr><th className="px-5 py-2.5 font-medium">When</th><th className="px-5 py-2.5 font-medium">Kind</th><th className="px-5 py-2.5 font-medium">Days</th><th className="px-5 py-2.5 font-medium">Note</th></tr></thead>
          <tbody className="divide-y divide-line">
            {item.ledger.map((l) => (
              <tr key={l.id}>
                <td className="px-5 py-2.5">{formatDateTime(l.at)}</td>
                <td className="px-5 py-2.5"><Badge tone={l.kind === "admin_removed" ? "danger" : l.kind === "admin_added" || l.kind === "added_back" ? "success" : "neutral"}>{LEDGER_LABEL[l.kind]}</Badge></td>
                <td className="px-5 py-2.5 tabular-nums">{l.days}</td>
                <td className="px-5 py-2.5 text-muted">{l.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function ItemVersions({ item }: { item: ItemDetail }) {
  return (
    <div className="space-y-4">
      {[...item.versions].reverse().map((v) => (
        <Card key={v.version}>
          <CardHeader title={`Version ${v.version}`} description={formatDateTime(v.at)} />
          <CardBody><KeyValues rows={v.fields} /></CardBody>
        </Card>
      ))}
    </div>
  );
}

export function ItemReviews({ item }: { item: ItemDetail }) {
  if (!item.reviews) return null;
  return (
    <Card>
      <CardHeader title="Reviews" description="RV 1.3" />
      {item.reviews.length === 0 ? (
        <EmptyState title="No reviews" />
      ) : (
        <ul className="divide-y divide-line">
          {item.reviews.map((r) => (
            <li key={r.id} className="px-5 py-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                {r.author}
                <span className="flex items-center gap-0.5 text-brand-600" aria-label={`${r.rating} of 5`}>
                  {Array.from({ length: r.rating }, (_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />)}
                </span>
              </p>
              <p className="mt-0.5">{r.text}</p>
              <p className="text-caption">{formatDate(r.at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ActionsTaken({ item }: { item: ItemDetail }) {
  return (
    <Card>
      <CardHeader title="Actions taken" />
      {item.actionsTaken.length === 0 ? (
        <EmptyState title="No admin actions yet" />
      ) : (
        <ul className="divide-y divide-line">
          {item.actionsTaken.map((a, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
              <span><strong>{a.action}</strong> · {a.reason} · {a.adminName}</span>
              <span className="text-caption">{formatDateTime(a.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
