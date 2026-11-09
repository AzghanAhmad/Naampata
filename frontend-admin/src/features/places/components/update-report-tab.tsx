"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  type Column,
} from "@/components/ui";
import { Can } from "@/components/auth/can";
import { formatDateTime } from "@/lib/format";
import type { GeoUpdateSource } from "@/types/place";
import { SearchBox } from "@/components/admin/search-box";
import { useDebounced } from "@/hooks/use-debounced";
import type { UpdateReportRow } from "@/types/place";
import {
  useApplyGeoUpdate,
  useGeoUpdates,
  useUpdateReport,
} from "../hooks/use-places";

const KIND: Record<UpdateReportRow["kind"], string> = {
  moved_or_missing: "Moved or missing ID",
  admin_differs: "Admin value differs",
  changed_in_use: "Changed while in use",
  same_looking: "Same-looking pair",
};

const columns: Column<UpdateReportRow>[] = [
  {
    key: "kind",
    header: "Finding",
    cell: (r) => (
      <Badge tone={r.kind === "moved_or_missing" ? "warning" : "navy"}>
        {KIND[r.kind]}
      </Badge>
    ),
  },
  {
    key: "place",
    header: "Place",
    primary: true,
    cell: (r) => <span className="font-medium">{r.place}</span>,
  },
  { key: "admin", header: "Admin value", cell: (r) => r.adminValue ?? "—" },
  {
    key: "geonames",
    header: "GeoNames value",
    cell: (r) => r.geonamesValue ?? "—",
  },
  { key: "note", header: "Note", cell: (r) => r.note, hideable: true },
];

/** APPLY_GEO_UPDATE: Super Admin applies a GeoNames or Natural Earth update; values set by hand stay. */
function GeoUpdates() {
  const query = useGeoUpdates();
  const [confirm, setConfirm] = useState<GeoUpdateSource | null>(null);
  const apply = useApplyGeoUpdate(() => setConfirm(null));
  return (
    <Card>
      <CardHeader
        title="Apply an update"
        description="Places an admin set by hand keep their value; every difference is listed in the report below."
      />
      <ul className="divide-y divide-line">
        {query.data?.map((g) => (
          <li
            key={g.source}
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
          >
            <div>
              <p className="font-medium">
                {g.source} · {g.available}
              </p>
              <p className="text-caption">
                Last applied {formatDateTime(g.lastAppliedAt)}
                {g.lastAppliedBy ? ` by ${g.lastAppliedBy}` : ""}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirm(g.source)}
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Apply {g.source}{" "}
              update
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && apply.mutate(confirm)}
        loading={apply.isPending}
        title={`Apply the ${confirm ?? ""} update?`}
        description="Logged. Values set by hand are kept; changed places in use appear in the update report."
        confirmLabel="Apply update"
      />
    </Card>
  );
}

/** Search S 14.3.1: the GeoNames update report. Read-only. */
export function UpdateReportTab({ country }: { country: string }) {
  const [q, setQ] = useState("");
  const query = useUpdateReport(country, useDebounced(q));
  return (
    <div className="space-y-4">
      <Can permission="APPLY_GEO_UPDATE">
        <GeoUpdates />
      </Can>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="GeoNames update report"
        empty={{ title: "Nothing to report" }}
        toolbar={
          <SearchBox
            label="update-report"
            value={q}
            onChange={setQ}
            placeholder="Search the report"
          />
        }
      />
    </div>
  );
}
