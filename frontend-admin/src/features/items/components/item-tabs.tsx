"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { formatDate, formatDateTime } from "@/lib/format";
import type { DaysLedgerKind, ItemDetail } from "@/types/item";

/** Every saved version, newest first. Each opens to show its fields. */
export function ItemVersions({ item }: { item: ItemDetail }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Card>
      <CardHeader title="Versions" description="One version is saved when the post is created and on every change." />
      {item.versions.length === 0 ? (
        <EmptyState title="No versions saved" />
      ) : (
        <ul className="divide-y divide-line">
          {item.versions.map((v) => (
            <li key={v.version} className="px-5 py-3 text-sm">
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={open === v.version} onClick={() => setOpen(open === v.version ? null : v.version)}>
                <span><strong>Version {v.version}</strong>{v.by ? ` · ${v.by}` : ""}</span>
                <span className="text-caption">{formatDateTime(v.at)}</span>
              </button>
              {open === v.version && <KeyValues className="mt-3" rows={v.fields} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const LEDGER_LABEL: Record<DaysLedgerKind, string> = { bought: "Bought", used: "Used", paused: "Paused", added_back: "Added back", admin_added: "Added by admin", admin_removed: "Removed by admin" };

/** Bought, used, paused and added-back days, newest first, with the balance. */
export function ItemDaysLedger({ item }: { item: ItemDetail }) {
  return (
    <Card>
      <CardHeader title="Days ledger" description={item.daysBalance ? `${item.daysBalance.bought} bought, ${item.daysBalance.used} used, ${item.daysBalance.remaining} left` : undefined} />
      {item.ledger.length === 0 ? (
        <EmptyState title="No days recorded" />
      ) : (
        <ul className="divide-y divide-line">
          {item.ledger.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
              <span><strong>{LEDGER_LABEL[e.kind]}</strong> · {e.days} {e.days === 1 ? "day" : "days"}{e.note ? ` · ${e.note}` : ""}{e.by ? ` · ${e.by}` : ""}</span>
              <span className="text-caption">{formatDateTime(e.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const count = (n: number | null | undefined) => (n === null || n === undefined ? "Not recorded yet" : n.toLocaleString());

/** The numbers of this one item, not of its business. */
export function ItemNumbers({ item }: { item: ItemDetail }) {
  const n = item.numbers;
  return (
    <Card>
      <CardHeader title="Numbers" description="This item only." />
      <CardBody>
        <KeyValues
          columns={3}
          rows={[
            { label: "Views", value: count(n.views) },
            { label: "Views, last 30 days", value: count(n.views30d) },
            { label: "Saves", value: count(n.saves) },
            { label: "Contacts", value: count(n.contacts) },
            { label: "Shares", value: count(n.shares) },
            { label: "Chats", value: count(n.chats) },
          ]}
        />
      </CardBody>
    </Card>
  );
}

/** Who saved the item: display name and date only, never an email. */
export function ItemSavedBy({ item }: { item: ItemDetail }) {
  const rows = item.savedBy ?? [];
  return (
    <Card>
      <CardHeader title="Saved by" description={`${item.savedByCount} ${item.savedByCount === 1 ? "person" : "people"}`} />
      {rows.length === 0 ? (
        <EmptyState title="Nobody has saved this item" />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((p) => (
            <li key={p.accountId} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
              <Link href={`/accounts/${p.accountId}`} className="font-medium text-navy-700 hover:text-brand-700">{p.displayName}</Link>
              <span className="text-caption">{formatDate(p.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
