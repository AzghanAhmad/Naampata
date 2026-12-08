"use client";

import { ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { NoSourceNotice } from "@/components/admin/no-source-notice";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Notice } from "@/components/ui";
import { useCsam } from "@/features/moderation/hooks/use-queues";
import { DecisionActions } from "@/features/moderation/components/decision-actions";
import { formatDateTime } from "@/lib/format";
import { useMocks } from "@/config/env";
import { CsamCases } from "@/features/moderation/components/csam-cases";

/**
 * AP 4.16: CSAM Reviewer only. Card shows flag, provider, match score and account ID; Confirm or Clear.
 * No download, share, copy or CSV — so selection, the context menu and copy are blocked on this screen.
 */
export default function CsamQueuePage() {
  const query = useCsam({ enabled: useMocks });
  const block = (e: React.SyntheticEvent) => e.preventDefault();
  return (
    <RequirePermission permission="csam.review">
      <div className="select-none" onContextMenu={block} onCopy={block} onCut={block} onDragStart={block}>
        <PageHeader title="CSAM Queue" description="Restricted. Every open is logged. Confirm files the legal report and permanent-bans the account; Clear returns the item to the normal review queue as a non-CSAM item." />
      {!useMocks && <Notice tone="info" title="No scanner yet">No automatic image scanner is connected. Cases come from user reports about child safety. Images stay blurred until you click to reveal, and every reveal is logged.</Notice>}
        <Notice tone="danger" title="Restricted screen" className="mb-4">
          Do not photograph, copy, download or share anything on this screen. Content is never shown here — only the flag.
        </Notice>
        {!useMocks ? <CsamCases /> : (
        <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No CSAM flags", icon: <ShieldAlert className="h-6 w-6" /> }}>
          {(flags) => (
            <div className="space-y-4">
              {flags.map((f) => (
                <article key={f.id} className="rounded-2xl border-2 border-navy-900 bg-navy-950 p-5 text-white shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
                      <ShieldAlert className="h-4 w-4 text-brand-500" aria-hidden /> Flag {f.id}
                    </p>
                    <p className="text-xs text-navy-100/70">Flagged {formatDateTime(f.flaggedAt)}</p>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs text-navy-100/60">Provider</dt>
                      <dd className="font-medium">{f.provider}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-navy-100/60">Match score</dt>
                      <dd className="font-medium tabular-nums">{f.matchScore > 0 ? f.matchScore.toFixed(2) : "Escalated by moderator"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-navy-100/60">Account ID</dt>
                      <dd className="font-mono font-medium">{f.accountId}</dd>
                    </div>
                  </dl>
                  <div className="mt-4 rounded-xl bg-white p-3">
                    <DecisionActions queue="csam" itemId={f.id} itemLabel={`flag ${f.id}`} actions={[{ action: "csam_confirm" }, { action: "csam_clear" }]} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </QueryBoundary>
        )}
      </div>
    </RequirePermission>
  );
}
