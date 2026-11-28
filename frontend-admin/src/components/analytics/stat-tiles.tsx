import { formatFloored, formatNumber, formatPercent, formatPrivate, formatUsd } from "@/lib/format";
import type { Tile } from "@/types/analytics";

function format(t: Tile) {
  // The API sends the text "fewer than 5" instead of a number below the privacy floor: show it, never convert it.
  if (typeof t.value === "string") return formatFloored(t.value);
  switch (t.format) {
    case "usd":
      return formatUsd(t.value);
    case "percent":
      return formatPercent(t.value, t.value < 1 ? 2 : 1);
    case "private":
      return formatPrivate(t.value);
    default:
      return formatNumber(t.value);
  }
}

export function StatTiles({ tiles }: { tiles: Tile[] }) {
  if (tiles.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <p className="text-caption">{t.label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{format(t)}</p>
          {t.hint && <p className="mt-1 text-caption">{t.hint}</p>}
        </div>
      ))}
    </div>
  );
}
