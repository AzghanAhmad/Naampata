"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { Button, DataTable, Input, toast, type Column } from "@/components/ui";
import { auditService } from "@/services/audit.service";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { downloadCsv, formatDateTime, toCsv } from "@/lib/format";
import { errorMessage } from "@/lib/api-client";
import type { AuditFilters, AuditRow } from "@/types/audit";

const columns: Column<AuditRow>[] = [
  { key: "at", header: "Time", cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.at)}</span> },
  { key: "admin", header: "Admin", primary: true, cell: (r) => (<div><p className="font-medium">{r.adminName}</p><p className="text-caption">{r.roleUsed}</p></div>) },
  { key: "action", header: "Action", primary: true, cell: (r) => <span className="font-medium">{r.action}</span> },
  { key: "target", header: "Target", cell: (r) => r.target },
  { key: "old", header: "Old value", cell: (r) => <span className="line-clamp-2 max-w-48 text-xs break-all">{r.oldValue ?? "—"}</span>, hideable: true },
  { key: "new", header: "New value", cell: (r) => <span className="line-clamp-2 max-w-48 text-xs break-all">{r.newValue ?? "—"}</span>, hideable: true },
  { key: "reason", header: "Reason", cell: (r) => r.reason ?? "—", hideable: true },
  { key: "note", header: "Note", cell: (r) => <span className="line-clamp-2 max-w-56 text-xs">{r.note ?? "—"}</span>, hideable: true },
];

const CSV_COLUMNS = ["Time", "Admin", "Role used", "Action", "Target", "Old value", "New value", "Reason", "Note"];

/** AP 4.13: read-only. No row can be edited or deleted. CSV export once per hour, logged. */
export default function AuditLogPage() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const debounced = useDebounced(filters);
  const paging = useCursor();
  const query = useQuery({ queryKey: ["audit", debounced, paging.cursor], queryFn: () => auditService.list(debounced, paging.cursor), placeholderData: keepPreviousData });
  const exportCsv = useMutation({
    mutationFn: () => auditService.exportCsv(debounced),
    onSuccess: (rows) => {
      downloadCsv(`naampata-audit-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(CSV_COLUMNS, rows.map((r) => [r.at, r.adminName, r.roleUsed, r.action, r.target, r.oldValue ?? "", r.newValue ?? "", r.reason ?? "", r.note ?? ""])));
      toast.success("Audit log exported", "The export itself is logged.");
    },
    onError: (e) => toast.error("Export refused", errorMessage(e)),
  });
  const set = (k: keyof AuditFilters, v: string) => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    paging.reset();
  };

  return (
    <RequirePermission permission="VIEW_AUDIT_LOG">
      <PageHeader
        title="Audit Log"
        description="Every admin action, investigation and ticket access. Kept forever; nothing here can be edited or deleted."
        actions={
          <Can permission="EXPORT_AUDIT">
            <Button variant="outline" onClick={() => exportCsv.mutate()} loading={exportCsv.isPending}><Download className="h-4 w-4" aria-hidden /> Export CSV</Button>
          </Can>
        }
      />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Audit log"
        empty={{ title: "No rows match these filters" }}
        toolbar={
          <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <Input aria-label="Filter by admin" placeholder="Admin" value={filters.admin ?? ""} onChange={(e) => set("admin", e.target.value)} />
            <Input aria-label="Filter by action" placeholder="Action" value={filters.action ?? ""} onChange={(e) => set("action", e.target.value)} />
            <Input aria-label="Filter by target" placeholder="Target" value={filters.target ?? ""} onChange={(e) => set("target", e.target.value)} />
            <Input aria-label="From date" type="date" value={filters.from ?? ""} onChange={(e) => set("from", e.target.value)} />
            <Input aria-label="To date" type="date" value={filters.to ?? ""} onChange={(e) => set("to", e.target.value)} />
          </div>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} rows · page ${paging.page}` : undefined,
        }}
      />
    </RequirePermission>
  );
}
