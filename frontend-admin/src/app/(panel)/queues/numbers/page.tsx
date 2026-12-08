"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Badge, Button, Card, toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { phoneReportsService, type NumberStatus, type ReportedNumber } from "@/services/phone-reports.service";
import { formatPhoneDisplay } from "@/lib/phone";

const STATUS: Record<NumberStatus, { label: string; tone: "success" | "danger" | "navy" | "neutral" }> = {
  VISIBLE: { label: "Visible", tone: "neutral" },
  HIDDEN_AUTO: { label: "Hidden automatically", tone: "danger" },
  CONFIRMED_HIDDEN: { label: "Hidden (kept by admin)", tone: "danger" },
  RESTORED: { label: "Restored by admin", tone: "success" },
};
const REASON_LABEL: Record<string, string> = { WRONG_NUMBER: "Wrong number", NOT_THIS_BUSINESS: "Not this business", SPAM_OR_SCAM: "Spam or scam", OTHER: "Other" };
const DECISION_REASONS = ["Reports look accurate", "Reports look mistaken or abusive", "Owner explained the number", "Other"] as const;

export default function ReportedNumbersPage() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["queues", "numbers"], queryFn: phoneReportsService.list });
  const [target, setTarget] = useState<{ row: ReportedNumber; decision: "RESTORE" | "KEEP_HIDDEN" } | null>(null);
  const decide = useMutation({
    mutationFn: (v: { reason: string }) => phoneReportsService.decide({ businessId: target!.row.businessId, number: target!.row.number, decision: target!.decision, reason: v.reason }),
    onSuccess: () => {
      toast.success(target?.decision === "RESTORE" ? "Number restored. The owner was told." : "Number kept hidden. The owner was told.");
      setTarget(null);
      qc.invalidateQueries({ queryKey: ["queues", "numbers"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <RequirePermission permission="report.read">
      <PageHeader title="Reported numbers" description="Listing numbers people have reported. Enough distinct reporters hide a number automatically; restore it or keep it hidden here." />
      <QueryBoundary query={query} isEmpty={(d) => d.items.length === 0} empty={{ title: "No numbers have been reported", icon: <Phone className="h-6 w-6" /> }}>
        {(d) => (
          <div className="space-y-4">
            <p className="text-caption">Rule in force: {d.rule.threshold} distinct reporters within {d.rule.windowDays} days (Platform Settings).</p>
            {d.items.map((r) => (
              <Card key={r.id} as="article" className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex gap-1.5"><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></div>
                    <h2 className="text-card-title">{formatPhoneDisplay(r.number)}</h2>
                    <p className="mt-1 text-caption">{r.reports} reporter{r.reports === 1 ? "" : "s"} ({r.recentReports} in the window). Last report {formatDate(r.lastReportAt)}.</p>
                    <p className="mt-1 text-caption">{Object.entries(r.reasons).map(([k, n]) => `${REASON_LABEL[k] ?? k}: ${n}`).join(" · ")}</p>
                    {r.reason && <p className="mt-1 text-caption">Admin reason: {r.reason}</p>}
                  </div>
                  <a href={r.businessPath} target="_blank" rel="noreferrer" className="text-sm font-medium text-navy-700 hover:text-brand-700">{r.businessName}</a>
                </div>
                {(r.status === "HIDDEN_AUTO" || r.status === "CONFIRMED_HIDDEN") && (
                  <div className="mt-4 flex gap-2 border-t border-line pt-3.5">
                    <Button size="sm" variant="outline" onClick={() => setTarget({ row: r, decision: "RESTORE" })}>Restore</Button>
                    {r.status === "HIDDEN_AUTO" && <Button size="sm" variant="danger" onClick={() => setTarget({ row: r, decision: "KEEP_HIDDEN" })}>Keep hidden</Button>}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </QueryBoundary>
      {target && (
        <ReasonDialog
          open
          onClose={() => setTarget(null)}
          title={target.decision === "RESTORE" ? "Restore this number" : "Keep this number hidden"}
          description={`${formatPhoneDisplay(target.row.number)}. The decision is logged and the owner is told.`}
          reasons={DECISION_REASONS}
          confirmLabel={target.decision === "RESTORE" ? "Restore" : "Keep hidden"}
          tone={target.decision === "RESTORE" ? "default" : "danger"}
          pending={decide.isPending}
          onConfirm={(v) => decide.mutate({ reason: v.note ? `${v.reason}: ${v.note}` : v.reason })}
        />
      )}
    </RequirePermission>
  );
}
