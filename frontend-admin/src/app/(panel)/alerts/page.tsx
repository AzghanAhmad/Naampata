"use client";

import { Bell } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import { useAcknowledge, useAlerts } from "@/features/alerts/hooks/use-alerts";
import { AlertRow } from "@/features/alerts/components/alert-row";

export default function AlertsPage() {
  const query = useAlerts();
  const ack = useAcknowledge();
  // TODO(spec): AP 6.2 gives the Affiliate Manager no "Acknowledge alerts" key, so the watch-list alert is read-only for that role.
  const canAck = usePermission("ACK_ALERTS");
  return (
    <RequirePermission anyOf={["ACK_ALERTS", "VIEW_DIGEST", "VIEW_AFFILIATES"]}>
      <PageHeader title="Alerts" description="Newest first. Each alert links to where you can act. Acknowledging is logged and cannot be undone." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No alerts", icon: <Bell className="h-6 w-6" /> }}>
        {(alerts) => (
          <Card>
            <ul className="divide-y divide-line">
              {alerts.map((a) => (
                <AlertRow key={a.id} alert={a} onAcknowledge={canAck ? () => ack.mutate(a.id) : undefined} pending={ack.isPending && ack.variables === a.id} />
              ))}
            </ul>
          </Card>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
