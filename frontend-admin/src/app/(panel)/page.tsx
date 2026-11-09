"use client";

import Link from "next/link";
import { ClipboardList, Gauge, Gavel, Inbox, ShieldAlert, ShieldBan } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { CounterTile } from "@/components/admin/counter-tile";
import { Card, CardHeader, Skeleton } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
import { useAnyPermission, usePermission } from "@/hooks/use-permission";
import { useEmergency, useHomeSummary } from "@/features/home/hooks/use-home";
import { EmergencyBar } from "@/features/home/components/emergency-bar";
import { EmergencyPanel } from "@/features/home/components/emergency-panel";
import { useAlerts } from "@/features/alerts/hooks/use-alerts";
import { AlertRow } from "@/features/alerts/components/alert-row";
import { formatDateTime } from "@/lib/format";

function AlertsPreview() {
  const alerts = useAlerts();
  return (
    <Card>
      <CardHeader title="Alerts" action={<Link href="/alerts" className="text-sm font-medium text-navy-700 hover:text-brand-700">All alerts</Link>} />
      {alerts.isPending ? (
        <div className="space-y-3 p-5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : (
        <ul className="divide-y divide-line">
          {(alerts.data ?? []).filter((a) => !a.acknowledgedAt).slice(0, 5).map((a) => <AlertRow key={a.id} alert={a} compact />)}
          {alerts.data?.every((a) => a.acknowledgedAt) && <li className="px-5 py-6 text-center text-meta">No open alerts.</li>}
        </ul>
      )}
    </Card>
  );
}

/** AP 4.1 Home: counters only, each a link. No charts on Home. */
export default function HomePage() {
  const name = useSessionStore((s) => s.session?.name);
  const summary = useHomeSummary();
  const emergency = useEmergency();
  const canQueues = usePermission("VIEW_REVIEW_QUEUE");
  const canSupport = usePermission("MANAGE_SUPPORT");
  const canCsamCount = usePermission("VIEW_CSAM_COUNT");
  const canAlerts = useAnyPermission(["ACK_ALERTS", "VIEW_DIGEST"]);
  // Super Admin sees the count but cannot open the CSAM Queue; their tile points at alerts instead.
  const csamHref = usePermission("VIEW_CSAM") ? "/queues/csam" : "/alerts";
  const s = summary.data;
  const value = (n: number | undefined) => (n === undefined ? <Skeleton className="h-8 w-12" /> : n);

  return (
    <RequirePermission anyOf={["VIEW_REVIEW_QUEUE", "MANAGE_SUPPORT", "VIEW_REPORTS", "VIEW_DIGEST", "MANAGE_PLACES"]}>
      {emergency.data && <EmergencyBar state={emergency.data} />}
      <PageHeader title={`Good to see you${name ? `, ${name.split(" ")[0]}` : ""}`} description="What is waiting for a person right now. Nothing breaks if items wait." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {canQueues && (
          <>
            <CounterTile label="Open review items" value={value(s?.openReview)} href="/queues/review" icon={<ClipboardList className="h-4 w-4" />} tone={(s?.openReview ?? 0) > 30 ? "attention" : "default"} hint="Oldest first" />
            <CounterTile label="Open appeals" value={value(s?.openAppeals)} href="/queues/appeals" icon={<Gavel className="h-4 w-4" />} hint="Target 7 days" />
            <CounterTile label="Pending ban confirmations" value={value(s?.pendingBans)} href="/queues/bans" icon={<ShieldBan className="h-4 w-4" />} tone={(s?.pendingBans ?? 0) > 0 ? "attention" : "default"} hint="Within 72 hours" />
            <CounterTile
              label="Queue valve"
              value={s ? (s.valve.raised ? "Raised" : "Normal") : <Skeleton className="h-8 w-20" />}
              href="/queues/review"
              icon={<Gauge className="h-4 w-4" />}
              hint={
                s?.valve.raised && s.valve.raisedAt
                  ? `Threshold A rose at ${formatDateTime(s.valve.raisedAt)}. No action needed.`
                  : `Queue size ${s?.valve.queueSize ?? "—"} · rises at 50${s?.valve.lastRaisedAt ? ` · last rose ${formatDateTime(s.valve.lastRaisedAt)}` : ""}`
              }
            />
          </>
        )}
        {canCsamCount && (
          <CounterTile label="CSAM flags" value={value(s?.csamFlags)} href={csamHref} icon={<ShieldAlert className="h-4 w-4" />} tone="restricted" hint="Count only" />
        )}
        {canSupport && <CounterTile label="Open support tickets" value={value(s?.openTickets)} href="/support" icon={<Inbox className="h-4 w-4" />} />}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {canAlerts && <AlertsPreview />}
        <Can anyOf={["PAUSE_CHAT", "PAUSE_ADMIN_LOGINS", "MANAGE_MARKETING_EMAIL"]}>{emergency.data && <EmergencyPanel state={emergency.data} />}</Can>
      </div>
    </RequirePermission>
  );
}

