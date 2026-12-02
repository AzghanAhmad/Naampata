"use client";

import { useState } from "react";
import { notFound, useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { FilterBar } from "@/components/analytics/filter-bar";
import { LockedTile } from "@/components/analytics/locked-tile";
import { displayCell } from "@/components/analytics/report-table";
import { Button, Card, CardHeader, Notice, toast } from "@/components/ui";
import { findReport } from "@/constants/reports";
import { ANALYTICS_SECTIONS } from "@/constants/analytics";
import { usePermissions } from "@/hooks/use-permission";
import { reportsService } from "@/services/reports.service";
import { errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { AnalyticsSectionView } from "@/features/analytics/components/analytics-section-view";
import type { AnalyticsFilters } from "@/types/analytics";
import type { PassiveReport, ReportRowAction } from "@/types/report";
import type { PermissionKey } from "@/types/permission";

const ROW_ACTION: Record<ReportRowAction["kind"], { label: string; key: PermissionKey; done: string }> = {
  add_language: { label: "Add to list", key: "MANAGE_LANGUAGES", done: "Language added to the business-language list" },
  remove_suggestion: { label: "Remove", key: "MANAGE_PRODUCT_SUGGESTIONS", done: "Removed from the suggestion pool" },
};

/** Passive report rows (BL 11.8, Rulebook 7.6.4). These reports are not in AP 12.11, so they have no download. */
function PassiveReportView({ slug, filters }: { slug: string; filters: AnalyticsFilters }) {
  const qc = useQueryClient();
  const held = usePermissions();
  const query = useQuery({ queryKey: ["reports", slug, filters], queryFn: () => reportsService.get(slug) });
  const act = useMutation({
    mutationFn: (a: ReportRowAction) => reportsService.rowAction(a),
    onSuccess: (_, a) => {
      toast.success(ROW_ACTION[a.kind].done, "Logged.");
      qc.invalidateQueries({ queryKey: ["reports", slug] });
      qc.invalidateQueries({ queryKey: ["lists"] });
    },
    onError: (e) => toast.error("Not applied", errorMessage(e)),
  });

  return (
    <QueryBoundary query={query}>
      {(r: PassiveReport) => (
        <div className="space-y-4">
          {r.unavailable ? <Notice tone="info" title="No data source yet">This report needs data the platform does not record yet, so nothing is shown. No sample numbers are used.</Notice> : <p className="text-caption">Generated {formatDateTime(r.generatedAt)}. Nothing waits on this report.</p>}
          {r.tables.map((t, ti) => (
            <Card key={t.title}>
              <CardHeader title={t.title} />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead className="bg-canvas text-xs text-muted uppercase">
                    <tr>
                      {t.columns.map((c) => <th key={c} scope="col" className="px-5 py-2.5 font-medium">{c}</th>)}
                      {ti === 0 && r.rowActions && <th scope="col" className="px-5 py-2.5"><span className="sr-only">Action</span></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {t.rows.length === 0 && <tr><td colSpan={t.columns.length + 1} className="px-5 py-6 text-center text-meta">Nothing to show.</td></tr>}
                    {t.rows.map((row, i) => {
                      const action = ti === 0 ? r.rowActions?.[i] : null;
                      return (
                        <tr key={i}>
                          {row.map((v, j) => <td key={j} className="px-5 py-2.5 tabular-nums">{displayCell(t, j, v)}</td>)}
                          {ti === 0 && r.rowActions && (
                            <td className="px-5 py-2 text-right">
                              {action && held.includes(ROW_ACTION[action.kind].key) && (
                                <Button size="sm" variant="outline" loading={act.isPending && act.variables?.value === action.value} onClick={() => act.mutate(action)}>
                                  {ROW_ACTION[action.kind].label}
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </QueryBoundary>
  );
}

export default function ReportDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const report = findReport(slug);
  const held = usePermissions();
  const [filters, setFilters] = useState<AnalyticsFilters>({ window: "30d" });
  if (!report) notFound();
  const section = ANALYTICS_SECTIONS.find((s) => s.id === report.analyticsSection);
  const locked = Boolean(report.money) && !held.includes("VIEW_MONEY_REPORTS");

  return (
    <RequirePermission permission="VIEW_REPORTS">
      <PageHeader back={{ href: "/reports", label: "Reports" }} title={report.title} description={`${report.description} Source: ${report.source}.`} />
      {locked ? (
        <LockedTile label={report.title} />
      ) : (
        <div className="space-y-5">
          <FilterBar value={filters} onChange={setFilters} usable={section?.filters ?? report.filters} />
          {section ? <AnalyticsSectionView key={section.id} def={section} filters={filters} /> : <PassiveReportView slug={report.slug} filters={filters} />}
        </div>
      )}
    </RequirePermission>
  );
}
