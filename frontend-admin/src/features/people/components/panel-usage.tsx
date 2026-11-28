"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DataTable, Notice, Select, type Column } from "@/components/ui";
import { adminService } from "@/services/admin.service";
import { formatDate, formatNumber } from "@/lib/format";
import type { PanelUsageRow } from "@/types/admin";

const columns: Column<PanelUsageRow>[] = [
  { key: "admin", header: "Admin", primary: true, cell: (r) => (<div><p className="font-medium">{r.adminName}</p><p className="text-caption">{r.roles}</p></div>), sortValue: (r) => r.adminName },
  { key: "actions", header: "Actions taken", cell: (r) => <span className="tabular-nums">{formatNumber(r.actions)}</span>, sortValue: (r) => r.actions },
  { key: "time", header: "Average decision time", cell: (r) => (r.avgDecisionMinutes === null ? "—" : `${r.avgDecisionMinutes} min`), sortValue: (r) => r.avgDecisionMinutes ?? -1 },
  { key: "overturned", header: "Appeals overturned against their decisions", cell: (r) => (r.appealsOverturned === null ? "—" : <span className="tabular-nums">{r.appealsOverturned}</span>), sortValue: (r) => r.appealsOverturned ?? -1 },
];

const WEEKS = 8;

/**
 * AP 12.4: actions, average decision time and appeals overturned, per admin, per week. Admins are staff,
 * not users, and every audit row already names them; this replaces reading raw logs by hand.
 */
export function PanelUsage() {
  const [weeksAgo, setWeeksAgo] = useState(0);
  const query = useQuery({ queryKey: ["panel-usage", weeksAgo], queryFn: () => adminService.panelUsage(weeksAgo), placeholderData: keepPreviousData });
  return (
    <div className="space-y-4">
      <Notice tone="info">Read-only. Visible to Super Admin only. Actions are counted from the audit log; decision time and overturned appeals are not recorded by the API yet and show “—”.</Notice>
      <DataTable
        columns={columns}
        rows={query.data?.rows}
        rowKey={(r) => r.adminId}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Panel usage"
        empty={{ title: "No admin activity this week" }}
        toolbar={
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Week starting</span>
            <Select className="w-48" value={weeksAgo} onChange={(e) => setWeeksAgo(Number(e.target.value))}>
              {Array.from({ length: WEEKS }, (_, i) => (
                <option key={i} value={i}>{i === 0 ? "This week" : i === 1 ? "Last week" : `${i} weeks ago`}</option>
              ))}
            </Select>
            {query.data && <span className="text-caption">{formatDate(query.data.weekStart)}</span>}
          </label>
        }
      />
    </div>
  );
}
