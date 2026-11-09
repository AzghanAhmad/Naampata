import Link from "next/link";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { StateBadge } from "@/components/admin/state-badge";
import { FEATURE_LABELS } from "@/constants/geo";
import { formatDate, formatDateTime } from "@/lib/format";
import type { AccountDetail, HistoryRow } from "@/types/account";

export function SafetyRecords({ account }: { account: AccountDetail }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Violations" description="Each links to the content it concerns." />
        {account.violations.length === 0 ? (
          <EmptyState title="No violations" />
        ) : (
          <ul className="divide-y divide-line">
            {account.violations.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <Link href={v.targetHref} className="font-medium text-navy-700 hover:text-brand-700">{FEATURE_LABELS[v.feature]}: {v.reason}</Link>
                  <p className="text-caption">Rung {v.rung} · {formatDate(v.at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Appeals" />
        {account.appeals.length === 0 ? (
          <EmptyState title="No appeals" />
        ) : (
          <ul className="divide-y divide-line">
            {account.appeals.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>{a.subject}<span className="block text-caption">{formatDate(a.at)}</span></span>
                <StateBadge state={a.state} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="Items" description="Current state of every item on this account." />
        <ul className="divide-y divide-line">
          {account.itemStates.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <Link href={`/items/${i.id}`} className="font-medium text-navy-700 hover:text-brand-700">{FEATURE_LABELS[i.type]}: {i.title}</Link>
              <StateBadge state={i.state} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** NAAMPATA's own purchase log, read-only; receipts belong to the stores (SP 4.4). Not a money report (AP 12.1.1). */
export function PurchaseLog({ account }: { account: AccountDetail }) {
  return (
    <Card>
      <CardHeader title="Purchase log" description="Read-only. Refunds and prices live in the Apple and Google store consoles." />
      {account.purchases.length === 0 ? (
        <EmptyState title="No purchases" />
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-xs text-muted uppercase">
            <tr><th className="px-5 py-2.5 font-medium">Date</th><th className="px-5 py-2.5 font-medium">Product</th><th className="px-5 py-2.5 font-medium">Store</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {account.purchases.map((p) => (
              <tr key={p.id}><td className="px-5 py-2.5">{formatDate(p.date)}</td><td className="px-5 py-2.5">{p.product}</td><td className="px-5 py-2.5">{p.store}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** History rows (Rulebook 9.8.6): the same rows the person sees, with the admin's name in place of "NAAMPATA team". */
export function HistoryList({ rows, showAdminNames = true }: { rows: HistoryRow[]; showAdminNames?: boolean }) {
  if (rows.length === 0) return <EmptyState title="No history yet" />;
  return (
    <ol className="divide-y divide-line">
      {rows.map((h) => (
        <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
          <span>
            {h.text}
            {h.adminName && <span className="text-muted"> · {showAdminNames ? h.adminName : "NAAMPATA team"}</span>}
          </span>
          <time className="text-caption" dateTime={h.at}>{formatDateTime(h.at)}</time>
        </li>
      ))}
    </ol>
  );
}
