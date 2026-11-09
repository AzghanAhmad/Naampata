import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

export function Stars({ value, size = "sm" }: { value: number; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value.toFixed(1)} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(cls, i <= Math.round(value) ? "fill-brand-500 text-brand-500" : "fill-slate-200 text-slate-200")} aria-hidden />
      ))}
    </span>
  );
}

export function RatingSummary({ average, count, className }: { average: number; count: number; className?: string }) {
  if (count === 0) return <span className={cn("text-meta", className)}>No reviews yet</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Star className="h-4 w-4 fill-brand-500 text-brand-500" aria-hidden />
      <span className="font-semibold text-ink">{average.toFixed(1)}</span>
      <span className="text-muted">({count.toLocaleString()})</span>
    </span>
  );
}
