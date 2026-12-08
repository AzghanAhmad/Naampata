"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { Button, DataTable, Input, Select, toast, type Column } from "@/components/ui";
import { auditService } from "@/services/audit.service";
import { useCursor } from "@/hooks/use-cursor";
import { useDebounced } from "@/hooks/use-debounced";
import { downloadCsv, formatDateTime, toCsv } from "@/lib/format";
import { errorMessage } from "@/lib/api-client";
import type { AuditFilters, AuditRow } from "@/types/audit";

const columns: Column<AuditRow>[] = [
  { key: "at", header: "Time", cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.at)}</span> },
  { key: "admin", header: "Actor", primary: true, cell: (r) => (<div><p className="font-medium">{r.adminName}</p><p className="text-caption">{r.roleUsed}</p></div>) },
  { key: "action", header: "Action", primary: true, cell: (r) => (<div><p className="font-medium">{r.actionLabel ?? r.action}</p><p className="text-caption font-mono">{r.action}</p></div>) },
  { key: "target", header: "Target", cell: (r) => <span className="break-all">{r.target}</span> },
  { key: "old", header: "Old value", cell: (r) => <span className="line-clamp-2 max-w-48 text-xs break-all">{r.oldValue ?? "—"}</span>, hideable: true },
  { key: "new", header: "New value", cell: (r) => <span className="line-clamp-2 max-w-48 text-xs break-all">{r.newValue ?? "—"}</span>, hideable: true },
  { key: "reason", header: "Reason", cell: (r) => r.reason ?? "—", hideable: true },
  { key: "note", header: "Note", cell: (r) => <span className="line-clamp-2 max-w-56 text-xs">{r.note ?? "—"}</span>, hideable: true },
];

/** Quick filters. The API matches part of the action name, so "OPENED" finds every investigation open. */
const ACTION_FILTERS = [
  { value: "", label: "Any action" },
  { value: "OPENED", label: "All opens (investigation access)" },
  { value: "ACCOUNT_OPENED", label: "Account opened" },
  { value: "LISTING_OPENED", label: "Business listing opened" },
  { value: "ITEM_OPENED", label: "Item opened" },
  { value: "CHAT_OPENED", label: "Chat opened" },
  { value: "APPROVED", label: "Approved" },
  { value: "REMOVED", label: "Removed" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "ADMIN_LOGIN", label: "Admin sign-in" },
  { value: "custom", label: "Other (clear filter)" },
];

const CSV_COLUMNS = ["Time", "Actor", "Role used", "Action", "Target", "Old value", "New value", "Reason", "Note"];

/** AP 4.13: read-only. No row can be edited or deleted. */
export default function AuditLogPage() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const debounced = useDebounced(filters);
  const paging = useCursor();
  const query = useQuery({ queryKey: ["audit", debounced, paging.cursor], queryFn: () => auditService.list(debounced, paging.cursor), placeholderData: keepPreviousData });
  const exportCsv = useMutation({
    mutationFn: () => auditService.exportRows(debounced),
    onSuccess: ({ rows, truncated }) => {
      downloadCsv(`naampata-audit-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(CSV_COLUMNS, rows.map((r) => [r.at, r.adminName, r.roleUsed, r.actionLabel ?? r.action, r.target, r.oldValue ?? "", r.newValue ?? "", r.reason ?? "", r.note ?? ""])));
      toast.success("Audit log exported", truncated ? `The newest ${rows.length} matching rows were exported. Narrow the filters for the rest.` : `${rows.length} rows exported.`);
    },
    onError: (e) => toast.error("Export failed", errorMessage(e)),
  });
  const set = <K extends keyof AuditFilters>(k: K, v: AuditFilters[K] | "") => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    paging.reset();
  };

  return (
    <RequirePermission permission="audit.read">
      <PageHeader
        title="Audit Log"
        description="Every admin action, investigation and ticket access. Kept forever; nothing here can be edited or deleted."
        actions={
          <Can permission="audit.export">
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
          <div className="grid w-full gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <Select aria-label="Filter by actor type" value={filters.actorType ?? ""} onChange={(e) => set("actorType", e.target.value as AuditFilters["actorType"] | "")}>
              <option value="">Any actor</option>
              <option value="ADMIN">Admin</option>
              <option value="USER">Account holder</option>
              <option value="SYSTEM">System</option>
            </Select>
            <Input aria-label="Filter by actor ID" placeholder="Actor ID (exact)" value={filters.actorId ?? ""} onChange={(e) => set("actorId", e.target.value)} />
            <Select aria-label="Filter by action" value={ACTION_FILTERS.some((a) => a.value === (filters.action ?? "")) ? (filters.action ?? "") : "custom"} onChange={(e) => set("action", e.target.value === "custom" ? "" : e.target.value)}>
              {ACTION_FILTERS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </Select>
            <Select aria-label="Filter by target type" value={filters.resourceType ?? ""} onChange={(e) => set("resourceType", e.target.value)}>
              <option value="">Any target</option>
              <option value="User">Account</option>
              <option value="Business">Business listing</option>
              <option value="Item">Item (offer, event, auction, opportunity)</option>
              <option value="Review">Review</option>
              <option value="ChatThread">Chat</option>
            </Select>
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
