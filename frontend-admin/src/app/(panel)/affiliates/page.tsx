"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { DataTable, Select, Tabs, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useAffiliateList, useAffiliateSummary } from "@/features/affiliates/hooks/use-affiliates";
import { pkr } from "@/features/affiliates/format";
import { useDebounced } from "@/hooks/use-debounced";
import { formatDate } from "@/lib/format";
import type { AffiliateRow, AffiliateState } from "@/types/affiliate";

const columns: Column<AffiliateRow>[] = [
  { key: "code", header: "Code", primary: true, cell: (a) => (<div><p className="font-mono text-[13px] font-medium">{a.code}</p><p className="text-caption">{a.accountName}</p></div>), sortValue: (a) => a.code },
  {
    key: "state",
    header: "State",
    cell: (a) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <StateBadge state={a.state} />
        {a.stopKind && <span className="text-caption">{a.stopKind}</span>}
      </div>
    ),
  },
  { key: "joined", header: "Joined", cell: (a) => formatDate(a.joinedAt), sortValue: (a) => a.joinedAt, hideable: true },
  { key: "referrals", header: "Referrals", cell: (a) => <span className="tabular-nums">{a.referrals}</span>, sortValue: (a) => a.referrals },
  { key: "earned", header: "Earned", cell: (a) => <span className="tabular-nums">{pkr(a.earned)}</span>, sortValue: (a) => a.earned },
  { key: "paid", header: "Paid", cell: (a) => <span className="tabular-nums">{pkr(a.paid)}</span>, sortValue: (a) => a.paid, hideable: true },
  { key: "strikes", header: "Strikes (12 months)", cell: (a) => <span className="tabular-nums">{a.strikes12m}</span>, sortValue: (a) => a.strikes12m },
];

type Scope = "month" | "all";

function CounterTile({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <p className="text-caption">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value ?? "…"}</p>
      {hint && <p className="text-caption">{hint}</p>}
    </div>
  );
}

/** AF 11.3 screen 1 and the AF 12.2 summary strip. Money figures are Super Admin only (AP 12.1.1). */
export default function AffiliatesPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [state, setState] = useState<AffiliateState | "">("");
  const [scope, setScope] = useState<Scope>("month");
  const debounced = useDebounced(q);
  const query = useAffiliateList({ q: debounced || undefined, state: state || undefined });
  const summary = useAffiliateSummary(scope);
  const s = summary.data;

  return (
    <RequirePermission permission="VIEW_AFFILIATES">
      <PageHeader title="Affiliates" description="One row per affiliate. CNIC and IBAN are always shown masked here. Search by code, phone or a full CNIC typed in." />
      <Tabs<Scope> className="mb-3" value={scope} onChange={setScope} items={[{ value: "month", label: "This month" }, { value: "all", label: "All time" }]} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <CounterTile label="Active affiliates" value={s?.activeAffiliates} />
        <CounterTile label="New affiliates" value={s?.newAffiliates} />
        <CounterTile label="Referred sign-ups" value={s?.referredSignups} />
        <CounterTile label="Referred first payments" value={s?.referredFirstPayments} />
        <CounterTile label="Strikes" value={s?.strikes} />
        <CounterTile label="Fake marks" value={s?.fakeMarks} />
        <CounterTile label="Removals" value={s?.removals} />
        <CounterTile label="Appeals won / lost" value={s ? `${s.appealsWon} / ${s.appealsLost}` : undefined} />
        {s && (s.money ? (
          <>
            <CounterTile label="Commission earned" value={pkr(s.money.commissionEarned)} />
            <CounterTile label="Paid out (gross)" value={pkr(s.money.paidGross)} />
            <CounterTile label="Tax deducted" value={pkr(s.money.paidTax)} />
            <CounterTile label="Paid out (net)" value={pkr(s.money.paidNet)} />
            <CounterTile label="Reversals before payout" value={s.money.reversalsBeforePayout} />
          </>
        ) : (
          <CounterTile label="Money figures" value="Locked" hint="Super Admin only" />
        ))}
      </div>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(a) => a.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(a) => router.push(`/affiliates/${a.id}`)}
        caption="Affiliates"
        empty={{ title: "No affiliate matches", description: "Try another code, phone or state." }}
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-2">
            <div className="min-w-60 flex-1"><SearchBox label="affiliates" value={q} onChange={setQ} placeholder="Code, phone, or full CNIC" /></div>
            <Select aria-label="State" className="w-40" value={state} onChange={(e) => setState(e.target.value as AffiliateState | "")}>
              <option value="">All states</option>
              {(["Pending", "Active", "Stopped", "Removed", "Left"] as const).map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </div>
        }
      />
    </RequirePermission>
  );
}
