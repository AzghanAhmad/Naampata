import { Flag, Image as ImageIcon } from "lucide-react";
import type { ReportEntry } from "@/types/moderation";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui";

// TODO(spec): Rule 3.8.8 trust-band cut-offs are not in the feature specs; 70 / 40 are placeholders.
const trustBand = (t: number) => (t >= 70 ? "High band" : t >= 40 ? "Middle band" : "Low band");

/** Every report with its weight and the reporter's trust (AP 4.2). */
export function ReportsTable({ reports }: { reports: ReportEntry[] }) {
  if (reports.length === 0) return <p className="text-meta">No user reports.</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {reports.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {r.fromPhoto ? <ImageIcon className="h-4 w-4 text-brand-600" aria-label="Report from a photo" /> : <Flag className="h-4 w-4 text-muted" aria-hidden />}
            <span className="truncate font-medium">{r.reason}</span>
          </span>
          <Badge tone={r.weight === 0 ? "neutral" : r.weight >= 1 ? "navy" : "warning"}>Weight {r.weight.toFixed(2)}</Badge>
          <span className="text-xs text-muted tabular-nums">Reporter trust {r.reporterTrust} ({trustBand(r.reporterTrust)})</span>
          <span className="text-xs text-muted">{formatDateTime(r.reportedAt)}</span>
        </li>
      ))}
    </ul>
  );
}
