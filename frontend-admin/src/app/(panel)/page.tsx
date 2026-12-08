"use client";

import Link from "next/link";
import { Bell, Building2, ClipboardList, Gauge, Gavel, Inbox, MessageSquareText, ShieldAlert, ShieldBan, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { CounterTile } from "@/components/admin/counter-tile";
import { Card, CardHeader, ErrorState, Skeleton } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
import { usePermission } from "@/hooks/use-permission";
import { BACKEND_PERMISSION_KEYS } from "@/types/permission";
import { errorMessage } from "@/lib/api-client";
import { useEmergency, useHomeSummary } from "@/features/home/hooks/use-home";
import { EmergencyBar } from "@/features/home/components/emergency-bar";
import { EmergencyPanel } from "@/features/home/components/emergency-panel";
import { useOpenAlerts } from "@/features/alerts/hooks/use-alerts";
import { AlertRow } from "@/features/alerts/components/alert-row";
import { formatDateTime } from "@/lib/format";

function AlertsPreview() {
  const alerts = useOpenAlerts(5);
  return (
    <Card>
      <CardHeader title="Alerts" action={<Link href="/alerts" className="text-sm font-medium text-navy-700 hover:text-brand-700">All alerts</Link>} />
      {alerts.isPending ? (
        <div className="space-y-3 p-5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : alerts.isError ? (
        <ErrorState description={errorMessage(alerts.error)} onRetry={() => alerts.refetch()} />
      ) : (
        <ul className="divide-y divide-line">
          {alerts.data.items.map((a) => <AlertRow key={a.id} alert={a} compact />)}
          {alerts.data.items.length === 0 && <li className="px-5 py-6 text-center text-meta">No open alerts.</li>}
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
  const canReports = usePermission("report.read");
  const canAppeals = usePermission("appeal.read");
  const canReviews = usePermission("review.read");
  const canBusinesses = usePermission("business.read");
  const canSupport = usePermission("support.read");
  const canAccounts = usePermission("user.read");
  const canAlerts = usePermission("alerts.read");
  const canBans = usePermission("report.read") || canReviews;
  const s = summary.data;
  const value = (n: number | undefined) => (n === undefined ? <Skeleton className="h-8 w-12" /> : n);

  return (
    <RequirePermission anyOf={[...BACKEND_PERMISSION_KEYS]}>
      {emergency.data && <EmergencyBar state={emergency.data} />}
      <PageHeader title={`Good to see you${name ? `, ${name.split(" ")[0]}` : ""}`} description="What is waiting for a person right now. Nothing breaks if items wait." />

      {summary.isError && (
        <div className="mb-6 rounded-2xl border border-line bg-surface">
          <ErrorState description={errorMessage(summary.error)} onRetry={() => summary.refetch()} />
        </div>
      )}
      {!summary.isError && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {canReports && <CounterTile label="Open reports" value={value(s?.openReports)} href="/queues/review" icon={<ClipboardList className="h-4 w-4" />} tone={(s?.openReports ?? 0) > 30 ? "attention" : "default"} hint="Open, under review or escalated" />}
            {canAppeals && <CounterTile label="Open appeals" value={value(s?.openAppeals)} href="/queues/appeals" icon={<Gavel className="h-4 w-4" />} hint="Target 7 days" />}
            {canReviews && <CounterTile label="Reviews being checked" value={value(s?.reviewsChecking)} href="/queues/review" icon={<MessageSquareText className="h-4 w-4" />} />}
            {canBusinesses && <CounterTile label="Businesses waiting for approval" value={value(s?.businessesPendingApproval)} href="/listings" icon={<Building2 className="h-4 w-4" />} tone={(s?.businessesPendingApproval ?? 0) > 0 ? "attention" : "default"} />}
            {canSupport && <CounterTile label="Open support tickets" value={value(s?.openSupportTickets)} href="/support" icon={<Inbox className="h-4 w-4" />} />}
            {canAlerts && <CounterTile label="Open alerts" value={value(s?.openAlerts)} href="/alerts" icon={<Bell className="h-4 w-4" />} tone={(s?.openAlerts ?? 0) > 0 ? "attention" : "default"} />}
            {canBans && <CounterTile label="Pending ban confirmations" value={value(s?.pendingBanConfirmations ?? (s ? 0 : undefined))} href="/queues/bans" icon={<ShieldBan className="h-4 w-4" />} tone={(s?.pendingBanConfirmations ?? 0) > 0 ? "attention" : "default"} hint="Waiting for a second admin" />}
            {s && s.csamFlags !== null && s.csamFlags !== undefined && <CounterTile label="CSAM flags" value={s.csamFlags} href="/queues/csam" icon={<ShieldAlert className="h-4 w-4" />} tone={s.csamFlags > 0 ? "attention" : "restricted"} hint="Open cases. Only Super Admin and the CSAM Reviewer see this" />}
            {canReports && <CounterTile label="Queue valve" value={s?.queueValve ? (s.queueValve.state === "THROTTLED" ? "Throttled" : "Open") : <Skeleton className="h-8 w-12" />} href="/queues/review" icon={<Gauge className="h-4 w-4" />} tone={s?.queueValve?.state === "THROTTLED" ? "attention" : "default"} hint={s?.queueValve ? `${s.queueValve.openItems} open of ${s.queueValve.limit}. Above the limit, Threshold A rises by itself` : undefined} />}
            {canAccounts && <CounterTile label="Accounts" value={value(s?.users)} href="/accounts" icon={<Users className="h-4 w-4" />} hint="Everyone who has not deleted their account" />}
          </div>
          {s && <p className="mt-3 text-caption">Numbers as of {formatDateTime(s.generatedAt)}. They refresh every 5 minutes.</p>}
        </>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {canAlerts && <AlertsPreview />}
        <Can permission="settings.manage">{emergency.data && <EmergencyPanel state={emergency.data} />}</Can>
      </div>
    </RequirePermission>
  );
}
