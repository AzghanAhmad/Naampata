import { EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import type { HistoryRow } from "@/types/account";

/** History rows (Rulebook 9.8.6): the same rows the person sees, with the admin's name in place of "NAAMPATA team". */
export function HistoryList({ rows, showAdminNames = true }: { rows: HistoryRow[]; showAdminNames?: boolean }) {
  if (rows.length === 0) return <EmptyState title="No history yet" />;
  return (
    <ol className="divide-y divide-line">
      {rows.map((h) => (
        <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
          <span>
            {h.text}
            {h.adminName && <span className="text-muted"> · {showAdminNames ? h.adminName : "NAAMPATA team"}</span>}
          </span>
          <time className="text-caption" dateTime={h.at}>{formatDateTime(h.at)}</time>
        </li>
      ))}
    </ol>
  );
}
