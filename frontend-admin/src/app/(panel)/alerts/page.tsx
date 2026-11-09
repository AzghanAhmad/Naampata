"use client";

import { Bell } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card } from "@/components/ui";
import { useAcknowledge, useAlerts } from "@/features/alerts/hooks/use-alerts";
import { AlertRow } from "@/features/alerts/components/alert-row";

export default function AlertsPage() {
  const query = useAlerts();
  const ack = useAcknowledge();
  return (
    <RequirePermission anyOf={["ACK_ALERTS", "VIEW_DIGEST"]}>
      <PageHeader title="Alerts" description="Newest first. Each alert links to where you can act. Acknowledging is logged and cannot be undone." />
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No alerts", icon: <Bell className="h-6 w-6" /> }}>
        {(alerts) => (
          <Card>
            <ul className="divide-y divide-line">
              {alerts.map((a) => (
                <AlertRow key={a.id} alert={a} onAcknowledge={() => ack.mutate(a.id)} pending={ack.isPending && ack.variables === a.id} />
              ))}
            </ul>
          </Card>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
