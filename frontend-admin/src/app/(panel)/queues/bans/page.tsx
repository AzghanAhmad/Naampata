"use client";

import Link from "next/link";
import { ShieldBan, Timer } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoSourceNotice } from "@/components/admin/no-source-notice";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Card, Notice } from "@/components/ui";
import { useBans } from "@/features/moderation/hooks/use-queues";
import { DecisionActions } from "@/features/moderation/components/decision-actions";
import { TIER1_CONFIRM_HOURS } from "@/constants/reasons";
import { formatDateTime, hoursUntil } from "@/lib/format";
import { cn } from "@/lib/cn";

export default function BanConfirmationsPage() {
  const query = useBans();
  return (
    <RequirePermission permission="VIEW_REVIEW_QUEUE">
      <PageHeader
        title="Ban Confirmations"
        description={`Tier-1 cases must be confirmed within ${TIER1_CONFIRM_HOURS} hours. Unconfirmed at ${TIER1_CONFIRM_HOURS} hours, the suspension lifts by itself and content stays blocked. CSAM cases are confirmed only in the CSAM Queue.`}
      />
      <NoSourceNotice what="Tier-1 ban confirmations need a ban-tier decision that the platform does not record yet." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No bans waiting", icon: <ShieldBan className="h-6 w-6" /> }}>
        {(bans) => (
          <div className="space-y-4">
            {bans.map((b) => {
              const left = hoursUntil(b.deadlineAt);
              const pct = Math.min(100, ((TIER1_CONFIRM_HOURS - left) / TIER1_CONFIRM_HOURS) * 100);
              return (
                <Card key={b.id} as="article" className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Badge tone="danger">Tier-1</Badge>
                      <h2 className="mt-1.5 text-card-title">{b.itemTitle}</h2>
                      <p className="mt-1 text-sm">{b.matchReason}</p>
                      <p className="mt-1 text-caption">
                        <Link href={`/accounts/${b.accountId}`} className="text-navy-700 hover:text-brand-700">{b.accountName}</Link> · suspended {formatDateTime(b.suspendedAt)}
                      </p>
                    </div>
                    <div className="min-w-48 text-right">
                      <p className={cn("flex items-center justify-end gap-1.5 text-sm font-semibold tabular-nums", left <= 24 ? "text-danger" : "text-ink")}>
                        <Timer className="h-4 w-4" aria-hidden /> {b.autoLiftedAt ? "Past 72 h" : `${left} h left`}
                      </p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Time used of 72 hours">
                        <div className={cn("h-full rounded-full", left <= 24 ? "bg-danger" : "bg-warning")} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1 text-caption">Deadline {formatDateTime(b.deadlineAt)}</p>
                    </div>
                  </div>
                  {b.autoLiftedAt && (
                    <Notice tone="warning" className="mt-4" title="Unconfirmed at 72 hours">
                      The suspension lifted by itself at {formatDateTime(b.autoLiftedAt)}. The content stays blocked and the case stays at the top until it is decided.
                    </Notice>
                  )}
                  <div className="mt-4 border-t border-line pt-3.5">
                    <DecisionActions queue="bans" itemId={b.id} itemLabel={b.itemTitle} actions={[{ action: "confirm_ban" }, { action: "reject_ban" }]} />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
