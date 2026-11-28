"use client";

import { Card, CardHeader, EmptyState, Skeleton } from "@/components/ui";
import { formatDateTime, formatFloored } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { DemandSupplyCell, DemandSupplyTable as Table } from "@/types/analytics";

const SHADES = ["bg-navy-50 text-ink", "bg-navy-100 text-ink", "bg-navy-600/40 text-ink", "bg-navy-600 text-white", "bg-navy-800 text-white", "bg-navy-950 text-white"];

/** Searches per Live listing. A privacy-floored search count has no ratio (the API sends null), so it ranks lowest. */
function ratio(c: DemandSupplyCell) {
  if (c.empty) return 0;
  if (c.listings === 0 && typeof c.searches === "number" && c.searches > 0) return Infinity;
  return c.ratio ?? 0;
}

function shade(c: DemandSupplyCell, max: number) {
  if (c.empty) return SHADES[0];
  // A cell with searches but no listings is always the darkest shade (AP 12.8).
  if (ratio(c) === Infinity) return SHADES[SHADES.length - 1];
  const idx = Math.min(SHADES.length - 2, Math.floor((ratio(c) / (max || 1)) * (SHADES.length - 1)));
  return SHADES[idx];
}

function label(c: DemandSupplyCell) {
  if (c.empty) return "—";
  // The API sends the text "fewer than 5" for a small search count: show it, never a number.
  if (typeof c.searches === "string") return c.listings === 0 ? `${formatFloored(c.searches)} · 0 listings` : formatFloored(c.searches);
  if (c.listings === 0) return `${formatFloored(c.searches)} · 0 listings`;
  return (c.ratio ?? c.searches / c.listings).toFixed(1);
}

/** AP 12.8: cities down the side, categories across the top; searches ÷ Live listings, darker = more demand. */
export function DemandSupplyTable({ data, loading }: { data: Table | undefined; loading: boolean }) {
  if (loading || !data) return <Skeleton className="h-80 w-full rounded-2xl" />;
  if (data.cities.length === 0) return <Card><EmptyState title="No searches or listings in this window" description="Try a longer window." /></Card>;
  const finite = data.cells.flat().map(ratio).filter((r) => Number.isFinite(r));
  const max = Math.max(1, ...finite);
  return (
    <Card>
      <CardHeader title="Searches per Live listing" description={`Computed on request · as of ${formatDateTime(data.generatedAt)}. Searches below 5 show as “Fewer than 5”.`} />
      <div className="overflow-x-auto p-4">
        <table className="w-full min-w-[720px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th scope="col" className="sr-only">City</th>
              {data.categories.map((c) => <th key={c} scope="col" className="px-2 py-1.5 text-left font-medium text-muted">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.cities.map((city, i) => (
              <tr key={city}>
                <th scope="row" className="pr-3 text-left font-medium whitespace-nowrap">{city}</th>
                {data.cells[i].map((cell, j) => (
                  <td key={j} className={cn("rounded-md px-2 py-2.5 text-center font-medium tabular-nums", shade(cell, max))} title={cell.empty ? "No searches and no listings" : `${formatFloored(cell.searches)} searches · ${cell.listings} listings`}>
                    {label(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
