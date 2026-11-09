"use client";

import { Card, CardHeader, Skeleton } from "@/components/ui";
import { formatDateTime, formatPrivate, PRIVACY_FLOOR } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { DemandSupplyCell, DemandSupplyTable as Table } from "@/types/analytics";

const SHADES = ["bg-navy-50 text-ink", "bg-navy-100 text-ink", "bg-navy-600/40 text-ink", "bg-navy-600 text-white", "bg-navy-800 text-white", "bg-navy-950 text-white"];

function ratio(c: DemandSupplyCell) {
  return c.listings === 0 ? Infinity : c.searches / c.listings;
}

function shade(c: DemandSupplyCell, max: number) {
  // A cell with no listings is always the darkest shade (AP 12.8).
  if (c.listings === 0) return SHADES[SHADES.length - 1];
  const idx = Math.min(SHADES.length - 2, Math.floor((ratio(c) / (max || 1)) * (SHADES.length - 1)));
  return SHADES[idx];
}

function label(c: DemandSupplyCell) {
  if (c.searches < PRIVACY_FLOOR) return c.listings === 0 ? "Fewer than 5 · 0 listings" : "Fewer than 5";
  if (c.listings === 0) return `${formatPrivate(c.searches)} · 0 listings`;
  return (c.searches / c.listings).toFixed(1);
}

/** AP 12.8: cities down the side, categories across the top; searches ÷ Live listings, darker = more demand. */
export function DemandSupplyTable({ data, loading }: { data: Table | undefined; loading: boolean }) {
  if (loading || !data) return <Skeleton className="h-80 w-full rounded-2xl" />;
  const finite = data.cells.flat().map(ratio).filter((r) => Number.isFinite(r));
  const max = Math.max(1, ...finite);
  return (
    <Card>
      <CardHeader title="Searches per Live listing" description={`Nightly batch · generated ${formatDateTime(data.generatedAt)}. No map drawing.`} />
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
                  <td key={j} className={cn("rounded-md px-2 py-2.5 text-center font-medium tabular-nums", shade(cell, max))} title={`${cell.searches} searches · ${cell.listings} listings`}>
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
