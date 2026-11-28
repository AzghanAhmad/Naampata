"use client";

import { useState } from "react";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card, CursorPagination, Select } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import { useCursor } from "@/hooks/use-cursor";
import { useAcknowledge, useAlertPage } from "@/features/alerts/hooks/use-alerts";
import { AlertRow } from "@/features/alerts/components/alert-row";
import { AlertRules } from "@/features/alerts/components/alert-rules";
import type { AlertFilters } from "@/services/alerts.service";

type StatusFilter = NonNullable<AlertFilters["status"]> | "";

export default function AlertsPage() {
  const [status, setStatus] = useState<StatusFilter>("OPEN");
  const paging = useCursor();
  const query = useAlertPage({ status: status || undefined }, paging.cursor);
  const ack = useAcknowledge();
  const canAck = usePermission("alerts.acknowledge");
  return (
    <RequirePermission permission="alerts.read">
      <PageHeader title="Alerts" description="Newest first. Each alert links to where you can act. Acknowledging is logged and cannot be undone." />
      <div className="mb-4">
        <label className="inline-flex items-center gap-2 text-sm">
          <span className="text-muted">Show</span>
          <Select
            className="w-44"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              paging.reset();
            }}
          >
            <option value="OPEN">Open</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="">All</option>
          </Select>
        </label>
      </div>
      <QueryBoundary query={query} isEmpty={(d) => d.items.length === 0} empty={{ title: status === "OPEN" ? "No open alerts" : "No alerts", icon: <Bell className="h-6 w-6" /> }}>
        {(page) => (
          <Card>
            <ul className="divide-y divide-line">
              {page.items.map((a) => (
                <AlertRow key={a.id} alert={a} onAcknowledge={canAck ? () => ack.mutate(a.id) : undefined} pending={ack.isPending && ack.variables === a.id} />
              ))}
            </ul>
            <div className="border-t border-line">
              <CursorPagination
                hasPrevious={paging.hasPrevious}
                hasNext={Boolean(page.nextCursor)}
                onPrevious={paging.previous}
                onNext={() => paging.next(page.nextCursor)}
                loading={query.isFetching}
                summary={page.total !== undefined ? `${page.total} alerts · page ${paging.page}` : undefined}
              />
            </div>
          </Card>
        )}
      </QueryBoundary>
      <AlertRules />
    </RequirePermission>
  );
}
