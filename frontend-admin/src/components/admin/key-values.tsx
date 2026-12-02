import type { LabeledValue } from "@/types/moderation";
import { cn } from "@/lib/cn";

export function KeyValues({ rows, columns = 2, className }: { rows: (LabeledValue | { label: string; value: React.ReactNode })[]; columns?: 1 | 2 | 3; className?: string }) {
  const cols = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3" };
  return (
    <dl className={cn("grid gap-x-6 gap-y-3", cols[columns], className)}>
      {rows.map((r) => (
        <div key={r.label} className="min-w-0">
          <dt className="text-caption">{r.label}</dt>
          <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-ink">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
