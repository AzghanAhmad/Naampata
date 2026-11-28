import { Card, CardHeader } from "@/components/ui";
import { formatFloored, formatPrivate } from "@/lib/format";
import { FLOOR_TEXT, type TableBlock } from "@/types/analytics";

/** Split counts below 5 show "Fewer than 5" (AP 12.3). */
export function displayCell(table: TableBlock, col: number, v: string | number): string {
  if (v === FLOOR_TEXT) return formatFloored(v);
  if (typeof v === "number") return table.privateColumns?.includes(col) ? formatPrivate(v) : v.toLocaleString("en-US");
  return v;
}

export function ReportTable({ table }: { table: TableBlock }) {
  return (
    <Card>
      <CardHeader title={table.title} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="bg-canvas text-xs text-muted uppercase">
            <tr>{table.columns.map((c) => <th key={c} scope="col" className="px-5 py-2.5 font-medium">{c}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {table.rows.map((row, i) => (
              <tr key={i}>{row.map((v, j) => <td key={j} className="px-5 py-2.5 tabular-nums">{displayCell(table, j, v)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
