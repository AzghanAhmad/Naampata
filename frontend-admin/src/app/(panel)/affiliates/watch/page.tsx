"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { Badge, Button, ButtonLink, DataTable, type Column } from "@/components/ui";
import { AffiliateActionDialog } from "@/features/affiliates/components/action-dialog";
import { useAffiliateAction, useAffiliateReports, useWatchRows } from "@/features/affiliates/hooks/use-affiliates";
import { affiliatesService } from "@/services/affiliates.service";
import { AFFILIATE_REASONS } from "@/constants/affiliates";
import { formatDateTime } from "@/lib/format";
import type { AffiliateReport, WatchRow } from "@/types/affiliate";

const watchColumns: Column<WatchRow>[] = [
  { key: "code", header: "Affiliate code", primary: true, cell: (w) => <span className="font-mono text-[13px] font-medium">{w.code}</span> },
  { key: "rev", header: "Refunds before payout (12 months)", cell: (w) => <span className="tabular-nums">{w.reversals12m} of {w.earnedSales12m} earned sales</span> },
  { key: "rem", header: "Removed businesses", cell: (w) => <span className="tabular-nums">{w.removedBusinesses12m}</span> },
  { key: "why", header: "Why listed", cell: (w) => w.why },
];

function DismissDialog({ report, onClose }: { report: AffiliateReport; onClose: () => void }) {
  const m = useAffiliateAction((v: { reason: string; note: string }) => affiliatesService.dismissReport(report.id, v.reason, v.note), "Report dismissed", onClose);
  return <AffiliateActionDialog title="Dismiss this report" effect="No action is taken against the affiliate. The report stays on record." reasons={AFFILIATE_REASONS.dismissReport} confirmLabel="Dismiss" pending={m.isPending} onClose={onClose} onConfirm={(v) => m.mutate(v)} />;
}

/**
 * AF 11.3 screen 4. Reports about behaviour (AF 6.8) sit here too, so no fifth affiliate screen exists (AP 4.19).
 * A report never stops anyone by itself: an admin opens the affiliate and presses Stop with the kind.
 */
export default function AffiliateWatchPage() {
  const router = useRouter();
  const watch = useWatchRows();
  const reports = useAffiliateReports();
  const [dismiss, setDismiss] = useState<AffiliateReport | null>(null);

  const reportColumns: Column<AffiliateReport>[] = [
    { key: "code", header: "Affiliate code", primary: true, cell: (r) => <span className="font-mono text-[13px] font-medium">{r.code}</span> },
    { key: "cat", header: "Reported for", cell: (r) => (<div><p>{r.category}</p><p className="text-caption">{r.details}</p></div>) },
    { key: "at", header: "Reported", cell: (r) => formatDateTime(r.reportedAt), hideable: true },
    { key: "state", header: "State", cell: (r) => <Badge tone={r.state === "Open" ? "warning" : r.state === "Led to Stop" ? "danger" : "neutral"}>{r.state}</Badge> },
  ];

  return (
    <RequirePermission permission="VIEW_AFFILIATES">
      <PageHeader title="Affiliate watch list" description="Affiliates with many refunds before payout, or many businesses NAAMPATA removed, and reports about how an affiliate behaves. Nothing happens automatically." />
      <div className="space-y-8">
        <DataTable columns={watchColumns} rows={watch.data} rowKey={(w) => w.affiliateId} loading={watch.isPending} error={watch.isError} onRetry={() => watch.refetch()} onRowClick={(w) => router.push(`/affiliates/${w.affiliateId}`)} caption="Watch list" toolbar={<h2 className="text-card-title">Patterns</h2>} empty={{ title: "No affiliate on the watch list" }} />
        <DataTable
          columns={reportColumns}
          rows={reports.data}
          rowKey={(r) => r.id}
          loading={reports.isPending}
          error={reports.isError}
          onRetry={() => reports.refetch()}
          caption="Reports against affiliates"
          toolbar={<h2 className="text-card-title">Reports about behaviour</h2>}
          empty={{ title: "No reports" }}
          rowActions={(r) => (
            <Can permission="MANAGE_AFFILIATE_STATE">
              {r.state === "Open" && (
                <div className="flex justify-end gap-1.5">
                  <ButtonLink href={`/affiliates/${r.affiliateId}`} size="sm" variant="outline">Open to stop</ButtonLink>
                  <Button size="sm" variant="ghost" onClick={() => setDismiss(r)}>Dismiss</Button>
                </div>
              )}
            </Can>
          )}
        />
      </div>
      {dismiss && <DismissDialog report={dismiss} onClose={() => setDismiss(null)} />}
    </RequirePermission>
  );
}
