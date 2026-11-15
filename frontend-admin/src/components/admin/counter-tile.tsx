import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Home counter: a number that is also a link (AP 4.1). */
export function CounterTile({
  label,
  value,
  href,
  hint,
  icon,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  href: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "attention" | "restricted";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col justify-between hover-pop rounded-2xl border bg-surface p-5 shadow-card",
        tone === "attention" ? "border-brand-100" : tone === "restricted" ? "border-navy-100 bg-navy-50/40" : "border-line",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-medium text-muted">
          {icon}
          {label}
        </span>
        <ArrowUpRight className="h-4 w-4 text-muted transition-colors group-hover:text-brand-600" aria-hidden />
      </div>
      <div className={cn("mt-4 text-3xl font-semibold tracking-tight tabular-nums", tone === "attention" ? "text-brand-700" : "text-ink")}>{value}</div>
      {hint && <p className="mt-1 text-caption">{hint}</p>}
    </Link>
  );
}
