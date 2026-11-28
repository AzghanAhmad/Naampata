"use client";

import { Download } from "lucide-react";
import { Button, Card, CardBody, CardHeader, ErrorState, Notice, Skeleton } from "@/components/ui";
import { Can } from "@/components/auth/can";
import { LockedTile } from "@/components/analytics/locked-tile";
import { StatTiles } from "@/components/analytics/stat-tiles";
import { ReportTable, displayCell } from "@/components/analytics/report-table";
import { BarChart, LineChart } from "@/components/analytics/charts";
import { usePermission } from "@/hooks/use-permission";
import { downloadCsv, formatDateTime, formatFloored, toCsv } from "@/lib/format";
import { errorMessage } from "@/lib/api-client";
import type { SectionDefinition } from "@/constants/analytics";
import type { AnalyticsFilters, AnalyticsSection } from "@/types/analytics";
import { useAnalyticsSection, useDemandSupply, useReportDownload } from "../hooks/use-analytics";
import { DemandSupplyTable } from "./demand-supply-table";

/** CSV holds numbers and place/category names only, never a person's details, and obeys the privacy floor (AP 12.11). */
function sectionCsv(s: AnalyticsSection): string {
  const rows: (string | number)[][] = s.tiles.map((t) => [t.label, t.value]);
  for (const table of s.tables ?? []) {
    rows.push([], [table.title], table.columns);
    table.rows.forEach((r) => rows.push(r.map((v, j) => displayCell(table, j, v))));
  }
  return toCsv(["Measure", "Value"], rows);
}

export function AnalyticsSectionView({ def, filters }: { def: SectionDefinition; filters: AnalyticsFilters }) {
  const canMoney = usePermission("settings.manage");
  const locked = Boolean(def.money) && !canMoney;
  const isHeat = def.id === "demand-supply";
  const section = useAnalyticsSection(def.id, filters, !locked && !isHeat);
  const heat = useDemandSupply(filters, !locked && isHeat);
  const download = useReportDownload(() => {
    const name = `naampata-${def.id}-${filters.window}.csv`;
    if (isHeat && heat.data) {
      const d = heat.data;
      downloadCsv(name, toCsv(["City", ...d.categories], d.cities.map((c, i) => [c, ...d.cells[i].map((cell) => `${formatFloored(cell.searches)} searches / ${cell.listings} listings`)])));
    } else if (section.data) downloadCsv(name, sectionCsv(section.data));
  });

  if (locked) return <LockedTile label={def.label} />;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-section-title">{def.label}</h2>
        <p className="text-meta">{def.description}</p>
      </div>
      <Can permission="analytics.read">
        <Button variant="outline" size="sm" onClick={() => download.mutate({ report: def.label, filters })} loading={download.isPending}>
          <Download className="h-4 w-4" aria-hidden /> Download CSV
        </Button>
      </Can>
    </div>
  );

  if (isHeat) {
    return (
      <div className="space-y-4">
        {header}
        {heat.isError ? <ErrorState description={errorMessage(heat.error)} onRetry={() => heat.refetch()} /> : <DemandSupplyTable data={heat.data} loading={heat.isPending} />}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header}
      {section.isPending ? (
        <div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : section.isError ? (
        <ErrorState description={errorMessage(section.error)} onRetry={() => section.refetch()} />
      ) : (
        <>
          {section.data.stale ? (
            <Notice tone="warning" title="Last night's run failed">
              Showing the last good version, from {formatDateTime(section.data.generatedAt)}. The run failed at {formatDateTime(section.data.stale.failedAt)} and an alert was raised.
            </Notice>
          ) : (
            <p className="text-caption">Numbers as of {formatDateTime(section.data.generatedAt)}. Refreshes every 5 minutes.</p>
          )}
          {section.data.demo && (
            <Notice tone="warning" title="Sample data">
              This report is not connected to the backend yet. The figures below are examples, not real numbers.
            </Notice>
          )}
          <StatTiles tiles={section.data.tiles} />
          {section.data.series && (
            <Card><CardHeader title={section.data.series.title} /><CardBody><LineChart points={section.data.series.points} label={section.data.series.title} /></CardBody></Card>
          )}
          {section.data.bars && (
            <Card><CardHeader title={section.data.bars.title} /><CardBody><BarChart points={section.data.bars.points} label={section.data.bars.title} /></CardBody></Card>
          )}
          {section.data.tables?.map((t) => <ReportTable key={t.title} table={t} />)}
          {section.data.note && <p className="text-caption">{section.data.note}</p>}
        </>
      )}
    </div>
  );
}
