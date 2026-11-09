import { Lock } from "lucide-react";

/** AP 12.1.1: money tiles for non-holders. Nothing behind them is loaded. */
export function LockedTile({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-navy-100 bg-navy-50/50 px-6 py-12 text-center">
      <Lock className="h-6 w-6 text-navy-700" aria-hidden />
      <p className="mt-3 text-sm font-semibold">{label}</p>
      <p className="mt-1 text-meta">Super Admin only.</p>
    </div>
  );
}
